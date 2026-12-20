import { useCallback, useId, useRef, useState } from 'react';

import { Banner, Selo } from '../componentes/basicos.tsx';
import { BarraDeListagem, rotuloDeLimpar } from '../componentes/BarraDeListagem.tsx';
import {
  AvisosDaFila,
  CabecalhoDaFila,
  dataCurta,
  ErroDaFila,
  RodapeDaFila,
  TabelaDaFila,
} from '../componentes/casca-de-fila.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { useListaPaginada, useParametrosDaLista } from '../componentes/lista.ts';
import {
  AcoesDaLinha,
  Andamento,
  Apoio,
  CLASSE_DO_CORPO_DO_DIALOGO,
  Larga,
  Principal,
} from '../filas/pecas.tsx';
import { errosDoProblema } from '../api/problema.ts';
import { useSessao } from '../sessao/ProvedorDeSessao.tsx';
import {
  ABAS,
  AJUDA_DO_RASTREIO,
  LIMITE_DO_RASTREIO,
  PASSO_DA_ACAO,
  ROTULO_DE_GRAVAR,
  ROTULO_DA_ABA,
  ROTULO_DA_ACAO,
  ROTULO_DO_PASSO,
  VAZIO_DA_ABA,
  corpoDaEntrega,
  enderecoEmLinhas,
  erroDoRastreio,
  mensagemDaFalhaDaGravacao,
  petDo,
  podeGravarPlaquinha,
  podeCorrigirRastreio,
  proximaAcao,
  type DecisaoDoPedido,
  type PassoDaEntrega,
  type Pedido,
} from './fila.ts';

const PADROES = { status: 'pending', passo: '', busca: '' };

const COLUNAS = ['Pet e entrega', 'Andamento', 'Rastreio', 'Pedido em', 'Ações'];

const PASSOS: readonly PassoDaEntrega[] = ['requested', 'in_transit', 'arrived'];

type Resultado = { ok: true; pedido: Pedido } | { ok: false; mensagem: string };

function mensagemDaFalha(status: number | undefined): string {
  if (status === 400) return 'Este pedido não aceita esta mudança agora. Recarregue a fila.';
  if (status === 404) return 'Este pedido não existe mais.';
  if (status === 429) return 'Muitas escritas em pouco tempo. Tente de novo em alguns minutos.';
  return 'Não conseguimos falar com o servidor. Confira a internet e tente de novo.';
}

