import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import { Banner, CampoDeTexto, ErroDoCampo, Rotulo } from '../../componentes/basicos.tsx';
import { CampoDeValorEmReais } from '../../componentes/campos.tsx';
import {
  BannerDaFalha,
  ResumoDosCampos,
  useCargaDoFormulario,
  useRascunhoDoFormulario,
  useResumoDeErros,
  VoltarPara,
} from '../../componentes/casca-de-formulario.tsx';
import { DIMENSAO_MINIMA, enviarImagem, LIMITE_EM_MB } from '../../componentes/envio-de-imagem.ts';
import { Galeria } from '../../componentes/Galeria.tsx';
import { Icone } from '../../componentes/Icone.tsx';
import { Aviso, CabecalhoDaPagina, CartaoDeSecao, CartaoSituacao, SeloDeStatus } from '../../componentes/pagina.tsx';
import { SairSemSalvar } from '../../componentes/SairSemSalvar.tsx';
import { retomarRascunho } from '../../sessao/rascunho.ts';
import { mensagemDaFalha } from '../api/mensagens.ts';
import { precisaReler, type Falha } from '../api/redeApi.ts';
import { DialogoComMotivo, type ResultadoDaAcao } from '../componentes/DialogoComMotivo.tsx';
import { SeloDoEncontro } from '../componentes/SeloDoEncontro.tsx';
import {
  corpoDaMudanca,
  cortarEmCodePoints,
  formularioDoEncontro,
  formularioVazio,
  avisoDeFotosSemEnvio,
  LIMITE_DAS_OBSERVACOES,
  LIMITE_DO_ENDERECO,
  MARCA_SEM_ENVIO,
  semEnvio,
  LIMITE_DO_RESUMO,
  montarCriacao,
  planoDeEdicao,
  tituloDaMudanca,
  validar,
  type Campo,
  type ErroDeCampo,
  type EstadoDoFormulario,
  type PlanoDeEdicao,
} from '../dominio/formulario.ts';
import {
  handleDoInstagram,
  LIMITE_DA_URL_DO_INSTAGRAM,
  LIMITE_DO_LINK_DO_CONVITE,
  EXEMPLO_DO_INSTAGRAM,
  MENSAGEM_DO_INSTAGRAM,
  MENSAGEM_DO_LINK,
  type CodigoDoInstagram,
  type CodigoDoLink,
} from '../dominio/links.ts';
import { chaves, ESTRUTURAS, IDADES, ITENS_PARA_LEVAR, PORTES, UFS, UNIDADES, UNIDADES_OFERECIDAS, unidadeComoAparece } from '../dominio/rotulos.ts';
import type { Encontro } from '../dominio/tipos.ts';
import { centavosDoTexto, valorComoOAppMostra } from '../dominio/valor.ts';
import estilos from '../rede.module.css';
import { etagDe, useRede } from '../usarRede.ts';

const AJUDA_DAS_FOTOS = `JPG, PNG ou WebP, até ${LIMITE_EM_MB} MB cada, com pelo menos ${String(DIMENSAO_MINIMA.network_event.largura)} × ${String(DIMENSAO_MINIMA.network_event.altura)} pixels. A primeira é a capa: ela aparece na lista e no app. Arraste para reordenar, ou use os botões de mover. Opcional.`;

function idDoCampo(campo: Campo): string {
  if (campo.startsWith('alt-')) return `fotos-${campo}`;
  if (campo === 'fotos') return 'fotos';
  return `enc-${campo}`;
}

const ROTULO_DO_CAMPO: Partial<Record<Campo, string>> = {
  titulo: 'Título',
  resumo: 'Descrição',
  fotos: 'Fotos',
  inicio: 'Início',
  fim: 'Fim',
  local: 'Nome do lugar',
  endereco: 'Endereço',
  linkDoConvite: 'Link do convite ou ingresso',
  instagram: 'Instagram para dúvidas',
  bairro: 'Bairro',
  cidade: 'Cidade',
  valor: 'Valor em reais',
  observacoes: 'Observações',
  portes: 'Portes aceitos',
};

const CAMPO_DO_SERVIDOR: Record<string, Campo> = {
  title: 'titulo',
  summary: 'resumo',
  starts_at: 'inicio',
  ends_at: 'fim',
  'place.place_name': 'local',
  'place.neighborhood': 'bairro',
  'place.city': 'cidade',
  notes: 'observacoes',
  street_address: 'endereco',
  ticket_url: 'linkDoConvite',
  instagram_url: 'instagram',
  'admission.price': 'valor',
  'admission.price.amount': 'valor',
  accepted_sizes: 'portes',
  images: 'fotos',
};

