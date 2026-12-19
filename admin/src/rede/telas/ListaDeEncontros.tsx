import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { BarraDeListagem } from '../../componentes/BarraDeListagem.tsx';
import { Banner, EstadoVazio, LinhasCarregando } from '../../componentes/basicos.tsx';
import { DialogoDeConfirmacao, type ResultadoDaAcaoConfirmada } from '../../componentes/DialogoDeConfirmacao.tsx';
import { Icone } from '../../componentes/Icone.tsx';
import { useAvisoDaNavegacao, useListaPaginada, useParametrosDaLista } from '../../componentes/lista.ts';
import { MenuDeAcoes, type ItemDoMenu } from '../../componentes/MenuDeAcoes.tsx';
import { mensagemDaFalha } from '../api/mensagens.ts';
import { precisaReler } from '../api/redeApi.ts';
import { DialogoComMotivo, type ResultadoDaAcao } from '../componentes/DialogoComMotivo.tsx';
import { SeloDaOrigem } from '../componentes/SeloDaOrigem.tsx';
import { SeloDoEncontro } from '../componentes/SeloDoEncontro.tsx';
import { dataCurta, faixaDeHorario } from '../dominio/horario.ts';
import {
  acoesDoEncontro,
  consultaDaLista,
  textosDoCancelamento,
  ehFiltro,
  ehOrdem,
  ehOrigem,
  FILTROS,
  ORIGENS,
  textoDaContagem,
  textoSemResultado,
  type Filtro,
  type Origem,
} from '../dominio/lista.ts';
import { ORDENS } from '../dominio/rotulos.ts';
import type { Encontro, OrdemDaLista } from '../dominio/tipos.ts';
import { valorComoOAppMostra } from '../dominio/valor.ts';
import estilos from '../rede.module.css';
import { etagDe, useRede } from '../usarRede.ts';

const POR_PAGINA = 20;
const PADROES = { q: '', filtro: 'todos', ordem: 'agenda', origem: '' };

function textoDoAcesso(e: Encontro): string {
  const preco = e.admission.price;
  return e.admission.kind === 'paid' && preco ? valorComoOAppMostra(preco.amount, preco.unit) : 'Gratuito';
}

