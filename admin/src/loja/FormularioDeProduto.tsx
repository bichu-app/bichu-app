import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import type { ClienteDaApi, Esquemas } from '../api/cliente.ts';
import { errosDoProblema, esperaPorExtensoOuNada, tipoDoProblema, versaoComoEtag } from '../api/problema.ts';
import { Banner, CampoDeTexto, ErroDoCampo, Rotulo, Selo } from '../componentes/basicos.tsx';
import { CampoDeValorEmReais } from '../componentes/campos.tsx';
import {
  BannerDaFalha,
  carregarPorChave,
  CargaQueFalhou,
  ResumoDosCampos,
  useCargaDoFormulario,
  useRascunhoDoFormulario,
  useResumoDeErros,
  VoltarPara,
  type FalhaDoFormulario,
} from '../componentes/casca-de-formulario.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { DialogoDeConfirmacao, type ResultadoDaAcaoConfirmada } from '../componentes/DialogoDeConfirmacao.tsx';
import { enviarImagem } from '../componentes/envio-de-imagem.ts';
import { Galeria, type ImagemDaGaleria } from '../componentes/Galeria.tsx';
import { Icone } from '../componentes/Icone.tsx';
import { Aviso, CabecalhoDaPagina, CartaoDeSecao, CartaoSituacao } from '../componentes/pagina.tsx';
import { SairSemSalvar } from '../componentes/SairSemSalvar.tsx';
import { useSessao } from '../sessao/ProvedorDeSessao.tsx';
import { retomarRascunho } from '../sessao/rascunho.ts';
import { DialogoCriarTag } from './DialogoCriarTag.tsx';
import { DialogoRenovarPreco } from './DialogoRenovarPreco.tsx';
import {
  dataCivilParaTexto,
  eCategoria,
  eSubcategoriaDaCategoria,
  ESPECIES,
  hojeCivil,
  MAXIMO_DE_TAGS,
  subcategoriasDaCategoria,
  type Especie,
  type Taxonomia,
} from './dominio.ts';
import {
  avisoDeImagensSemEnvio,
  corpoDeAlteracao,
  MARCA_SEM_ENVIO,
  semEnvio,
  corpoDeCriacao,
  errosDoServidor,
  faltaParaPublicar,
  mensagemDoTetoDoProduto,
  NOME_JA_USADO,
  ORDEM_DOS_CAMPOS,
  ROTULO_DO_CAMPO,
  TETO_DA_DESCRICAO,
  validarProduto,
  valoresDoItem,
  VALORES_VAZIOS,
  type CampoDoProduto,
  type ErrosDoProduto,
  type ReguaDoProduto,
  type ValoresDoProduto,
} from './formulario-do-produto.ts';

type Item = Esquemas['AdminStoreItem'];
type Parceiro = Esquemas['AdminStorePartner'];
type Tag = Esquemas['AdminStoreTag'];
type Acao = 'rascunho' | 'publicar' | 'salvar';

const AVISO = {
  rascunho: 'Rascunho salvo. Ele não aparece no app até ser publicado.',
  publicado: 'Produto publicado. Ele já aparece na Loja do app.',
  salvo: 'Alterações salvas.',
  retirado: 'Produto retirado. Ele saiu da Loja do app.',
};

const FALHA_DE_REDE = 'Não conseguimos falar com o servidor. Confira a internet e tente de novo.';
const CONFLITO = 'Alguém alterou este produto enquanto você editava, e nada foi gravado. Recarregar traz a versão atual e descarta o que você mudou aqui.';

interface RascunhoDoProduto {
  valores: ValoresDoProduto;
  etag?: string;
}

async function carregarParceirosAtivos(api: ClienteDaApi, sinal: AbortSignal): Promise<Parceiro[] | undefined> {
  const todos: Parceiro[] = [];
  for (let page = 1; page <= 50; page += 1) {
    const { data } = await api.GET('/admin/store/partners', { params: { query: { active: true, limit: 100, page } }, signal: sinal });
    if (!data) return undefined;
    todos.push(...data.items);
    if (todos.length >= data.total || data.items.length === 0) break;
  }
  return todos;
}

function paraRascunho(v: ValoresDoProduto): ValoresDoProduto {
  return {
    ...v,
    imagens: v.imagens
      .filter((im) => im.uploadId)
      .map((im) => ({ chave: im.chave, uploadId: im.uploadId, alt: im.alt, estado: im.estado === 'enviada' ? 'enviada' : im.estado, previa: im.previa?.startsWith('blob:') ? null : (im.previa ?? null) }) as ImagemDaGaleria),
  };
}

