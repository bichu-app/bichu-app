import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';

import type { Esquemas } from '../api/cliente.ts';
import { errosDoProblema, tipoDoProblema, versaoComoEtag } from '../api/problema.ts';
import { CampoDeTexto } from '../componentes/basicos.tsx';
import {
  BannerDaFalha,
  carregarPorChave,
  CargaQueFalhou,
  ResumoDosCampos,
  RodapeDoFormulario,
  useCargaDoFormulario,
  useRascunhoDoFormulario,
  useResumoDeErros,
  VoltarPara,
  type FalhaDoFormulario,
} from '../componentes/casca-de-formulario.tsx';
import { CabecalhoDaPagina } from '../componentes/pagina.tsx';
import { SairSemSalvar } from '../componentes/SairSemSalvar.tsx';
import { useSessao } from '../sessao/ProvedorDeSessao.tsx';
import { retomarRascunho } from '../sessao/rascunho.ts';
import {
  hostDoSite,
  LIMITE_DO_SITE,
  MENSAGEM_DO_SITE,
  mensagemDoSite,
  type CodigoDoSite,
} from '../endereco/enderecos.ts';
import { PADRAO_DO_SLUG, slugSugerido } from './dominio.ts';

type Parceiro = Esquemas['AdminStorePartner'];

interface Valores {
  nome: string;
  slug: string;
  slugEditado: boolean;
  site: string;
  ordem: string;
  ativo: boolean;
}

type Campo = 'p-nome' | 'p-slug' | 'p-host' | 'p-ordem';
const ROTULOS: Record<Campo, string> = { 'p-nome': 'Nome', 'p-slug': 'Identificador', 'p-host': 'Site do parceiro', 'p-ordem': 'Ordem na Loja' };
const ORDEM: Campo[] = ['p-nome', 'p-slug', 'p-host', 'p-ordem'];

const VAZIO: Valores = { nome: '', slug: '', slugEditado: false, site: '', ordem: '0', ativo: true };

export function validarParceiro(v: Valores): Partial<Record<Campo, string>> {
  const e: Partial<Record<Campo, string>> = {};
  const nome = v.nome.trim();
  if (nome.length < 2 || nome.length > 80) e['p-nome'] = 'Informe o nome do parceiro, de 2 a 80 caracteres.';
  if (!PADRAO_DO_SLUG.test(v.slug)) e['p-slug'] = 'Use de 3 a 30 letras minúsculas, números ou hífen, sem hífen no começo nem no fim.';
  const recusa = mensagemDoSite(v.site);
  if (recusa !== null) e['p-host'] = recusa;
  const ordem = Number(v.ordem);
  if (v.ordem.trim() === '' || !Number.isInteger(ordem) || ordem < -32768 || ordem > 32767) e['p-ordem'] = 'Use um número inteiro, por exemplo 0 ou 10.';
  return e;
}

function valoresDo(p: Parceiro): Valores {
  return { nome: p.name, slug: p.slug, slugEditado: true, site: `https://${p.host}`, ordem: String(p.sort_order), ativo: p.active };
}