export default function ListaDeEncontros() {
  const { rede } = useRede();
  const navigate = useNavigate();
  const [p, mudar] = useParametrosDaLista(PADROES);
  const [aviso, fecharAviso] = useAvisoDaNavegacao();
  const [avisoLocal, setAvisoLocal] = useState<{ tipo: 'ok' | 'erro'; texto: string }>();
  const [publicar, setPublicar] = useState<Encontro>();
  const [cancelar, setCancelar] = useState<Encontro>();
  const [remover, setRemover] = useState<Encontro>();

  const filtro: Filtro = ehFiltro(p.filtro) ? p.filtro : 'todos';
  const ordem: OrdemDaLista = ehOrdem(p.ordem) ? p.ordem : 'agenda';
  const origem: Origem | '' = ehOrigem(p.origem) ? p.origem : '';
  const q = p.q.trim().length >= 2 ? p.q.trim() : '';
  const chave = JSON.stringify([q, filtro, ordem, origem]);

  const buscar = useCallback(
    async (pagina: number) => {
      const r = await rede.listar(consultaDaLista(filtro, q, ordem, pagina, POR_PAGINA, origem));
      return r.ok ? { itens: r.dados.items, total: r.dados.total } : undefined;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rede, chave],
  );
  const { estado, carregarMais, recarregar, substituir } = useListaPaginada<Encontro>(chave, buscar);

  const temFiltro = filtro !== 'todos' || origem !== '';
  const temBusca = p.q.trim() !== '';
  const semNada = estado.fase === 'pronto' && estado.total === 0 && !temFiltro && !q;

  function mostrar(tipo: 'ok' | 'erro', texto: string) {
    fecharAviso();
    setAvisoLocal({ tipo, texto });
  }

  async function executarCancelamento(e: Encontro, motivo: string): Promise<ResultadoDaAcao> {
    const r = await rede.cancelar(e.slug, etagDe(e), motivo);
    if (r.ok) {
      substituir((x) => x.slug === e.slug, r.dados);
      mostrar('ok', textosDoCancelamento(e).sucesso);
      return { ok: true };
    }
    if (precisaReler(r.falha)) recarregar();
    return { ok: false, mensagem: mensagemDaFalha(r.falha, 'cancelar o evento') };
  }

  async function executarPublicacao(e: Encontro): Promise<ResultadoDaAcaoConfirmada> {
    const r = await rede.publicar(e.slug, etagDe(e));
    if (r.ok) {
      substituir((x) => x.slug === e.slug, r.dados);
      mostrar('ok', `“${e.title}” foi publicado. Ele já aparece no app.`);
      return { ok: true };
    }
    if (precisaReler(r.falha)) recarregar();
    return { ok: false, mensagem: mensagemDaFalha(r.falha, 'publicar o evento') };
  }

  async function executarRemocao(e: Encontro): Promise<ResultadoDaAcaoConfirmada> {
    const r = await rede.remover(e.slug, etagDe(e));
    if (r.ok) {
      recarregar();
      mostrar('ok', 'Evento removido. Ele saiu da Rede do app.');
      return { ok: true };
    }
    if (precisaReler(r.falha)) recarregar();
    return { ok: false, mensagem: mensagemDaFalha(r.falha, 'remover o evento') };
  }

  function itensDoMenu(e: Encontro): ItemDoMenu[] {
    const a = acoesDoEncontro(e);
    const itens: ItemDoMenu[] = [];
    if (a.publicar) itens.push({ rotulo: 'Publicar evento', icone: 'check', aoEscolher: () => setPublicar(e) });
    if (a.editar) itens.push({ rotulo: 'Editar', icone: 'edit', aoEscolher: () => void navigate(`/rede/${e.slug}`) });
    if (a.pedidos) itens.push({ rotulo: 'Ver pedidos para participar', icone: 'groups', aoEscolher: () => void navigate(`/rede/${e.slug}/pedidos`) });
    if (a.cancelar) itens.push({ rotulo: 'Cancelar evento', icone: 'close', perigo: true, aoEscolher: () => setCancelar(e) });
    if (a.remover) itens.push({ rotulo: 'Remover', icone: 'delete', perigo: true, aoEscolher: () => setRemover(e) });
    return itens;
  }

  const cabecalho = (
    <header className="pghead">
      <div>
        <h1 className="t-headline">Rede</h1>
        <p className="t-body-sm c-sec">Eventos presenciais de cachorros em praças e parques.</p>
      </div>
      <Link className="btn pri" to="/rede/novo">
        <Icone nome="add" tamanho="s20" />
        Novo evento
      </Link>
    </header>
  );

  const avisoVisivel = avisoLocal ?? (aviso ? { tipo: 'ok' as const, texto: aviso } : undefined);
  const bannerDeAviso = avisoVisivel && (
    <Banner
      tipo={avisoVisivel.tipo}
      aoFechar={() => {
        setAvisoLocal(undefined);
        fecharAviso();
      }}
    >
      {avisoVisivel.texto}
    </Banner>
  );

  const dialogos = (
    <>
      {publicar && (
        <DialogoDeConfirmacao
          titulo={`Publicar “${publicar.title}”?`}
          corpo="O evento passa a aparecer no app para os tutores, e todos os administradores recebem aviso por e-mail. Para desmarcá-lo depois, use Cancelar evento."
          rotuloDaAcao="Publicar"
          perigo={false}
          executar={() => executarPublicacao(publicar)}
          aoFechar={() => setPublicar(undefined)}
        />
      )}
      {cancelar && (
        <DialogoComMotivo
          titulo={`Cancelar “${cancelar.title}”?`}
          corpo={[textosDoCancelamento(cancelar).corpo]}
          rotuloDoMotivo="Motivo"
          ajudaDoMotivo="Só a equipe vê. Não aparece no app."
          rotuloDaAcao="Cancelar evento"
          rotuloDeVoltar="Voltar"
          perigo
          executar={(motivo) => executarCancelamento(cancelar, motivo)}
          aoFechar={() => setCancelar(undefined)}
        />
      )}
      {remover && (
        <DialogoDeConfirmacao
          titulo={`Remover “${remover.title}”?`}
          corpo="O evento sai do app, e não dá para desfazer. Para avisar que ele não vai acontecer, use Cancelar evento."
          rotuloDaAcao="Remover"
          executar={() => executarRemocao(remover)}
          aoFechar={() => setRemover(undefined)}
        />
      )}
    </>
  );

  if (semNada) {
    return (
      <>
        {cabecalho}
        {bannerDeAviso}
        <EstadoVazio
          titulo="A Rede ainda não tem eventos"
          corpo="Cadastre o primeiro. Ele aparece no app quando for publicado."
          acao="Novo evento"
          destino="/rede/novo"
        />
      </>
    );
  }

  const semResultado = textoSemResultado(filtro, p.q, origem);
  const limpar = temBusca && temFiltro ? 'Limpar busca e filtro' : temBusca ? 'Limpar busca' : temFiltro ? 'Limpar filtro' : undefined;
  const limparTudo = () => mudar({ q: '', filtro: 'todos', origem: '' });

  return (
    <>
      {cabecalho}
      {bannerDeAviso}
      {estado.fase === 'erro' && (
        <Banner
          tipo="erro"
          acao={
            <button type="button" className="btn ghost sm" onClick={recarregar}>
              Atualizar
            </button>
          }
        >
          Não conseguimos carregar os eventos.
        </Banner>
      )}
      <BarraDeListagem
        rotuloDaBusca="Buscar eventos"
        placeholder="Buscar por título, resumo ou local"
        busca={p.q}
        aoBuscar={(v) => mudar({ q: v })}
        seletores={[
          {
            id: 'origem-do-evento',
            rotuloAcessivel: 'Origem do evento',
            prefixoVisivel: 'Origem',
            valor: origem,
            opcoes: [
              { valor: '', rotulo: 'Todas as origens' },
              ...Object.entries(ORIGENS).map(([valor, rotulo]) => ({ valor, rotulo })),
            ],
            aoMudar: (v) => mudar({ origem: v }),
          },
          {
            id: 'ordem',
            rotuloAcessivel: 'Ordenar',
            prefixoVisivel: 'Ordenar:',
            valor: ordem,
            opcoes: Object.entries(ORDENS).map(([valor, rotulo]) => ({ valor, rotulo })),
            aoMudar: (v) => mudar({ ordem: v }),
          },
        ]}
        chips={Object.entries(FILTROS).map(([valor, rotulo]) => ({ valor, rotulo }))}
        chipAtivo={filtro}
        aoEscolherChip={(v) => mudar({ filtro: v })}
        rotuloDosChips="Filtrar por status"
        limpar={limpar ? { rotulo: limpar, aoLimpar: limparTudo } : undefined}
      />
      {estado.fase === 'carregando' && (
        <p className="t-body-sm c-sec" role="status">
          Carregando eventos…
        </p>
      )}
      {estado.fase === 'pronto' && estado.total > 0 && (
        <p className="t-body-sm c-sec" aria-live="polite">
          {textoDaContagem(estado.itens.length, estado.total, filtro, q, origem)}
        </p>
      )}
      {estado.fase === 'pronto' && estado.total === 0 ? (
        <div className="semres">
          <p className="t-title">{semResultado.frase}</p>
          <button type="button" className="btn sec" onClick={limparTudo}>
            {semResultado.limpar}
          </button>
        </div>
      ) : (
        estado.fase !== 'erro' && (
          <div className="tabwrap">
            <table aria-busy={estado.fase === 'carregando' || undefined}>
              <caption className="sr">Eventos da Rede</caption>
              <thead>
                <tr>
                  <th scope="col">Evento, local e acesso</th>
                  <th scope="col" className={estilos.colData}>
                    Data
                  </th>
                  <th scope="col" className={estilos.colStatus}>
                    Status
                  </th>
                  <th scope="col" className={estilos.colOrigem}>
                    Origem
                  </th>
                  <th scope="col" className="w-upd col-upd">
                    Atualizado
                  </th>
                  <th scope="col" className="w-acts">
                    <span className="sr">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {estado.fase === 'carregando' ? (
                  <LinhasCarregando
                    linhas={6}
                    colunas={[estilos.colData ?? '', estilos.colStatus ?? '', estilos.colOrigem ?? '', 'w-upd col-upd', 'w-acts']}
                  />
                ) : (
                  estado.itens.map((e) => <LinhaDoEncontro key={e.slug} encontro={e} itens={itensDoMenu(e)} />)
                )}
              </tbody>
            </table>
          </div>
        )
      )}
      {estado.fase === 'pronto' && estado.itens.length < estado.total && (
        <button type="button" className={`btn sec ${estilos.carregarMais ?? ''}`} onClick={carregarMais} aria-busy={estado.carregandoMais || undefined}>
          {estado.carregandoMais && <span className="spin" aria-hidden="true" />}
          Carregar mais
        </button>
      )}
      {dialogos}
    </>
  );
}