function rotuloVazioDaSubcategoria(taxonomia: Taxonomia | undefined, categoria: string): string {
  if (categoria === '') return 'Escolha a categoria primeiro';
  if (subcategoriasDaCategoria(taxonomia, categoria).length === 0) {
    return 'Esta categoria ainda não tem subcategoria';
  }
  return 'Sem subcategoria';
}

function comparavel(v: ValoresDoProduto): string {
  return JSON.stringify({ ...v, imagens: v.imagens.map((im) => [im.uploadId ?? im.chave, im.alt]) });
}

export default function FormularioDeProduto() {
  const { itemSlug } = useParams();
  const editando = itemSlug !== undefined;
  const { api } = useSessao();
  const navigate = useNavigate();
  const location = useLocation();
  const rotaDoRascunho = location.pathname;

  const {
    chave: chaveDaCarga,
    fase,
    definir: setCarga,
    recarregar,
  } = useCargaDoFormulario(itemSlug, { carregaSempre: true });
  const [item, setItem] = useState<Item>();
  const [etag, setEtag] = useState<string>();
  const [parceiros, setParceiros] = useState<Parceiro[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [taxonomia, setTaxonomia] = useState<Taxonomia>();
  const [valores, setValores] = useState<ValoresDoProduto>(VALORES_VAZIOS);
  const [base, setBase] = useState<ValoresDoProduto>(VALORES_VAZIOS);
  const [errosDoServidorNaTela, setErrosDoServidorNaTela] = useState<ErrosDoProduto>({});
  const [tagsRecusadas, setTagsRecusadas] = useState<string[]>([]);
  const [tentouSalvar, setTentouSalvar] = useState<Acao>();
  const [salvando, setSalvando] = useState<Acao>();
  const [falha, setFalha] = useState<FalhaDoFormulario>();
  const [criarTag, setCriarTag] = useState(false);
  const [retirar, setRetirar] = useState(false);
  const [confirmarRetirada, setConfirmarRetirada] = useState(false);
  const [renovar, setRenovar] = useState(false);
  const { referencia: resumo, focar: focarResumo } = useResumoDeErros();
  const liberado = useRef(false);
  const falhaDaNavegacao = (location.state as { falha?: string } | null)?.falha;

  const mudar = useCallback(<K extends keyof ValoresDoProduto>(campo: K, valor: ValoresDoProduto[K]) => {
    setValores((v) => ({ ...v, [campo]: valor }));
    setErrosDoServidorNaTela({});
    setTagsRecusadas([]);
  }, []);

  useEffect(() => {
    return carregarPorChave(chaveDaCarga, setCarga, async (sinal) => {
      const [respostaDoItem, respostaDosParceiros, respostaDasTags, respostaDaTaxonomia] = await Promise.all([
        itemSlug ? api.GET('/admin/store/items/{itemSlug}', { params: { path: { itemSlug } }, signal: sinal }) : Promise.resolve(undefined),
        carregarParceirosAtivos(api, sinal),
        api.GET('/admin/store/tags', { params: { query: { active: true, limit: 100 } }, signal: sinal }),
        api.GET('/store/taxonomy', { signal: sinal }),
      ]);
      if (sinal.aborted) return undefined;
      if (respostaDoItem && !respostaDoItem.data) {
        return respostaDoItem.response.status === 404 ? 'nao-encontrado' : 'erro';
      }
      if (!respostaDosParceiros || !respostaDasTags.data || !respostaDaTaxonomia.data) return 'erro';
      setParceiros(respostaDosParceiros);
      setTags(respostaDasTags.data.items);
      setTaxonomia(respostaDaTaxonomia.data);
      let doServidor = VALORES_VAZIOS;
      const rascunho = retomarRascunho<RascunhoDoProduto>(rotaDoRascunho);
      if (respostaDoItem?.data) {
        setItem(respostaDoItem.data);
        setEtag(rascunho?.etag ?? versaoComoEtag(respostaDoItem.data.version));
        doServidor = valoresDoItem(respostaDoItem.data);
      }
      setBase(doServidor);
      // O rascunho guardado antes de um campo novo (a ordem, em 30/12/2026) nao o
      // tem: o que faltar vem do servidor, em vez de chegar `undefined` na tela.
      setValores(rascunho ? { ...doServidor, ...rascunho.valores } : doServidor);
      setErrosDoServidorNaTela({});
      setTentouSalvar(undefined);
      return 'pronto';
    });
  }, [api, itemSlug, rotaDoRascunho, chaveDaCarga, setCarga]);

  useRascunhoDoFormulario(
    rotaDoRascunho,
    { valores, etag },
    ({ valores: v, etag: e }) =>
      ({ valores: paraRascunho(v), ...(e ? { etag: e } : {}) }) satisfies RascunhoDoProduto,
  );

  const temConferencia = valores.imagens.some((im) => im.estado === 'processing');
  useEffect(() => {
    if (!itemSlug || !temConferencia) return;
    let tentativas = 0;
    const id = setInterval(() => {
      tentativas += 1;
      if (tentativas > 20) {
        clearInterval(id);
        return;
      }
      void api.GET('/admin/store/items/{itemSlug}', { params: { path: { itemSlug } } }).then(({ data }) => {
        if (!data) return;
        const doServidor = new Map(data.images.map((im) => [im.upload_id, im]));
        setValores((v) => ({
          ...v,
          imagens: v.imagens.map((im) => {
            const s = im.uploadId ? doServidor.get(im.uploadId) : undefined;
            return s ? { ...im, estado: s.status, motivo: s.rejection_reason ?? null, previa: s.url ?? im.previa ?? null } : im;
          }),
        }));
      });
    }, 4000);
    return () => clearInterval(id);
  }, [api, itemSlug, temConferencia]);

  const parceiroEscolhido = useMemo(() => {
    const ativo = parceiros.find((p) => p.slug === valores.parceiro);
    if (ativo) return { host: ativo.host };
    if (item?.partner && item.partner.slug === valores.parceiro) return { host: item.partner.host };
    return undefined;
  }, [parceiros, item, valores.parceiro]);

  const sujo = fase === 'pronto' && comparavel(valores) !== comparavel(base);
  const publicado = item?.publication_state === 'published';

  const reguaDa = (acao: Acao): ReguaDoProduto => (acao === 'rascunho' ? 'rascunho' : 'publicacao');

  const erros: ErrosDoProduto = tentouSalvar
    ? {
        ...errosDoServidorNaTela,
        ...validarProduto(valores, { hostDoParceiro: parceiroEscolhido?.host, hoje: hojeCivil() }, reguaDa(tentouSalvar)),
      }
    : errosDoServidorNaTela;

  const faltas = publicado ? [] : faltaParaPublicar(valores);

  function sair(aviso: string) {
    liberado.current = true;
    void navigate('/loja', { state: { aviso } });
  }

  async function salvar(acao: Acao) {
    if (salvando) return;
    setTentouSalvar(acao);
    setFalha(undefined);
    const locais = validarProduto(
      valores,
      { hostDoParceiro: parceiroEscolhido?.host, hoje: hojeCivil() },
      reguaDa(acao),
    );
    if (Object.keys(locais).length > 0) {
      focarResumo();
      return;
    }
    setSalvando(acao);
    try {
      let atual = item;
      let versaoAtual = etag;
      if (!editando) {
        const { data, error, response } = await api.POST('/admin/store/items', { body: corpoDeCriacao(valores) });
        if (!data) return tratarRecusa(error, response);
        atual = data;
        versaoAtual = versaoComoEtag(data.version);
        if (acao === 'rascunho') return sair(AVISO.rascunho);
      } else if (atual && versaoAtual) {
        const { data, error, response } = await api.PATCH('/admin/store/items/{itemSlug}', {
          params: { path: { itemSlug: atual.slug }, header: { 'If-Match': versaoAtual } },
          body: corpoDeAlteracao(valores, base),
        });
        if (!data) return tratarRecusa(error, response);
        atual = data;
        versaoAtual = versaoComoEtag(data.version);
        if (acao !== 'publicar') return sair(AVISO.salvo);
      }
      if (!atual || !versaoAtual) return;
      await publicarDepoisDeGravar(atual.slug, versaoAtual);
    } catch {
      setFalha({ texto: FALHA_DE_REDE });
    } finally {
      setSalvando(undefined);
    }
  }

  /**
   * O item ja esta gravado. Se a publicacao falhar, por resposta ou por excecao, a
   * pessoa vai para a edicao do item: ficar em /loja/novo faria o proximo clique
   * criar outro item igual.
   */
  async function publicarDepoisDeGravar(slug: string, versaoAtual: string) {
    try {
      const { data } = await api.PUT('/admin/store/items/{itemSlug}/publication', {
        params: { path: { itemSlug: slug }, header: { 'If-Match': versaoAtual } },
      });
      if (data) return sair(AVISO.publicado);
    } catch {
      // cai no caminho abaixo
    }
    const texto = 'O produto foi salvo, mas não conseguimos publicar. Tente publicar de novo.';
    if (editando) {
      setFalha({ texto });
      recarregar();
      return;
    }
    liberado.current = true;
    void navigate(`/loja/${slug}`, { replace: true, state: { falha: texto } });
  }

  function tratarRecusa(error: unknown, response: Response) {
    const status = response.status;
    const tipo = tipoDoProblema(error);
    // O 429 vem ANTES do resto: nao ha campo errado, e mandar "confira os campos"
    // faz a pessoa reescrever o que ja estava certo (cliente, 16/12/2026).
    if (status === 429 || tipo === 'rate-limited') {
      return setFalha({ texto: mensagemDoTetoDoProduto(esperaPorExtensoOuNada(response.headers.get('Retry-After'))) });
    }
    // `slug-taken` e 409, e nunca passou por `errosDoServidor`: o apelido sai do
    // nome, entao e o NOME que a tela precisa apontar.
    if (tipo === 'slug-taken') {
      setErrosDoServidorNaTela({ 'f-nome': NOME_JA_USADO });
      return focarResumo();
    }
    if (tipo === 'validation-failed') {
      const doServidor = errosDoServidor(errosDoProblema(error), {
        hostDoParceiro: parceiroEscolhido?.host,
        tagsEnviadas: valores.tags,
        rotuloDaTag: (slug) => tags.find((t) => t.slug === slug)?.label ?? item?.tags.find((t) => t.slug === slug)?.label,
      });
      if (Object.keys(doServidor.erros).length > 0) {
        setErrosDoServidorNaTela(doServidor.erros);
        setTagsRecusadas(doServidor.tagsRecusadas);
        return focarResumo();
      }
    }
    if (tipo === 'precondition-failed') return setFalha({ texto: CONFLITO, recarregar: true });
    if (status === 401) return;
    setFalha({ texto: 'Não conseguimos salvar o produto. Confira os campos e tente de novo.' });
  }

  async function executarRetirada(): Promise<ResultadoDaAcaoConfirmada> {
    if (!item || !etag) return { ok: false, mensagem: FALHA_DE_REDE };
    const { data, error } = await api.DELETE('/admin/store/items/{itemSlug}/publication', {
      params: { path: { itemSlug: item.slug }, header: { 'If-Match': etag } },
    });
    if (data) {
      sair(AVISO.retirado);
      return { ok: true };
    }
    if (tipoDoProblema(error) === 'precondition-failed') return { ok: false, mensagem: CONFLITO };
    return { ok: false, mensagem: 'Não conseguimos retirar o produto. Tente de novo.' };
  }

  if (fase === 'carregando') return <p role="status">Carregando…</p>;
  if (fase === 'nao-encontrado' || fase === 'erro') {
    return (
      <CargaQueFalhou
        voltar={<VoltarPara para="/loja">Voltar para a Loja</VoltarPara>}
        aoAtualizar={fase === 'erro' ? recarregar : undefined}
      >
        {fase === 'nao-encontrado' ? 'Este produto não existe mais.' : 'Não conseguimos carregar o produto.'}
      </CargaQueFalhou>
    );
  }

  const listaDeErros = ORDEM_DOS_CAMPOS.filter((c) => erros[c]).map((c) => ({ campo: c, rotulo: ROTULO_DO_CAMPO[c] }));
  const erro = (c: CampoDoProduto) => erros[c];
  const tagsAtivas = new Set(tags.map((t) => t.slug));
  const tagsDoItemInativas = (item?.tags ?? []).filter((t) => !t.active && !tagsAtivas.has(t.slug));
  const cheio = valores.tags.length >= MAXIMO_DE_TAGS;
  const parceiroDoItem = item?.partner ?? null;
  const opcoesDeParceiro = [
    ...parceiros.map((p) => ({ slug: p.slug, nome: p.name })),
    ...(parceiroDoItem && !parceiros.some((p) => p.slug === parceiroDoItem.slug)
      ? [{ slug: parceiroDoItem.slug, nome: `${parceiroDoItem.name} (inativo)` }]
      : []),
  ];

  return (
    <>
    <form
      className="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void salvar(publicado ? 'salvar' : 'publicar');
      }}
    >
      <CabecalhoDaPagina
        voltar={{ para: '/loja', rotulo: 'Voltar para a Loja' }}
        titulo={item ? item.title : 'Novo produto'}
        descricao={
          publicado
            ? 'Campos com * são obrigatórios.'
            : 'Campos com * são obrigatórios para publicar. Para salvar um rascunho basta o nome: o resto pode ficar para depois.'
        }
      />
      <ResumoDosCampos
        referencia={resumo}
        erros={listaDeErros}
        acao={tentouSalvar === 'publicar' ? 'publicar' : 'salvar'}
      />
      <BannerDaFalha
        falha={falha ?? (falhaDaNavegacao === undefined ? undefined : { texto: falhaDaNavegacao })}
        aoRecarregar={recarregar}
      />

      <div className="form-com-situacao">
      <div className="form-secoes">
      <CartaoDeSecao titulo="Sobre o produto">
      <div className="inteira">
      <CampoDeTexto dataCy="produto-nome" id="f-nome" rotulo="Nome *" valor={valores.titulo} aoMudar={(v) => mudar('titulo', v)} maximo={120} erro={erro('f-nome')} />
      </div>
      <div className="inteira">
      <CampoDeTexto
        dataCy="produto-descricao"
        id="f-desc"
        rotulo="Descrição"
        valor={valores.resumo}
        aoMudar={(v) => mudar('resumo', v)}
        maximo={TETO_DA_DESCRICAO}
        linhas={5}
        contador
        ajuda="Pode escrever em parágrafos: a quebra de linha aparece no app. Aparece na página do produto, inteira, na seção “Sobre o produto”. Deixar em branco é válido: o app esconde a seção."
        erro={erro('f-desc')}
      />
      </div>

        <div className={erro('f-categoria') ? 'field err' : 'field'}>
          <label htmlFor="f-categoria">
            <Rotulo texto="Categoria *" />
          </label>
          <div className="ordem sel campo-sel">
            <select
              data-cy="produto-categoria"
              id="f-categoria"
              value={valores.categoria}
              onChange={(e) => {
                const escolhida = eCategoria(taxonomia, e.target.value) ? e.target.value : '';
                setValores((v) => ({ ...v, categoria: escolhida, subcategoria: '' }));
                setErrosDoServidorNaTela({});
              }}
              aria-invalid={erro('f-categoria') ? true : undefined}
              aria-describedby={erro('f-categoria') ? 'f-categoria-erro' : undefined}
            >
              <option value="">Escolha a categoria</option>
              {(taxonomia?.categories ?? []).map((categoria) => (
                <option key={categoria.code} value={categoria.code}>
                  {categoria.label}
                </option>
              ))}
            </select>
            <Icone nome="expand" tamanho="s20" />
          </div>
          {erro('f-categoria') && <ErroDoCampo id="f-categoria-erro">{erro('f-categoria')}</ErroDoCampo>}
        </div>

        <div className={erro('f-subcategoria') ? 'field err' : 'field'}>
          <label htmlFor="f-subcategoria">Subcategoria</label>
          <div className="ordem sel campo-sel">
            <select
              data-cy="produto-subcategoria"
              id="f-subcategoria"
              value={valores.subcategoria}
              disabled={subcategoriasDaCategoria(taxonomia, valores.categoria).length === 0}
              onChange={(e) =>
                mudar(
                  'subcategoria',
                  eSubcategoriaDaCategoria(taxonomia, valores.categoria, e.target.value)
                    ? e.target.value
                    : '',
                )
              }
              aria-invalid={erro('f-subcategoria') ? true : undefined}
              aria-describedby={erro('f-subcategoria') ? 'f-subcategoria-erro' : 'f-subcategoria-ajuda'}
            >
              <option value="">{rotuloVazioDaSubcategoria(taxonomia, valores.categoria)}</option>
              {subcategoriasDaCategoria(taxonomia, valores.categoria).map((sub) => (
                <option key={sub.code} value={sub.code}>
                  {sub.label}
                </option>
              ))}
            </select>
            <Icone nome="expand" tamanho="s20" />
          </div>
          {erro('f-subcategoria') ? (
            <ErroDoCampo id="f-subcategoria-erro">{erro('f-subcategoria')}</ErroDoCampo>
          ) : (
            <span className="help" id="f-subcategoria-ajuda">
              Opcional. Produto sem subcategoria continua valendo.
            </span>
          )}
        </div>

        <fieldset className={erro('f-especies') ? 'field err inteira' : 'field inteira'} aria-describedby={erro('f-especies') ? 'f-especies-erro' : 'f-especies-ajuda'}>
          <legend className="lab-row">
            <span className="lab">
              <Rotulo texto="Para quais animais *" />
            </span>
          </legend>
          <div className="checks">
            {(Object.entries(ESPECIES) as [Especie, string][]).map(([codigo, rotulo], i) => (
              <label key={codigo} className="check">
                <input
                  type="checkbox"
                  data-cy={`produto-especie-${codigo}`}
                  {...(i === 0 ? { id: 'f-especies' } : {})}
                  checked={valores.especies.includes(codigo)}
                  onChange={(e) =>
                    mudar('especies', e.target.checked ? [...valores.especies, codigo] : valores.especies.filter((x) => x !== codigo))
                  }
                />
                <span>{rotulo}</span>
              </label>
            ))}
          </div>
          {erro('f-especies') ? (
            <ErroDoCampo id="f-especies-erro">{erro('f-especies')}</ErroDoCampo>
          ) : (
            <span className="help" id="f-especies-ajuda">
              Marque para quais animais é o produto.
            </span>
          )}
        </fieldset>

      <div className={erro('f-tags') ? 'field err inteira' : 'field inteira'}>
        <div className="lab-row">
          <span className="lab" id="f-tags-rotulo">
            Tags
          </span>
          <span className="t-body-sm c-sec contador-img" aria-live="polite">
            {valores.tags.length} de {MAXIMO_DE_TAGS}
          </span>
        </div>
        <div className="checks" role="group" aria-labelledby="f-tags-rotulo" aria-describedby="f-tags-ajuda" id="f-tags" tabIndex={-1}>
          {tagsDoItemInativas.map((t) => {
            const marcada = valores.tags.includes(t.slug);
            return (
              <ChipDeTag
                key={t.slug}
                rotulo={`${t.label} (inativa)`}
                marcada={marcada}
                recusada={tagsRecusadas.includes(t.slug)}
                desabilitada={!marcada}
                aoClicar={() => mudar('tags', valores.tags.filter((x) => x !== t.slug))}
              />
            );
          })}
          {}
          {valores.tags
            .filter((slug) => !tags.some((t) => t.slug === slug) && !tagsDoItemInativas.some((t) => t.slug === slug))
            .map((slug) => (
              <ChipDeTag
                key={slug}
                rotulo={item?.tags.find((t) => t.slug === slug)?.label ?? slug}
                marcada
                recusada={tagsRecusadas.includes(slug)}
                aoClicar={() => mudar('tags', valores.tags.filter((x) => x !== slug))}
              />
            ))}
          {tags.map((t) => {
            const marcada = valores.tags.includes(t.slug);
            return (
              <ChipDeTag
                key={t.slug}
                rotulo={t.label}
                marcada={marcada}
                recusada={tagsRecusadas.includes(t.slug)}
                desabilitada={!marcada && cheio}
                aoClicar={() => mudar('tags', marcada ? valores.tags.filter((x) => x !== t.slug) : [...valores.tags, t.slug])}
              />
            );
          })}
          <button type="button" className="btn ghost sm" onClick={() => setCriarTag(true)}>
            <Icone nome="add" tamanho="s20" />
            Criar tag
          </button>
        </div>
        {erro('f-tags') && <ErroDoCampo id="f-tags-erro">{erro('f-tags')}</ErroDoCampo>}
        <span className="help" id="f-tags-ajuda">
          Palavras que ajudam a achar o produto na busca do app. Escolha até {MAXIMO_DE_TAGS} entre as tags que já existem.
        </span>
      </div>
      </CartaoDeSecao>

      <CartaoDeSecao titulo="Imagens" grade={false}>
      <Galeria
        id="imagens"
        imagens={valores.imagens}
        aoMudar={(atualizar) => {
          setValores((v) => ({ ...v, imagens: atualizar(v.imagens) }));
          setErrosDoServidorNaTela({});
        }}
        enviar={(arquivo, aoProgredir) => enviarImagem(api, arquivo, 'store_item', aoProgredir)}
        proposito="store_item"
        mostrarErrosDeDescricao={!!tentouSalvar}
        erro={erro('imagens')}
        descricaoObrigatoria={false}
        marca={(im) => (semEnvio(im) ? MARCA_SEM_ENVIO : undefined)}
      />
      {avisoDeImagensSemEnvio(valores) && <Banner tipo="alerta">{avisoDeImagensSemEnvio(valores)}</Banner>}
      </CartaoDeSecao>

      <CartaoDeSecao titulo="Parceiro e preço">
      <div className={erro('f-parceiro') ? 'field err' : 'field'}>
        <label htmlFor="f-parceiro">
          <Rotulo texto="Parceiro *" />
        </label>
        <div className="ordem sel campo-sel">
          <select
            data-cy="produto-parceiro"
            id="f-parceiro"
            value={valores.parceiro}
            onChange={(e) => mudar('parceiro', e.target.value)}
            aria-invalid={erro('f-parceiro') ? true : undefined}
            aria-describedby={erro('f-parceiro') ? 'f-parceiro-erro' : 'f-parceiro-ajuda'}
          >
            <option value="">Escolha o parceiro</option>
            {opcoesDeParceiro.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.nome}
              </option>
            ))}
          </select>
          <Icone nome="expand" tamanho="s20" />
        </div>
        {erro('f-parceiro') ? (
          <ErroDoCampo id="f-parceiro-erro">{erro('f-parceiro')}</ErroDoCampo>
        ) : (
          <span className="help" id="f-parceiro-ajuda">
            Só aparecem parceiros ativos. Para cadastrar um, use <Link to="/loja/parceiros">Parceiros</Link>.
          </span>
        )}
      </div>

      <CampoDeTexto
        dataCy="produto-link"
        id="f-link"
        rotulo="Link do produto no parceiro *"
        valor={valores.link}
        aoMudar={(v) => mudar('link', v)}
        tipo="url"
        maximo={2048}
        erro={erro('f-link')}
        ajuda="Começa com https:// e precisa ser do site do parceiro escolhido, ou de um subdomínio dele (www., loja.). Pode ter parâmetros, como ?idsku=1197673."
      />

      <fieldset className="subsecao inteira">
        <legend>Preço de referência (opcional)</legend>
        {item?.price_status === 'vencido' && item.price && (
          <Banner
            tipo="alerta"
            acao={
              <button type="button" className="btn ghost sm" onClick={() => setRenovar(true)}>
                Renovar consulta
              </button>
            }
          >
            O preço venceu em {dataCivilParaTexto(item.price.valid_until)}. O app mostra “preço não confirmado” até a consulta ser renovada.
          </Banner>
        )}
        <div className="grade2">
          <CampoDeValorEmReais dataCy="produto-preco" id="f-preco" rotulo="Preço (R$)" valor={valores.preco} aoMudar={(v) => mudar('preco', v)} erro={erro('f-preco')} />
          <div className="campo-com-acao">
            <CampoDeTexto dataCy="produto-consultado-em" id="f-data" rotulo="Consultado em" valor={valores.consultadoEm} aoMudar={(v) => mudar('consultadoEm', v)} tipo="date" erro={erro('f-data')} />
            <button type="button" className="btn ghost" data-cy="produto-consultei-hoje" onClick={() => mudar('consultadoEm', hojeCivil())}>
              Consultei hoje
            </button>
          </div>
        </div>
        <Aviso>
          O app mostra este preço por 30 dias depois da consulta. Depois disso, mostra “preço não confirmado” até a consulta ser renovada.
        </Aviso>
      </fieldset>
      </CartaoDeSecao>

      <CartaoDeSecao titulo="Posição na Loja do app">
      <CampoDeTexto
        dataCy="produto-ordem"
        id="f-ordem"
        rotulo="Ordem na Seleção do Bichu"
        valor={valores.ordem}
        aoMudar={(v) => mudar('ordem', v)}
        modoDeEntrada="numeric"
        erro={erro('f-ordem')}
        ajuda="Número menor aparece antes na “Seleção do Bichu”, a ordem padrão da Loja do app. Produtos com o mesmo número seguem a ordem alfabética."
      />
      </CartaoDeSecao>
      </div>

      <CartaoSituacao
        selo={<Selo tipo={publicado ? 'publicado' : item?.publication_state === 'retired' ? 'retirado' : 'rascunho'} />}
        faltas={fase === 'pronto' ? faltas : undefined}
        dataCyDaFalta="produto-falta-publicar"
        nota={publicado ? undefined : 'Para salvar um rascunho basta o nome.'}
        acoes={publicado ? (
          <>
            <button type="button" className="btn sec" data-cy="produto-retirar" disabled={!!salvando} onClick={() => (sujo ? setConfirmarRetirada(true) : setRetirar(true))}>
              Retirar
            </button>
            <BotaoDeSalvar acao="salvar" salvando={salvando} rotulo="Salvar alterações" primario />
          </>
        ) : (
          <>
            <BotaoDeSalvar
              acao="publicar"
              salvando={salvando}
              rotulo={item?.publication_state === 'retired' ? 'Publicar de novo' : 'Publicar'}
              primario
            />
            <BotaoDeSalvar
              acao={editando && item?.publication_state === 'retired' ? 'salvar' : 'rascunho'}
              salvando={salvando}
              rotulo={editando && item?.publication_state === 'retired' ? 'Salvar alterações' : 'Salvar rascunho'}
              aoClicar={(a) => void salvar(a)}
            />
          </>
        )}
      />
      </div>
    </form>

      <SairSemSalvar sujo={sujo && !salvando} liberado={liberado} />
      {criarTag && (
        <DialogoCriarTag
          aoFechar={() => setCriarTag(false)}
          aoCriar={(tag) => {
            setCriarTag(false);
            setTags((t) => [...t, tag].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')));
            if (valores.tags.length < MAXIMO_DE_TAGS) mudar('tags', [...valores.tags, tag.slug]);
          }}
        />
      )}
      {confirmarRetirada && (
        <Dialogo titulo="Retirar sem salvar as alterações?" aoFechar={() => setConfirmarRetirada(false)}>
          <p className="t-body c-sec">O que você mudou neste formulário vai se perder. Para manter, salve antes de retirar.</p>
          <div className="acoes">
            <button type="button" className="btn sec" data-foco-inicial onClick={() => setConfirmarRetirada(false)}>
              Continuar editando
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                setConfirmarRetirada(false);
                setRetirar(true);
              }}
            >
              Retirar sem salvar
            </button>
          </div>
        </Dialogo>
      )}
      {retirar && item && (
        <DialogoDeConfirmacao
          titulo={`Retirar “${item.title}”?`}
          corpo="O produto sai da Loja do app. Ele continua aqui como Retirado e pode ser publicado de novo."
          rotuloDaAcao="Retirar"
          executar={executarRetirada}
          aoFechar={() => setRetirar(false)}
        />
      )}
      {renovar && item && (
        <DialogoRenovarPreco
          item={item}
          {...(etag ? { etag } : {})}
          aoFechar={() => setRenovar(false)}
          aoRenovar={(novo, etagNovo) => {
            setRenovar(false);
            setItem(novo);
            setEtag(etagNovo ?? `"${novo.version}"`);
            const preco = valoresDoItem(novo);
            setValores((v) => ({ ...v, preco: preco.preco, consultadoEm: preco.consultadoEm }));
            setBase((b) => ({ ...b, preco: preco.preco, consultadoEm: preco.consultadoEm }));
          }}
          aoConflito={() => {
            setRenovar(false);
            setFalha({ texto: CONFLITO, recarregar: true });
          }}
        />
      )}
    </>
  );
}