/** 5.3 a 5.5: novo parceiro, edicao e erros (secao 25.5.4). */
export default function FormularioDeParceiro() {
  const { partnerSlug } = useParams();
  const editando = partnerSlug !== undefined;
  const { api } = useSessao();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { chave: chaveDaCarga, fase, definir: setCarga, recarregar } = useCargaDoFormulario(partnerSlug);
  const [parceiro, setParceiro] = useState<Parceiro>();
  const [etag, setEtag] = useState<string>();
  const [valores, setValores] = useState<Valores>(() => (editando ? VAZIO : (retomarRascunho<Valores>(pathname) ?? VAZIO)));
  const [base, setBase] = useState<Valores>(VAZIO);
  const [errosDoServidor, setErrosDoServidor] = useState<Partial<Record<Campo, string>>>({});
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<FalhaDoFormulario>();
  const { referencia: resumo, focar } = useResumoDeErros();
  const liberado = useRef(false);

  useEffect(() => {
    if (!partnerSlug) return;
    return carregarPorChave(chaveDaCarga, setCarga, async (sinal) => {
      const { data, response } = await api.GET('/admin/store/partners/{partnerSlug}', {
        params: { path: { partnerSlug } },
        signal: sinal,
      });
      if (sinal.aborted) return undefined;
      if (!data) return response.status === 404 ? 'nao-encontrado' : 'erro';
      setParceiro(data);
      setEtag(versaoComoEtag(data.version));
      setBase(valoresDo(data));
      setValores(retomarRascunho<Valores>(pathname) ?? valoresDo(data));
      return 'pronto';
    });
  }, [api, partnerSlug, pathname, chaveDaCarga, setCarga]);

  useRascunhoDoFormulario(pathname, valores);

  const erros = tentou ? { ...errosDoServidor, ...validarParceiro(valores) } : errosDoServidor;

  function mudar(mudanca: Partial<Valores>) {
    setErrosDoServidor({});
    setValores((v) => {
      const novo = { ...v, ...mudanca };
      if (mudanca.nome !== undefined && !novo.slugEditado) novo.slug = slugSugerido(mudanca.nome);
      return novo;
    });
  }

  function mostrar(doServidor: Partial<Record<Campo, string>>) {
    setErrosDoServidor(doServidor);
    focar();
  }

  function voltar(aviso?: string) {
    liberado.current = true;
    void navigate('/loja/parceiros', aviso ? { state: { aviso } } : {});
  }

  async function salvar() {
    setTentou(true);
    setFalha(undefined);
    const locais = validarParceiro(valores);
    if (Object.keys(locais).length) return mostrar(locais);
    setSalvando(true);
    try {
      const nome = valores.nome.trim();
      const site = valores.site.trim();
      const ordem = Number(valores.ordem);
      if (!editando) {
        const { data, error } = await api.POST('/admin/store/partners', { body: { slug: valores.slug, name: nome, site_url: site, sort_order: ordem } });
        if (data) return voltar('Parceiro cadastrado. Ele já pode ser escolhido nos produtos.');
        return recusa(error);
      }
      if (!parceiro || !etag) return;
      const patch: Esquemas['AdminStorePartnerPatch'] = {
        ...(nome !== parceiro.name ? { name: nome } : {}),
        ...(valores.slug !== parceiro.slug ? { slug: valores.slug } : {}),
        ...(hostDoSite(site) !== parceiro.host ? { site_url: site } : {}),
        ...(ordem !== parceiro.sort_order ? { sort_order: ordem } : {}),
        ...(valores.ativo !== parceiro.active ? { active: valores.ativo } : {}),
      };
      if (Object.keys(patch).length === 0) return setFalha({ texto: 'Nada mudou. Altere algum campo antes de salvar.', informativo: true });
      const { data, error } = await api.PATCH('/admin/store/partners/{partnerSlug}', {
        params: { path: { partnerSlug: parceiro.slug }, header: { 'If-Match': etag } },
        body: patch,
      });
      if (data) return voltar('Alterações salvas.');
      return recusa(error);
    } catch {
      setFalha({ texto: 'Não conseguimos falar com o servidor. Confira a internet e tente de novo.' });
    } finally {
      setSalvando(false);
    }
  }

  function recusa(error: unknown) {
    const tipo = tipoDoProblema(error);
    if (tipo === 'slug-taken') return mostrar({ 'p-slug': 'Já existe um parceiro com este identificador. Escolha outro.' });
    if (tipo === 'precondition-failed')
      return setFalha({ texto: 'Alguém alterou este parceiro enquanto você editava, e nada foi gravado. Recarregar traz a versão atual e descarta o que você mudou aqui.', recarregar: true });
    if (tipo === 'validation-failed') {
      const e: Partial<Record<Campo, string>> = {};
      for (const erro of errosDoProblema(error)) {
        if (erro.field === 'site_url') {
          e['p-host'] = MENSAGEM_DO_SITE[erro.code as CodigoDoSite] ?? MENSAGEM_DO_SITE.site_url_invalid;
        }
        else if (erro.field === 'name') e['p-nome'] = 'Informe o nome do parceiro, de 2 a 80 caracteres.';
        else if (erro.field === 'slug') e['p-slug'] = 'Use de 3 a 30 letras minúsculas, números ou hífen, sem hífen no começo nem no fim.';
        else if (erro.field === 'sort_order') e['p-ordem'] = 'Use um número inteiro, por exemplo 0 ou 10.';
      }
      if (Object.keys(e).length) return mostrar(e);
    }
    setFalha({ texto: 'Não conseguimos salvar o parceiro. Confira os campos e tente de novo.' });
  }

  const voltarLink = <VoltarPara para="/loja/parceiros">Voltar para Parceiros</VoltarPara>;

  if (fase === 'carregando') return <p role="status">Carregando…</p>;
  if (fase !== 'pronto') {
    return (
      <CargaQueFalhou voltar={voltarLink}>
        {fase === 'nao-encontrado' ? 'Este parceiro não existe mais.' : 'Não conseguimos carregar o parceiro.'}
      </CargaQueFalhou>
    );
  }

  const lista = ORDEM.filter((c) => erros[c]).map((c) => ({ campo: c, rotulo: ROTULOS[c] }));
  const sujo = JSON.stringify({ ...valores, slugEditado: 0 }) !== JSON.stringify({ ...(editando ? base : VAZIO), slugEditado: 0 });

  return (
    <>
      <form
        className="form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
      >
        <CabecalhoDaPagina
          voltar={{ para: '/loja/parceiros', rotulo: 'Voltar para Parceiros' }}
          titulo={parceiro ? parceiro.name : 'Novo parceiro'}
          descricao="Campos com * são obrigatórios."
        />
        <ResumoDosCampos referencia={resumo} erros={lista} acao="salvar" />
        <BannerDaFalha falha={falha} aoRecarregar={recarregar} />
        <div className="cartao-secao">
        <div className="grade2">
        <CampoDeTexto
          id="p-nome"
          dataCy="parceiro-nome"
          rotulo="Nome *"
          valor={valores.nome}
          aoMudar={(v) => mudar({ nome: v })}
          maximo={80}
          erro={erros['p-nome']}
          ajuda="Como aparece no app, abaixo de cada produto."
        />
        <CampoDeTexto
          id="p-slug"
          dataCy="parceiro-identificador"
          rotulo="Identificador *"
          valor={valores.slug}
          aoMudar={(v) => mudar({ slug: v.toLowerCase(), slugEditado: true })}
          maximo={30}
          erro={erros['p-slug']}
          ajuda={
            editando
              ? 'Aparece no endereço da lista de produtos filtrada por este parceiro. Letras minúsculas, números e hífen. Vem do nome, e você pode mudar. Se mudar, os links já salvos da lista filtrada param de filtrar.'
              : 'Aparece no endereço da lista de produtos filtrada por este parceiro. Letras minúsculas, números e hífen. Vem do nome, e você pode mudar.'
          }
        />
        <CampoDeTexto
          id="p-host"
          dataCy="parceiro-site"
          rotulo="Site do parceiro *"
          valor={valores.site}
          aoMudar={(v) => mudar({ site: v })}
          maximo={LIMITE_DO_SITE}
          modoDeEntrada="url"
          erro={erros['p-host']}
          ajuda="Endereço completo, com https://. Por exemplo: https://parceiro.exemplo.test. Os links dos produtos precisam ser deste site."
        />
        </div>
        <div className="grade2">
        <CampoDeTexto
          id="p-ordem"
          dataCy="parceiro-ordem"
          rotulo="Ordem na Loja"
          valor={valores.ordem}
          aoMudar={(v) => mudar({ ordem: v })}
          modoDeEntrada="numeric"
          erro={erros['p-ordem']}
          ajuda="Número menor aparece antes."
        />
        {editando && (
          <fieldset className="field" aria-describedby="p-ativo-ajuda">
            <legend className="lab">Situação</legend>
            <div className="checks">
              <label className="check">
                <input type="radio" name="p-ativo" checked={valores.ativo} onChange={() => mudar({ ativo: true })} />
                <span>Ativo</span>
              </label>
              <label className="check">
                <input type="radio" name="p-ativo" checked={!valores.ativo} onChange={() => mudar({ ativo: false })} />
                <span>Inativo</span>
              </label>
            </div>
            <span className="help" id="p-ativo-ajuda">
              Parceiro inativo tira todos os produtos dele da Loja do app, sem mudar o estado de cada produto.
            </span>
          </fieldset>
        )}
        </div>
        </div>
        <RodapeDoFormulario
          cancelarPara="/loja/parceiros"
          rotulo={editando ? 'Salvar alterações' : 'Cadastrar parceiro'}
          salvando={salvando}
          dataCy="parceiro-salvar"
        />
      </form>
      <SairSemSalvar sujo={sujo && !salvando} liberado={liberado} />
    </>
  );
}