function errosDoServidor(falha: Falha): ErroDeCampo[] {
  if (falha.tipo !== 'validacao') return [];
  const texto = mensagemDaFalha(falha, 'salvar');
  return falha.erros.flatMap((e) => {
    const campo = CAMPO_DO_SERVIDOR[e.field];
    if (!campo) return [];
    const mensagem =
      campo === 'endereco' && e.code === 'contact_or_payment_detected'
        ? 'Tire do endereço telefone, e-mail, link, perfil ou chave Pix. Rua, número e CEP podem ficar.'
        : campo === 'linkDoConvite'
          ? (MENSAGEM_DO_LINK[e.code as CodigoDoLink] ?? MENSAGEM_DO_LINK.ticket_url_invalid)
          : campo === 'instagram'
            ?
              (MENSAGEM_DO_INSTAGRAM[e.code as CodigoDoInstagram] ?? MENSAGEM_DO_INSTAGRAM.instagram_url_invalid)
            : texto;
    return [{ campo, rotulo: ROTULO_DO_CAMPO[campo] ?? campo, mensagem }];
  });
}

function comparavel(f: EstadoDoFormulario): string {
  return JSON.stringify({ ...f, fotos: f.fotos.map((x) => [x.uploadId ?? x.chave, x.alt]) });
}

interface DialogoPendente {
  plano: PlanoDeEdicao;
}