function DialogoDaEntrega({
  pedido,
  acao,
  aoConfirmar,
  aoFechar,
}: {
  pedido: Pedido;
  acao: 'despachar' | 'confirmar' | 'rastreio';
  aoConfirmar: (corpo: ReturnType<typeof corpoDaEntrega>) => Promise<Resultado>;
  aoFechar: () => void;
}) {
  const [rastreio, setRastreio] = useState(pedido.tracking_code ?? '');
  const [erro, setErro] = useState<string>();
  const [falha, setFalha] = useState<string>();
  const [carregando, setCarregando] = useState(false);
  const idDoCorpo = useId();
  const idDoRastreio = useId();
  const campo = useRef<HTMLInputElement>(null);

  const passo =
    acao === 'rastreio'
      ? (pedido.delivery_state as 'in_transit' | 'arrived')
      : PASSO_DA_ACAO[acao];

  const titulo =
    acao === 'rastreio'
      ? `Código de rastreio de ${pedido.pet.display_name}`
      : `${ROTULO_DA_ACAO[acao]} — ${pedido.pet.display_name}?`;

  async function confirmar() {
    if (carregando) return;
    setFalha(undefined);
    const problema = erroDoRastreio(rastreio);
    if (problema !== undefined) {
      setErro(problema);
      campo.current?.focus();
      return;
    }
    setErro(undefined);
    setCarregando(true);
    try {
      const r = await aoConfirmar(corpoDaEntrega(pedido, passo, rastreio));
      if (r.ok) aoFechar();
      else setFalha(r.mensagem);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <Dialogo titulo={titulo} aoFechar={carregando ? undefined : aoFechar} descricaoId={idDoCorpo} largo>
      <div id={idDoCorpo} className={CLASSE_DO_CORPO_DO_DIALOGO}>
        {acao === 'despachar' && (
          <p className="t-body c-sec">
            Registra que a plaquinha saiu. A pessoa passa a ver <strong>Em transporte</strong> no
            aplicativo, com o código de rastreio se houver um.
          </p>
        )}
        {acao === 'confirmar' && (
          <p className="t-body c-sec">
            Registra que a plaquinha chegou. <strong>Não tem volta por aqui</strong>: depois de
            marcada, a chegada não é desfeita nesta tela.
          </p>
        )}
        {acao === 'rastreio' && (
          <p className="t-body c-sec">
            Corrige o código sem mudar o passo da entrega. Apagar o campo remove o código.
          </p>
        )}
        <p className="t-body c-sec">
          Envio para: {enderecoEmLinhas(pedido).join(' · ')}
        </p>
      </div>
      {falha && <Banner tipo="erro">{falha}</Banner>}
      <form
        className="form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void confirmar();
        }}
      >
        <div className={erro ? 'field err' : 'field'}>
          <label htmlFor={idDoRastreio}>Código de rastreio</label>
          <input
            ref={campo}
            id={idDoRastreio}
            className="input"
            data-cy="rastreio-da-entrega"
            value={rastreio}
            maxLength={LIMITE_DO_RASTREIO}
            onChange={(e) => setRastreio(e.target.value)}
            onBlur={() => setErro(erroDoRastreio(rastreio))}
            readOnly={carregando}
            aria-invalid={erro ? true : undefined}
            aria-describedby={`${idDoRastreio}-ajuda`}
            data-foco-inicial
          />
          <span className={erro ? 'help err' : 'help'} id={`${idDoRastreio}-ajuda`}>
            {erro ?? AJUDA_DO_RASTREIO}
          </span>
        </div>
        <div className="acoes">
          <button type="button" className="btn sec" onClick={aoFechar}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn pri"
            data-cy="confirmar-entrega"
            aria-busy={carregando || undefined}
          >
            {carregando && <span className="spin" aria-hidden="true" />}
            {acao === 'rastreio' ? 'Salvar código' : ROTULO_DA_ACAO[acao]}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

type Revelacao = { ok: true; url: string; sufixo: string } | { ok: false; mensagem: string };

/**
 * **O ENDERECO PARA GRAVAR O CHIP** (decisao do cliente, 19/12/2026).
 *
 * Dois passos de proposito: abrir o dialogo nao revela nada, e so o botao de
 * dentro chama a rota, que grava na trilha quem viu. O endereco vive so no estado
 * deste dialogo: fechar o descarta, e ele nunca entra na lista nem na URL.
 */
function DialogoDoEnderecoParaGravar({
  pedido,
  aoRevelar,
  aoFechar,
}: {
  pedido: Pedido;
  aoRevelar: () => Promise<Revelacao>;
  aoFechar: () => void;
}) {
  const [revelado, setRevelado] = useState<{ url: string; sufixo: string }>();
  const [falha, setFalha] = useState<string>();
  const [copiado, setCopiado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const idDoCorpo = useId();
  const idDoEndereco = useId();

  async function revelar() {
    if (carregando) return;
    setFalha(undefined);
    setCarregando(true);
    try {
      const r = await aoRevelar();
      if (r.ok) setRevelado({ url: r.url, sufixo: r.sufixo });
      else setFalha(r.mensagem);
    } finally {
      setCarregando(false);
    }
  }

  async function copiar() {
    if (revelado === undefined) return;
    try {
      await navigator.clipboard.writeText(revelado.url);
      setCopiado(true);
    } catch {
      setFalha('Não conseguimos copiar. Selecione o endereço e copie à mão.');
    }
  }

  return (
    <Dialogo
      titulo={`Gravar a plaquinha de ${pedido.pet.display_name}`}
      aoFechar={carregando ? undefined : aoFechar}
      descricaoId={idDoCorpo}
      largo
    >
      <div id={idDoCorpo} className={CLASSE_DO_CORPO_DO_DIALOGO}>
        <p className="t-body c-sec">
          A plaquinha é NFC: grave no chip o endereço abaixo. Ele é a{' '}
          <strong>credencial da plaquinha</strong>: quem o tem abre a página do pet. Por isso
          mostrar fica registrado em seu nome, e o endereço não fica salvo nesta tela.
        </p>
      </div>
      {falha && <Banner tipo="erro">{falha}</Banner>}
      {copiado && <Banner tipo="ok">Endereço copiado.</Banner>}
      {revelado === undefined ? (
        <div className="acoes">
          <button type="button" className="btn sec" onClick={aoFechar}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn pri"
            data-cy="revelar-endereco"
            aria-busy={carregando || undefined}
            onClick={() => void revelar()}
            data-foco-inicial
          >
            {carregando && <span className="spin" aria-hidden="true" />}
            Mostrar endereço
          </button>
        </div>
      ) : (
        <div className="form">
          <div className="field">
            <label htmlFor={idDoEndereco}>Endereço para gravar no chip</label>
            <input
              id={idDoEndereco}
              className="input"
              data-cy="endereco-para-gravar"
              value={revelado.url}
              readOnly
              onFocus={(e) => e.currentTarget.select()}
              aria-describedby={`${idDoEndereco}-ajuda`}
            />
            <span className="help" id={`${idDoEndereco}-ajuda`}>
              Final do código: {revelado.sufixo}. É o que o tutor vê no aplicativo.
            </span>
          </div>
          <div className="acoes">
            <button type="button" className="btn sec" onClick={aoFechar}>
              Fechar
            </button>
            <button
              type="button"
              className="btn pri"
              data-cy="copiar-endereco"
              onClick={() => void copiar()}
              data-foco-inicial
            >
              Copiar endereço
            </button>
          </div>
        </div>
      )}
    </Dialogo>
  );
}

export default function FilaDePlaquinhas() {
  const { api } = useSessao();
  const [parametros, mudar] = useParametrosDaLista(PADROES);
  const aba = (ABAS.includes(parametros.status as DecisaoDoPedido)
    ? parametros.status
    : 'pending') as DecisaoDoPedido;
  const passoFiltrado = parametros.passo;
  const busca = parametros.busca.trim().toLowerCase();

  const [emEntrega, setEmEntrega] = useState<{
    pedido: Pedido;
    acao: 'despachar' | 'confirmar' | 'rastreio';
  }>();
  const [emGravacao, setEmGravacao] = useState<Pedido>();
  const [aviso, setAviso] = useState<string>();
  const [falhaDaLinha, setFalhaDaLinha] = useState<string>();

  const buscar = useCallback(
    async (pagina: number, sinal: AbortSignal) => {
      const { data } = await api.GET('/admin/tag-requests', {
        params: {
          query: {
            status: aba,
            ...(passoFiltrado === '' ? {} : { delivery_state: passoFiltrado as 'requested' }),
            page: pagina,
            limit: 50,
          },
        },
        signal: sinal,
      });
      return data === undefined ? undefined : { itens: data.items ?? [], total: data.total ?? 0 };
    },
    [api, aba, passoFiltrado],
  );

  const { estado, carregarMais, recarregar, substituir } = useListaPaginada<Pedido>(
    `${aba}|${passoFiltrado}`,
    buscar,
  );

  const itens = busca === ''
    ? estado.itens
    : estado.itens.filter(
        (p) =>
          p.pet.display_name.toLowerCase().includes(busca) ||
          p.delivery_address.recipient_name.toLowerCase().includes(busca) ||
          (p.tracking_code ?? '').toLowerCase().includes(busca),
      );

  async function atender(pedido: Pedido): Promise<void> {
    setFalhaDaLinha(undefined);
    const { data, response } = await api.POST('/admin/tag-requests/{requestRef}/fulfillment', {
      params: { path: { requestRef: pedido.ref } },
    });
    if (data === undefined) {
      setFalhaDaLinha(mensagemDaFalha(response.status));
      return;
    }
    substituir((p) => p.ref === pedido.ref, data);
    recarregar();
    setAviso(`Pedido de ${pedido.pet.display_name} atendido. Agora registre a entrega.`);
  }

  async function recusar(pedido: Pedido): Promise<void> {
    setFalhaDaLinha(undefined);
    const { data, response } = await api.POST('/admin/tag-requests/{requestRef}/decline', {
      params: { path: { requestRef: pedido.ref } },
    });
    if (data === undefined) {
      setFalhaDaLinha(mensagemDaFalha(response.status));
      return;
    }
    recarregar();
    setAviso(`Pedido de ${pedido.pet.display_name} recusado.`);
  }

  async function salvarEntrega(
    pedido: Pedido,
    corpo: ReturnType<typeof corpoDaEntrega>,
  ): Promise<Resultado> {
    const { data, response } = await api.POST('/admin/tag-requests/{requestRef}/delivery', {
      params: { path: { requestRef: pedido.ref } },
      body: corpo,
    });
    if (data === undefined) return { ok: false, mensagem: mensagemDaFalha(response.status) };
    substituir((p) => p.ref === pedido.ref, data);
    setAviso(
      `Entrega de ${pedido.pet.display_name}: ${ROTULO_DO_PASSO[data.delivery_state ?? 'requested']}.`,
    );
    return { ok: true, pedido: data };
  }

  async function revelarEndereco(pedido: Pedido): Promise<Revelacao> {
    const { data, error, response } = await api.POST(
      '/admin/tag-requests/{requestRef}/tag-url-disclosure',
      { params: { path: { requestRef: pedido.ref } } },
    );
    if (data === undefined) {
      return {
        ok: false,
        mensagem: mensagemDaFalhaDaGravacao(response.status, errosDoProblema(error)[0]?.code),
      };
    }
    return { ok: true, url: data.url, sufixo: data.code_suffix };
  }

  return (
    <>
      <CabecalhoDaFila titulo="Plaquinhas da coleira">
        <p className="t-body c-sec">
          Os pedidos do objeto físico. Atender não emite código nenhum: o código da plaquinha já
          existe, e quem o emitiu foi o tutor. No pedido atendido, mostre o endereço e grave-o no
          chip antes de marcar em transporte.
        </p>
      </CabecalhoDaFila>

      <AvisosDaFila
        aviso={aviso}
        aoFecharAviso={() => setAviso(undefined)}
        falha={falhaDaLinha}
      />

      {
}
      <BarraDeListagem
        rotuloDaBusca="Buscar pedido"
        placeholder="Pet, quem recebe ou rastreio"
        busca={parametros.busca}
        aoBuscar={(valor) => mudar({ busca: valor })}
        chips={ABAS.map((a) => ({ valor: a, rotulo: ROTULO_DA_ABA[a] }))}
        chipAtivo={aba}
        aoEscolherChip={(valor) => mudar({ status: valor, passo: '' })}
        rotuloDosChips="Situação do pedido"
        seletores={[
          {
            id: 'passo-da-entrega',
            rotuloAcessivel: 'Passo da entrega',
            prefixoVisivel: 'Entrega',
            valor: passoFiltrado,
            opcoes: [
              { valor: '', rotulo: 'Todos os passos' },
              { valor: 'requested', rotulo: ROTULO_DO_PASSO.requested },
              { valor: 'in_transit', rotulo: ROTULO_DO_PASSO.in_transit },
              { valor: 'arrived', rotulo: ROTULO_DO_PASSO.arrived },
            ],
            aoMudar: (valor) => mudar({ passo: valor }),
          },
        ]}
        limpar={
          rotuloDeLimpar(parametros.busca !== '', passoFiltrado !== '')
            ? {
                rotulo: rotuloDeLimpar(parametros.busca !== '', passoFiltrado !== '') ?? 'Limpar',
                aoLimpar: () => mudar({ busca: '', passo: '' }),
              }
            : undefined
        }
      />

      <ErroDaFila estado={estado} aoTentarDeNovo={recarregar} />

      <TabelaDaFila colunas={COLUNAS} estado={estado} legenda="Pedidos de plaquinha">
        {itens.map((pedido) => {
          const acao = proximaAcao(pedido);
          const endereco = enderecoEmLinhas(pedido);
          return (
            <tr key={pedido.ref} data-cy="linha-do-pedido">
              <th scope="row">
                <Larga>
                  <Principal>{petDo(pedido)}</Principal>
                  <Apoio>{endereco.slice(0, 2).join(' · ')}</Apoio>
                  <Apoio>{endereco.slice(2).join(' · ')}</Apoio>
                  {pedido.notes && <Apoio>“{pedido.notes}”</Apoio>}
                </Larga>
              </th>
              <td>
                {pedido.status === 'declined' ? (
                  <Selo tipo="retirado" />
                ) : (
                  <>
                    <Andamento
                      rotulo="Andamento da entrega"
                      passos={PASSOS.map((p) => ({ chave: p, rotulo: ROTULO_DO_PASSO[p] }))}
                      atual={pedido.delivery_state ?? 'requested'}
                    />
                    {(pedido.shipped_at || pedido.delivered_at) && (
                      <Apoio>
                        {[
                          pedido.shipped_at ? `saiu ${dataCurta(pedido.shipped_at)}` : undefined,
                          pedido.delivered_at ? `chegou ${dataCurta(pedido.delivered_at)}` : undefined,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Apoio>
                    )}
                  </>
                )}
              </td>
              <td>
                <span>{pedido.tracking_code ?? '—'}</span>
                {podeCorrigirRastreio(pedido) && (
                  <Apoio>
                    <button
                      type="button"
                      className="btn ghost sm"
                      data-cy="corrigir-rastreio"
                      onClick={() => setEmEntrega({ pedido, acao: 'rastreio' })}
                    >
                      {pedido.tracking_code ? 'Corrigir' : 'Informar'}
                    </button>
                  </Apoio>
                )}
              </td>
              <td>{dataCurta(pedido.requested_at)}</td>
              <td className="w-acts">
                <AcoesDaLinha quebra>
                  {acao === 'atender' && (
                    <>
                      <button
                        type="button"
                        className="btn danger"
                        data-cy="recusar-pedido"
                        onClick={() => void recusar(pedido)}
                      >
                        Recusar
                      </button>
                      <button
                        type="button"
                        className="btn pri"
                        data-cy="atender-pedido"
                        onClick={() => void atender(pedido)}
                      >
                        {ROTULO_DA_ACAO.atender}
                      </button>
                    </>
                  )}
                  {podeGravarPlaquinha(pedido) && (
                    <button
                      type="button"
                      className="btn sec"
                      data-cy="mostrar-endereco-para-gravar"
                      onClick={() => setEmGravacao(pedido)}
                    >
                      {ROTULO_DE_GRAVAR}
                    </button>
                  )}
                  {(acao === 'despachar' || acao === 'confirmar') && (
                    <button
                      type="button"
                      className={acao === 'despachar' ? 'btn pri' : 'btn ghost'}
                      data-cy={`entrega-${acao}`}
                      onClick={() => setEmEntrega({ pedido, acao })}
                    >
                      {ROTULO_DA_ACAO[acao]}
                    </button>
                  )}
                  {acao === undefined && <span className="t-body c-sec">—</span>}
                </AcoesDaLinha>
              </td>
            </tr>
          );
        })}
      </TabelaDaFila>

      <RodapeDaFila
        estado={estado}
        visiveis={itens.length}
        corpoVazio={
          busca === '' ? VAZIO_DA_ABA[aba] : 'Nenhum pedido desta página casa com a busca.'
        }
        destino="/plaquinhas"
        aoCarregarMais={carregarMais}
      />

      {emGravacao && (
        <DialogoDoEnderecoParaGravar
          pedido={emGravacao}
          aoRevelar={() => revelarEndereco(emGravacao)}
          aoFechar={() => setEmGravacao(undefined)}
        />
      )}

      {emEntrega && (
        <DialogoDaEntrega
          pedido={emEntrega.pedido}
          acao={emEntrega.acao}
          aoConfirmar={(corpo) => salvarEntrega(emEntrega.pedido, corpo)}
          aoFechar={() => setEmEntrega(undefined)}
        />
      )}
    </>
  );
}