function LinhaDoEncontro({ encontro: e, itens }: { encontro: Encontro; itens: ItemDoMenu[] }) {
  const removido = e.publication_status === 'removed';
  const fuso = e.time_zone;
  return (
    <tr className={removido ? estilos.removido : undefined}>
      <td>
        <div className="prod">
          <span className="tx">
            {removido ? (
              <span className="nome t-label" title={e.title}>
                {e.title}
              </span>
            ) : (
              <Link className="nome" to={`/rede/${e.slug}`} title={e.title}>
                {e.title}
              </Link>
            )}
            <span className="sub t-body-sm">
              {e.place.place_name} · {e.place.neighborhood}, {e.place.city}
            </span>
            <span className={estilos.linhaVis}>
              <span className={`t-caption c-sec ${estilos.vis ?? ''}`}>
                {e.visibility === 'private' && <Icone nome="hide" tamanho="s16" />}
                {e.visibility === 'private' ? 'Privado' : 'Público'}
              </span>
              <span className="t-caption c-sec">· {textoDoAcesso(e)}</span>
              {e.visibility === 'private' && e.pending_request_count > 0 && !removido && (
                <Link className={`${estilos.pendentes ?? ''} t-label`} to={`/rede/${e.slug}/pedidos`}>
                  {e.pending_request_count} {e.pending_request_count === 1 ? 'pedido pendente' : 'pedidos pendentes'}
                </Link>
              )}
            </span>
          </span>
        </div>
      </td>
      <td className={estilos.colData}>
        <span className="t-label">{dataCurta(e.starts_at, fuso)}</span>
        <br />
        <span className="t-body-sm c-sec">{faixaDeHorario(e.starts_at, e.ends_at, fuso)}</span>
      </td>
      <td className={estilos.colStatus}>
        <SeloDoEncontro encontro={e} />
      </td>
      <td className={estilos.colOrigem}>
        <SeloDaOrigem origem={e.origin} />
      </td>
      <td className="w-upd col-upd t-body-sm c-sec">{dataCurta(e.updated_at, fuso).slice(5)}</td>
      <td className="w-acts">
        {itens.length > 0 && (
          <div className="acts">
            {!removido && (
              <Link className="ibtn" to={`/rede/${e.slug}`} aria-label={`Editar ${e.title}`} title="Editar">
                <Icone nome="edit" />
              </Link>
            )}
            <MenuDeAcoes rotuloDoBotao={`Mais ações para ${e.title}`} titulo="Mais ações" itens={itens} />
          </div>
        )}
      </td>
    </tr>
  );
}