function ChipDeTag({
  rotulo,
  marcada,
  recusada,
  desabilitada = false,
  aoClicar,
}: {
  rotulo: string;
  marcada: boolean;
  recusada: boolean;
  desabilitada?: boolean;
  aoClicar: () => void;
}) {
  return (
    <button
      type="button"
      className={recusada ? 'chip err' : 'chip'}
      data-cy="produto-tag"
      aria-pressed={marcada}
      disabled={desabilitada}
      aria-describedby={recusada ? 'f-tags-erro' : undefined}
      onClick={aoClicar}
    >
      {recusada ? <Icone nome="error" tamanho="s16" /> : marcada && <Icone nome="tick" tamanho="s16" />}
      {rotulo}
      {recusada && <span className="sr"> (recusada)</span>}
    </button>
  );
}

function BotaoDeSalvar({
  acao,
  salvando,
  rotulo,
  primario = false,
  aoClicar,
}: {
  acao: Acao;
  salvando: Acao | undefined;
  rotulo: string;
  primario?: boolean;
  aoClicar?: (acao: Acao) => void;
}) {
  const carregando = salvando === acao;
  return (
    <button
      type={primario ? 'submit' : 'button'}
      data-cy={`produto-${acao}`}
      className={primario ? 'btn pri' : 'btn sec'}
      disabled={!!salvando && !carregando}
      aria-busy={carregando || undefined}
      onClick={aoClicar ? () => aoClicar(acao) : undefined}
    >
      {carregando && <span className="spin" aria-hidden="true" />}
      {rotulo}
    </button>
  );
}