export default function FormularioDoEncontro() {
  const { eventSlug } = useParams();
  const editando = eventSlug !== undefined;
  const modo = editando ? 'editar' : 'novo';
  const { rede, cliente } = useRede();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [encontro, setEncontro] = useState<Encontro>();
  const [etag, setEtag] = useState<string>();
  const [f, setF] = useState<EstadoDoFormulario>(() => (editando ? formularioVazio() : (retomarRascunho<EstadoDoFormulario>(pathname) ?? formularioVazio())));
  const [base, setBase] = useState<EstadoDoFormulario>(formularioVazio);
  const [tentou, setTentou] = useState(false);
  const [doServidor, setDoServidor] = useState<ErroDeCampo[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<string>();
  const [nadaMudou, setNadaMudou] = useState(false);
  const [dialogo, setDialogo] = useState<DialogoPendente>();
  const { chave: chaveDaCarga, fase, definir: setCarga, recarregar } = useCargaDoFormulario(eventSlug);
  const { referencia: resumo, focar: mostrarErros } = useResumoDeErros();
  const liberado = useRef(false);

  const mudar = useCallback(<K extends keyof EstadoDoFormulario>(campo: K, valor: EstadoDoFormulario[K]) => {
    setF((atual) => ({ ...atual, [campo]: valor }));
    setNadaMudou(false);
    setDoServidor((e) => e.filter((x) => x.campo !== campo));
  }, []);

  useEffect(() => {
    if (!eventSlug) return;
    let ativo = true;
    const chave = chaveDaCarga;
    void rede.obter(eventSlug).then((r) => {
      if (!ativo) return;
      if (!r.ok) {
        setCarga({ chave, fase: r.falha.tipo === 'nao-encontrado' ? 'nao-encontrado' : 'erro' });
        return;
      }
      const doEncontro = formularioDoEncontro(r.dados);
      setEncontro(r.dados);
      setEtag(etagDe(r.dados));
      setBase(doEncontro);
      setF(retomarRascunho<EstadoDoFormulario>(pathname) ?? doEncontro);
      setTentou(false);
      setDoServidor([]);
      setCarga({ chave, fase: 'pronto' });
    });
    return () => {
      ativo = false;
    };
  }, [rede, eventSlug, pathname, chaveDaCarga, setCarga]);

  useRascunhoDoFormulario(pathname, f, (atual) => ({
    ...atual,
    fotos: atual.fotos.filter((x) => x.uploadId),
  }));

  const errosLocais = useMemo(() => (tentou ? validar(f, modo) : []), [tentou, f, modo]);
  const erros = [...errosLocais, ...doServidor.filter((s) => !errosLocais.some((l) => l.campo === s.campo))];
  const erroDe = (campo: Campo) => erros.find((e) => e.campo === campo)?.mensagem;

  const sujo = fase === 'pronto' && comparavel(f) !== comparavel(editando ? base : formularioVazio());
  const publicado = encontro?.publication_status === 'published';
  const rascunho = encontro?.publication_status === 'draft';
  const cancelado = encontro?.publication_status === 'cancelled';
  const removido = encontro?.publication_status === 'removed';
  /**
   * UMA trava, de novo, e e a terceira forma que esta linha tem no mesmo dia.
   *
   * Ela era `editando && !publicado`, e estava certa enquanto rascunho nao
   * existia: os unicos estados nao-publicados eram `cancelled` e `removed`, que
   * de fato nao mudam mais nada. Com o rascunho ela passou a trancar o que o
   * cliente pediu para abrir, e virou DUAS -- lugar aberto no rascunho, acesso
   * ainda fechado -- porque a decisao daquele momento nomeava *"data, horario e
   * lugar"* e o servidor ainda recusava a mudanca de acesso.
   *
   * Com *"Sim, abrir junto"* (15/11/2026) as duas condicoes ficaram IDENTICAS, e
   * manter duas expressoes iguais com nomes diferentes e convite a divergirem na
   * proxima mudanca de uma delas. Voltam a ser uma, agora com a condicao certa:
   * o que fecha a edicao e o encontro ter saido de circulacao
   * (`cancelled`/`removed`), e nao ele ainda nao ter entrado.
   */
  const travarLugarEAcesso = editando && (cancelado || removido);

  function sair(aviso: string) {
    liberado.current = true;
    void navigate('/rede', { state: { aviso } });
  }

  function tratarFalha(r: Falha, acao: string) {
    const noCampo = errosDoServidor(r);
    if (noCampo.length) {
      setDoServidor(noCampo);
      mostrarErros();
      return;
    }
    if (precisaReler(r)) recarregar();
    setFalha(mensagemDaFalha(r, acao));
  }

  async function salvar() {
    if (salvando) return;
    setTentou(true);
    setFalha(undefined);
    setDoServidor([]);
    if (validar(f, modo).length > 0) {
      mostrarErros();
      return;
    }
    if (!editando) {
      setSalvando(true);
      const r = await rede.criar(montarCriacao(f));
      setSalvando(false);
      // "Rascunho salvo", e nao "Evento publicado": desde 15/11/2026 a criacao
      // NAO publica (ADR-0027 item 25), e a mensagem antiga dizia a quem opera
      // que o encontro estava no app quando ele nao estava em lugar nenhum.
      if (r.ok) sair('Rascunho salvo. Ele não aparece no app até você publicar.');
      else tratarFalha(r.falha, 'salvar o rascunho');
      return;
    }
    if (!encontro || !etag) return;
    const plano = planoDeEdicao(encontro, travarLugarEAcesso ? { ...f, ...lugarEAcessoDe(base) } : f);
    if (!plano.patch && !plano.mudanca && !plano.acesso) {
      setNadaMudou(true);
      return;
    }
    if (plano.mudanca || plano.acesso) {
      setDialogo({ plano });
      return;
    }
    setSalvando(true);
    const r = await rede.atualizar(encontro.slug, etag, plano.patch ?? {});
    setSalvando(false);
    if (r.ok) sair('Alterações salvas. O app já mostra os dados novos.');
    else tratarFalha(r.falha, 'salvar as alterações');
  }

  async function executarComMotivo(plano: PlanoDeEdicao, motivo: string): Promise<ResultadoDaAcao> {
    if (!encontro || !etag) return { ok: false, mensagem: 'Recarregue a página e tente de novo.' };
    let slug = encontro.slug;
    let versaoAtual = etag;
    const passos: Array<() => Promise<{ ok: true; dados: Encontro; etag: string | null } | { ok: false; falha: Falha }>> = [];
    if (plano.patch) {
      const patch = plano.patch;
      passos.push(() => rede.atualizar(slug, versaoAtual, patch));
    }
    if (plano.mudanca) {
      const mudanca = plano.mudanca;
      passos.push(() => rede.mover(slug, versaoAtual, { ...mudanca, reason: motivo }));
    }
    if (plano.acesso) {
      const acesso = plano.acesso;
      passos.push(() => rede.mudarAcesso(slug, versaoAtual, { ...acesso, reason: motivo }));
    }
    for (const [i, passo] of passos.entries()) {
      const r = await passo();
      if (!r.ok) {
        const parcial = i > 0 ? ' Uma parte das alterações já foi salva; a página foi atualizada.' : '';
        if (i > 0 || precisaReler(r.falha)) recarregar();
        const noCampo = errosDoServidor(r.falha);
        if (noCampo.length) {
          setTentou(true);
          setDoServidor(noCampo);
          return { ok: false, mensagem: noCampo.map((e) => e.mensagem).join(' ') + parcial };
        }
        return { ok: false, mensagem: mensagemDaFalha(r.falha, 'salvar a mudança') + parcial };
      }
      slug = r.dados.slug;
      versaoAtual = etagDe(r.dados);
    }
    sair('Alterações salvas. O app já mostra os dados novos.');
    return { ok: true };
  }

  if (fase === 'carregando') {
    return (
      <p className="t-body-sm c-sec" role="status">
        Carregando o evento…
      </p>
    );
  }
  if (fase === 'nao-encontrado' || fase === 'erro') {
    return (
      <>
        <VoltarParaARede />
        <Banner
          tipo="erro"
          acao={
            fase === 'erro' ? (
              <button type="button" className="btn ghost sm" onClick={recarregar}>
                Atualizar
              </button>
            ) : undefined
          }
        >
          {fase === 'erro' ? 'Não conseguimos carregar o evento.' : 'Este evento não existe mais.'}
        </Banner>
      </>
    );
  }
  if (removido) {
    return (
      <>
        <CabecalhoDaPagina voltar={{ para: '/rede', rotulo: 'Voltar para a Rede' }} titulo={encontro?.title} />
        <Banner tipo="info">Este evento foi removido. Ele não aparece no app e não pode mais ser alterado.</Banner>
      </>
    );
  }

  const centavos = f.pago ? centavosDoTexto(f.valor) : null;
  const previa = centavos ? valorComoOAppMostra(centavos, f.unidade) : `R$ {valor} ${UNIDADES[f.unidade]}`;
  const nErros = erros.length;

  const selo = encontro ? <SeloDoEncontro encontro={encontro} /> : <SeloDeStatus tom="cinza">Rascunho</SeloDeStatus>;

  return (
    <form
      className="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void salvar();
      }}
    >
      <CabecalhoDaPagina
        voltar={{ para: '/rede', rotulo: 'Voltar para a Rede' }}
        titulo={editando ? encontro?.title : 'Novo evento'}
        descricao="Campos com * são obrigatórios."
        acoes={
          editando && encontro?.visibility === 'private' ? (
            <Link className="btn sec" to={`/rede/${encontro.slug}/pedidos`}>
              <Icone nome="groups" tamanho="s20" />
              Pedidos para participar{encontro.pending_request_count ? ` (${encontro.pending_request_count} pendentes)` : ''}
            </Link>
          ) : undefined
        }
      />
      {encontro?.timing === 'ended' && publicado && (
        <Banner tipo="info">Este evento já aconteceu. Você ainda pode corrigir os dados, e a correção aparece no app.</Banner>
      )}
      {rascunho && (
        <Banner tipo="info">
          Este evento está em rascunho e não aparece no app. Você pode corrigir qualquer dado, inclusive data, horário, local,
          quem pode participar e o valor, e ninguém é avisado.
        </Banner>
      )}
      {cancelado && (
        <Banner tipo="info">
          Este evento foi cancelado. Você ainda pode corrigir título, descrição, fotos e detalhes; data, local e acesso não mudam mais.
        </Banner>
      )}
      <BannerDaFalha falha={falha === undefined ? undefined : { texto: falha }} />
      {nadaMudou && !falha && <Banner tipo="info">Nada mudou. Altere algum campo antes de salvar.</Banner>}
      {nErros > 0 && (
        <ResumoDosCampos
          referencia={resumo}
          erros={erros.map((e) => ({ campo: idDoCampo(e.campo), rotulo: e.rotulo }))}
          acao={editando ? 'salvar' : 'salvar o rascunho'}
        />
      )}

      <div className="form-com-situacao">
        <div className="form-secoes">
          <CartaoDeSecao titulo="O evento">
            <div className="inteira">
              <CampoDeTexto id="enc-titulo" rotulo="Título *" valor={f.titulo} aoMudar={(v) => mudar('titulo', v)} maximo={120} erro={erroDe('titulo')} />
            </div>
            <div className="inteira">
              <CampoDaDescricao valor={f.resumo} aoMudar={(v) => mudar('resumo', v)} erro={erroDe('resumo')} />
            </div>
            <div className="inteira">
              <Galeria
                id="fotos"
                titulo="Fotos"
                principal="Capa"
                ajuda={AJUDA_DAS_FOTOS}
                proposito="network_event"
                imagens={f.fotos}
                aoMudar={(atualizar) => setF((atual) => ({ ...atual, fotos: atualizar(atual.fotos) }))}
                enviar={(arquivo, aoProgredir) => enviarImagem(cliente, arquivo, 'network_event', aoProgredir)}
                mostrarErrosDeDescricao={tentou}
                descricaoObrigatoria={false}
                reservaDaDescricao="o título do evento"
                erro={erroDe('fotos')}
                marca={(im) => (semEnvio(im) ? MARCA_SEM_ENVIO : undefined)}
              />
            </div>
            {avisoDeFotosSemEnvio(f) && (
              <div className="inteira">
                <Banner tipo="alerta">{avisoDeFotosSemEnvio(f)}</Banner>
              </div>
            )}
          </CartaoDeSecao>

          <CartaoDeSecao titulo="Quando e onde" grade={false}>
            <fieldset className={estilos.grupo} disabled={travarLugarEAcesso}>
              <legend className="sr">Quando e onde</legend>
              <div className={estilos.grupoCampos}>
                <div className="grade2">
                  <CampoDeDataEHora id="enc-inicio" rotulo="Início *" valor={f.inicio} aoMudar={(v) => mudar('inicio', v)} erro={erroDe('inicio')} />
                  <CampoDeDataEHora id="enc-fim" rotulo="Fim" valor={f.fim} aoMudar={(v) => mudar('fim', v)} erro={erroDe('fim')} />
                  <CampoDeTexto
                    id="enc-local"
                    rotulo="Nome do lugar *"
                    valor={f.local}
                    aoMudar={(v) => mudar('local', v)}
                    maximo={80}
                    ajuda="Como o lugar é conhecido, do jeito que aparece no app. Por exemplo: Praça Benedito Calixto ou Parque da Aclimação. Rua e número vão em Endereço."
                    erro={erroDe('local')}
                  />
                  <CampoDoEndereco valor={f.endereco} aoMudar={(v) => mudar('endereco', v)} erro={erroDe('endereco')} />
                </div>
                <div className={estilos.row3}>
                  <CampoDeTexto id="enc-bairro" rotulo="Bairro *" valor={f.bairro} aoMudar={(v) => mudar('bairro', v)} maximo={60} erro={erroDe('bairro')} />
                  <CampoDeTexto id="enc-cidade" rotulo="Cidade *" valor={f.cidade} aoMudar={(v) => mudar('cidade', v)} maximo={60} erro={erroDe('cidade')} />
                  <div className="field">
                    <label htmlFor="enc-uf">
                      <Rotulo texto="UF *" />
                    </label>
                    <select id="enc-uf" className={estilos.selecao} value={f.uf} onChange={(e) => mudar('uf', e.target.value)}>
                      {UFS.map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </fieldset>
          </CartaoDeSecao>

          <CartaoDeSecao titulo="Participação" grade={false}>
            <fieldset className={estilos.grupo} disabled={travarLugarEAcesso}>
              <legend className="sr">Participação</legend>
              <div className={estilos.grupoCampos}>
                <GrupoDeOpcoes rotulo="Quem pode participar *">
                  <Opcao nome="visibilidade" marcada={f.visibilidade === 'public'} aoMarcar={() => mudar('visibilidade', 'public')} titulo="Público">
                    Qualquer pessoa vê o evento no app e pode ir.
                  </Opcao>
                  <Opcao nome="visibilidade" marcada={f.visibilidade === 'private'} aoMarcar={() => mudar('visibilidade', 'private')} titulo="Privado">
                    Quem quer ir faz um pedido, e você aprova ou recusa aqui. No app, o local e os detalhes só aparecem para quem for aprovado. Quem for recusado não é avisado.
                  </Opcao>
                </GrupoDeOpcoes>
                <GrupoDeOpcoes rotulo="Custo *">
                  <Opcao nome="custo" marcada={!f.pago} aoMarcar={() => mudar('pago', false)} titulo="Gratuito">
                    Sem custo para participar.
                  </Opcao>
                  <Opcao nome="custo" marcada={f.pago} aoMarcar={() => mudar('pago', true)} titulo="Pago">
                    O app mostra o valor. O Bichu não cobra, não recebe e não mostra como pagar.
                  </Opcao>
                </GrupoDeOpcoes>
                {f.pago && (
                  <div className={estilos.blocoInterno}>
                    <div className="grade2">
                      <CampoDeValorEmReais
                        id="enc-valor"
                        rotulo="Valor em reais *"
                        valor={f.valor}
                        aoMudar={(v) => mudar('valor', v)}
                        maximo={12}
                        erro={erroDe('valor')}
                      />
                      <div className="field">
                        <label htmlFor="enc-unidade">Cobrado</label>
                        <select
                          id="enc-unidade"
                          className={estilos.selecao}
                          value={unidadeComoAparece(f.unidade)}
                          onChange={(e) => mudar('unidade', e.target.value as EstadoDoFormulario['unidade'])}
                        >
                          {UNIDADES_OFERECIDAS.map((u) => (
                            <option key={u} value={u}>
                              {UNIDADES[u]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <p className={estilos.previa} aria-live="polite">
                      O app mostra: <strong>{previa}</strong>
                    </p>
                  </div>
                )}
              </div>
            </fieldset>
          </CartaoDeSecao>

          <CartaoDeSecao titulo="Links">
            <div className="inteira">
              <Aviso>Os dois aparecem para todos no app. Mudar um deles avisa todos os administradores por e-mail, com o antes e o depois.</Aviso>
            </div>
            <CampoDeTexto
              id="enc-linkDoConvite"
              rotulo="Link do convite ou ingresso"
              tipo="url"
              modoDeEntrada="url"
              valor={f.linkDoConvite}
              aoMudar={(v) => mudar('linkDoConvite', v)}
              maximo={LIMITE_DO_LINK_DO_CONVITE}
              ajuda="Onde as pessoas se inscrevem ou compram o ingresso. Começa com https://. Opcional."
              erro={erroDe('linkDoConvite')}
            />
            <CampoDoInstagram valor={f.instagram} aoMudar={(v) => mudar('instagram', v)} erro={erroDe('instagram')} />
          </CartaoDeSecao>

          <CartaoDeSecao titulo="Para o tutor">
            <div className="inteira">
              <GrupoDeCaixas
                rotulo="O que levar"
                ajuda="Marque o que aparece no app."
                opcoes={ITENS_PARA_LEVAR}
                marcadas={f.levar}
                aoMudar={(v) => mudar('levar', v)}
              />
            </div>
            <div className="inteira">
              <CampoDeObservacoes valor={f.observacoes} aoMudar={(v) => mudar('observacoes', v)} erro={erroDe('observacoes')} />
            </div>
          </CartaoDeSecao>

          <CartaoDeSecao titulo="Detalhes">
            <div className="inteira">
              <GrupoDeCaixas
                id="enc-portes"
                rotulo="Portes aceitos *"
                ajuda="Com os quatro marcados, o app mostra “Todos os portes”."
                opcoes={PORTES}
                marcadas={f.portes}
                aoMudar={(v) => mudar('portes', v)}
                erro={erroDe('portes')}
              />
            </div>
            <div className="inteira">
              <GrupoDeRadios rotulo="Idade dos cachorros *" nome="idade" opcoes={IDADES} valor={f.idade} aoMudar={(v) => mudar('idade', v)} />
            </div>
            <SimOuNao
              rotulo="Vacinação em dia exigida *"
              nome="vacina"
              valor={f.vacina}
              aoMudar={(v) => mudar('vacina', v)}
              ajuda="Sim: o app mostra “Vacinação em dia” em Para quais cachorros."
            />
            <SimOuNao
              rotulo="O local tem área cercada para cachorros soltos *"
              nome="cercada"
              valor={f.cercada}
              aoMudar={(v) => mudar('cercada', v)}
              ajuda="Muda uma linha dos cuidados no app: com área cercada, o cachorro pode ficar solto dentro dela; sem, fica na guia o tempo todo."
            />
            <div className="inteira">
              <GrupoDeCaixas
                rotulo="Acessibilidade e estrutura do local"
                ajuda="Marque só o que existe no local."
                opcoes={ESTRUTURAS}
                marcadas={f.estrutura}
                aoMudar={(v) => mudar('estrutura', v)}
              />
            </div>
          </CartaoDeSecao>
        </div>

        <CartaoSituacao
          selo={selo}
          acoes={
            <>
              <button type="submit" className="btn pri" aria-busy={salvando || undefined}>
                {salvando && <span className="spin" aria-hidden="true" />}
                {editando ? 'Salvar alterações' : 'Salvar rascunho'}
              </button>
              <Link className="btn ghost" to="/rede" aria-disabled={salvando || undefined}>
                Cancelar
              </Link>
            </>
          }
        />
      </div>

      <SairSemSalvar sujo={sujo && !salvando} liberado={liberado} />
      {dialogo && encontro && (
        <DialogoComMotivo
          titulo={tituloDaMudanca(dialogo.plano)}
          corpo={corpoDaMudanca(encontro, f, dialogo.plano)}
          rotuloDoMotivo="Motivo"
          ajudaDoMotivo={
            rascunho
              ? 'Fica registrado para a equipe. Em rascunho ninguém é avisado por e-mail.'
              : 'Vai no e-mail que avisa os administradores. Não aparece no app.'
          }
          rotuloDaAcao="Salvar a mudança"
          perigo={false}
          executar={(motivo) => executarComMotivo(dialogo.plano, motivo)}
          aoFechar={() => setDialogo(undefined)}
        />
      )}
    </form>
  );
}

/**
 * O que a trava devolve ao valor original antes de montar o plano. Voltou a ser
 * uma funcao so quando as duas travas voltaram a ser uma (15/11/2026): ver
 * `travarLugarEAcesso`.
 */
function lugarEAcessoDe(b: EstadoDoFormulario): Partial<EstadoDoFormulario> {
  const { inicio, fim, local, endereco, bairro, cidade, uf, visibilidade, pago, valor, unidade } = b;
  return { inicio, fim, local, endereco, bairro, cidade, uf, visibilidade, pago, valor, unidade };
}

function VoltarParaARede() {
  return (
    <VoltarPara para="/rede">Voltar para a Rede</VoltarPara>
  );
}

function CampoDeDataEHora({ id, rotulo, valor, aoMudar, erro }: { id: string; rotulo: string; valor: string; aoMudar: (v: string) => void; erro?: string | undefined }) {
  return (
    <div className={erro ? 'field err' : 'field'}>
      <label htmlFor={id}>
        <Rotulo texto={rotulo} />
      </label>
      <input
        className="input"
        id={id}
        type="datetime-local"
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        aria-invalid={erro ? true : undefined}
        aria-describedby={`${id}-ajuda`}
      />
      {erro ? (
        <ErroDoCampo id={`${id}-ajuda`}>{erro}</ErroDoCampo>
      ) : (
        <span className="help" id={`${id}-ajuda`}>
          Horário de Brasília.
        </span>
      )}
    </div>
  );
}

function CampoDaDescricao({ valor, aoMudar, erro }: { valor: string; aoMudar: (v: string) => void; erro?: string | undefined }) {
  const id = 'enc-resumo';
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${String(el.scrollHeight)}px`;
  }, [valor]);
  return (
    <div className={erro ? 'field err' : 'field'}>
      <label htmlFor={id}>
        <Rotulo texto="Descrição *" />
      </label>
      <textarea
        ref={area}
        id={id}
        rows={3}
        className={`input ${estilos.areaQueCresce ?? ''}`}
        value={valor}
        onChange={(e) => aoMudar(cortarEmCodePoints(e.target.value, LIMITE_DO_RESUMO))}
        aria-invalid={erro ? true : undefined}
        aria-describedby={`${id}-ajuda ${id}-contador`}
      />
      <div className="dica-linha">
        {erro ? (
          <span className="help err" id={`${id}-ajuda`} aria-live="polite">
            <Icone nome="error" tamanho="s20" />
            {erro}
          </span>
        ) : (
          <span className="help" id={`${id}-ajuda`}>
            Aparece na lista de eventos do app e no topo da página do evento.
          </span>
        )}
        <span className="help contador" id={`${id}-contador`}>
          {[...valor].length}/{LIMITE_DO_RESUMO}
        </span>
      </div>
    </div>
  );
}

function CampoDoEndereco({ valor, aoMudar, erro }: { valor: string; aoMudar: (v: string) => void; erro?: string | undefined }) {
  const id = 'enc-endereco';
  return (
    <div className={erro ? 'field err' : 'field'}>
      <label htmlFor={id}>Endereço</label>
      <input
        id={id}
        className="input"
        autoComplete="off"
        value={valor}
        onChange={(e) => aoMudar(cortarEmCodePoints(e.target.value, LIMITE_DO_ENDERECO))}
        aria-invalid={erro ? true : undefined}
        aria-describedby={`${id}-ajuda ${id}-contador`}
      />
      <div className="dica-linha">
        {erro ? (
          <span className="help err" id={`${id}-ajuda`} aria-live="polite">
            <Icone nome="error" tamanho="s20" />
            {erro}
          </span>
        ) : (
          <span className="help" id={`${id}-ajuda`}>
            Rua e número de um lugar público, nunca de uma casa. No app, só quem tem conta vê. Por exemplo: Rua Mourato Coelho, 1200 – Pinheiros, São Paulo/SP. Opcional.
          </span>
        )}
        <span className="help contador" id={`${id}-contador`}>
          {[...valor].length}/{LIMITE_DO_ENDERECO}
        </span>
      </div>
    </div>
  );
}

function CampoDoInstagram({ valor, aoMudar, erro }: { valor: string; aoMudar: (v: string) => void; erro?: string | undefined }) {
  const id = 'enc-instagram';
  const handle = valor.trim() ? handleDoInstagram(valor) : null;
  return (
    <div className={erro ? 'field err' : 'field'}>
      <label htmlFor={id}>Instagram para dúvidas</label>
      <input
        id={id}
        className="input"
        autoComplete="off"
        inputMode="url"
        maxLength={LIMITE_DA_URL_DO_INSTAGRAM}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        aria-invalid={erro ? true : undefined}
        aria-describedby={`${id}-ajuda ${id}-como-fica`}
      />
      {erro ? (
        <span className="help err" id={`${id}-ajuda`} aria-live="polite">
          <Icone nome="error" tamanho="s20" />
          {erro}
        </span>
      ) : (
        <span className="help" id={`${id}-ajuda`}>
          Endereço completo do perfil, com https://. Por exemplo: {EXEMPLO_DO_INSTAGRAM}
        </span>
      )}
      <span className="help" id={`${id}-como-fica`} aria-live="polite">
        {handle ? `Aparece no app como @${handle}.` : ''}
      </span>
    </div>
  );
}

function CampoDeObservacoes({ valor, aoMudar, erro }: { valor: string; aoMudar: (v: string) => void; erro?: string | undefined }) {
  const id = 'enc-observacoes';
  return (
    <div className={erro ? 'field err' : 'field'}>
      <label htmlFor={id}>Observações</label>
      <textarea
        id={id}
        className={`input ${estilos.area ?? ''}`}
        maxLength={LIMITE_DAS_OBSERVACOES}
        placeholder="Algo que quem vai precisa saber."
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        aria-invalid={erro ? true : undefined}
        aria-describedby={`${id}-ajuda ${id}-contador`}
      />
      <div className="dica-linha">
        {erro ? (
          <span className="help err" id={`${id}-ajuda`} aria-live="polite">
            <Icone nome="error" tamanho="s20" />
            {erro}
          </span>
        ) : (
          <span className="help" id={`${id}-ajuda`}>
            Aparece para todos, no fim da página do evento. Não coloque telefone, e-mail, chave Pix nem dados de outra pessoa.
          </span>
        )}
        <span className="help contador" id={`${id}-contador`}>
          {valor.length}/{LIMITE_DAS_OBSERVACOES}
        </span>
      </div>
    </div>
  );
}

function GrupoDeOpcoes({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <fieldset className={`field ${estilos.grupo ?? ''}`}>
      <legend className="lab">
        <Rotulo texto={rotulo} />
      </legend>
      <div className={estilos.opcoes}>{children}</div>
    </fieldset>
  );
}

/** Radio em cartao: o titulo e, quando houver, a ajuda embaixo dele. */
function Opcao({ nome, marcada, aoMarcar, titulo, children }: { nome: string; marcada: boolean; aoMarcar: () => void; titulo: string; children?: ReactNode }) {
  const id = useId();
  return (
    <label className={estilos.opcao}>
      <input type="radio" name={nome} checked={marcada} onChange={aoMarcar} {...(children ? { 'aria-describedby': id } : {})} />
      <span className={estilos.opcaoTexto}>
        <span className={estilos.opcaoTitulo}>{titulo}</span>
        {children && (
          <span className={estilos.opcaoAjuda} id={id}>
            {children}
          </span>
        )}
      </span>
    </label>
  );
}

function GrupoDeCaixas<K extends string>({
  id,
  rotulo,
  ajuda,
  opcoes,
  marcadas,
  aoMudar,
  erro,
}: {
  id?: string;
  rotulo: string;
  ajuda: string;
  opcoes: Record<K, string>;
  marcadas: K[];
  aoMudar: (v: K[]) => void;
  erro?: string | undefined;
}) {
  const idDaAjuda = useId();
  return (
    <fieldset className={`field ${estilos.grupo ?? ''} ${erro ? 'err' : ''}`} aria-describedby={idDaAjuda} {...(id ? { id, tabIndex: -1 } : {})}>
      <legend className="lab">
        <Rotulo texto={rotulo} />
      </legend>
      <div className="checks">
        {chaves(opcoes).map((k) => (
          <label key={k} className="check">
            <input
              type="checkbox"
              checked={marcadas.includes(k)}
              onChange={(e) => aoMudar(e.target.checked ? [...marcadas, k] : marcadas.filter((x) => x !== k))}
            />
            <span>{opcoes[k]}</span>
          </label>
        ))}
      </div>
      {erro ? (
        <ErroDoCampo id={idDaAjuda}>{erro}</ErroDoCampo>
      ) : (
        <span className="help" id={idDaAjuda}>
          {ajuda}
        </span>
      )}
    </fieldset>
  );
}

function GrupoDeRadios<K extends string>({ rotulo, nome, opcoes, valor, aoMudar }: { rotulo: string; nome: string; opcoes: Record<K, string>; valor: K; aoMudar: (v: K) => void }) {
  return (
    <GrupoDeOpcoes rotulo={rotulo}>
      {chaves(opcoes).map((k) => (
        <Opcao key={k} nome={nome} marcada={valor === k} aoMarcar={() => aoMudar(k)} titulo={opcoes[k]} />
      ))}
    </GrupoDeOpcoes>
  );
}

function SimOuNao({ rotulo, nome, valor, aoMudar, ajuda }: { rotulo: string; nome: string; valor: boolean; aoMudar: (v: boolean) => void; ajuda: string }) {
  const id = useId();
  return (
    <fieldset className={`field ${estilos.grupo ?? ''}`} aria-describedby={id}>
      <legend className="lab">
        <Rotulo texto={rotulo} />
      </legend>
      <div className={`${estilos.opcoes ?? ''} ${estilos.opcoesEmPilha ?? ''}`}>
        <Opcao nome={nome} marcada={valor} aoMarcar={() => aoMudar(true)} titulo="Sim" />
        <Opcao nome={nome} marcada={!valor} aoMarcar={() => aoMudar(false)} titulo="Não" />
      </div>
      <span className="help" id={id}>
        {ajuda}
      </span>
    </fieldset>
  );
}
