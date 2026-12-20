import { useCallback, useEffect, useId, useRef, useState } from 'react';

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
import { Icone } from '../componentes/Icone.tsx';
import { useListaPaginada, useParametrosDaLista } from '../componentes/lista.ts';
import { iniciais } from '../componentes/pagina.tsx';
import { AcoesDaLinha, Apoio, CLASSE_DO_CORPO_DO_DIALOGO, Principal } from '../filas/pecas.tsx';
import { useSessao } from '../sessao/ProvedorDeSessao.tsx';
import {
  ABAS,
  AJUDA_DO_MOTIVO,
  DESFECHOS,
  LIMITE_DO_MOTIVO,
  ROTULO_DA_ABA,
  ROTULO_DA_ORIGEM,
  ROTULO_DO_DESFECHO,
  ROTULO_DO_STATUS_DO_ACHADO,
  ROTULO_DO_STATUS_DO_CASO,
  ROTULO_DO_TIPO,
  SELO_DO_STATUS_DO_ACHADO,
  SELO_DO_STATUS_DO_CASO,
  TIPOS,
  VAZIO,
  achadoNoAr,
  apelido,
  casoNoAr,
  erroDoMotivo,
  mensagemDaFalha,
  petDoAchado,
  petDoCaso,
  termoParaOServidor,
  type Achado,
  type Caso,
  type Desfecho,
  type Estado,
  type Tipo,
} from './fila.ts';

const PADROES = { tipo: 'perdidos', estado: 'open', busca: '' };

const COLUNAS = {
  perdidos: ['Pet', 'Tutor', 'Onde foi visto', 'Aberto em', 'Situação', 'Ações'],
  achados: ['Aviso', 'Quem registrou', 'Onde foi achado', 'Registrado em', 'Situação', 'Ações'],
} as const satisfies Record<Tipo, readonly string[]>;

type Resultado = { ok: true } | { ok: false; mensagem: string };

/** O que esta aberto num dialogo: a leitura ou o encerramento, de um caso ou de um aviso. */
type EmFoco =
  | { tipo: 'perdidos'; acao: 'ver' | 'encerrar'; item: Caso }
  | { tipo: 'achados'; acao: 'ver' | 'encerrar'; item: Achado };

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <p className="t-body">
      <span className="c-sec">{rotulo}: </span>
      {valor}
    </p>
  );
}

function DetalheDoCaso({ caso }: { caso: Caso }) {
  return (
    <div data-cy="detalhe-do-caso">
      <Linha rotulo="Pet" valor={petDoCaso(caso)} />
      <Linha rotulo="Tutor" valor={apelido(caso.owner_handle, 'sem apelido')} />
      <Linha rotulo="Situação" valor={ROTULO_DO_STATUS_DO_CASO[caso.status]} />
      <Linha rotulo="Onde foi visto" valor={caso.area_label ?? 'sem bairro nem cidade'} />
      <Linha rotulo="Ponto no mapa" valor={caso.has_location ? 'sim, não mostrado aqui' : 'não'} />
      <Linha rotulo="Visto em" valor={dataCurta(caso.last_seen_at)} />
      <Linha rotulo="Aberto em" valor={dataCurta(caso.opened_at)} />
      <Linha rotulo="Na lista pública" valor={caso.share_to_public_list ? 'sim' : 'não'} />
      {caso.description && <Linha rotulo="Descrição" valor={`“${caso.description}”`} />}
      {caso.closed_at && <Linha rotulo="Encerrado em" valor={dataCurta(caso.closed_at)} />}
      {caso.resolution?.note && <Linha rotulo="Nota do encerramento" valor={caso.resolution.note} />}
      {caso.reopen_deadline && (
        <Linha rotulo="O tutor pode reabrir até" valor={dataCurta(caso.reopen_deadline)} />
      )}
    </div>
  );
}

function DetalheDoAchado({ achado }: { achado: Achado }) {
  return (
    <div data-cy="detalhe-do-achado">
      <Linha rotulo="Aviso" valor={`${ROTULO_DA_ORIGEM[achado.origin]} · ${petDoAchado(achado)}`} />
      <Linha rotulo="Quem registrou" valor={apelido(achado.reporter_handle, 'achador sem conta')} />
      {achado.origin === 'tag_scan' && (
        <Linha rotulo="Tutor do pet" valor={apelido(achado.owner_handle, 'sem apelido')} />
      )}
      <Linha rotulo="Situação" valor={ROTULO_DO_STATUS_DO_ACHADO[achado.status]} />
      <Linha rotulo="Onde foi achado" valor={achado.area_label ?? 'sem bairro nem cidade'} />
      <Linha rotulo="Ponto no mapa" valor={achado.has_location ? 'sim, não mostrado aqui' : 'não'} />
      <Linha rotulo="Foto" valor={achado.has_photo ? 'sim, não mostrada aqui' : 'não'} />
      <Linha rotulo="Achado em" valor={dataCurta(achado.found_at)} />
      <Linha rotulo="Registrado em" valor={dataCurta(achado.created_at)} />
    </div>
  );
}

/** A leitura de UM item, pela rota de detalhe: o que a linha mostra e o resto. */
function DialogoDeDetalhe({ emFoco, aoFechar }: { emFoco: EmFoco; aoFechar: () => void }) {
  const { api } = useSessao();
  const [lido, setLido] = useState<EmFoco>();
  const [falha, setFalha] = useState<string>();

  useEffect(() => {
    const controle = new AbortController();
    const ler = async () => {
      if (emFoco.tipo === 'perdidos') {
        const { data, response } = await api.GET('/admin/lost-cases/{caseId}', {
          params: { path: { caseId: emFoco.item.id } },
          signal: controle.signal,
        });
        if (controle.signal.aborted) return;
        if (data === undefined) setFalha(mensagemDaFalha(response.status));
        else setLido({ tipo: 'perdidos', acao: 'ver', item: data });
      } else {
        const { data, response } = await api.GET('/admin/found-reports/{foundReportId}', {
          params: { path: { foundReportId: emFoco.item.id } },
          signal: controle.signal,
        });
        if (controle.signal.aborted) return;
        if (data === undefined) setFalha(mensagemDaFalha(response.status));
        else setLido({ tipo: 'achados', acao: 'ver', item: data });
      }
    };
    ler().catch(() => {
      if (!controle.signal.aborted) setFalha(mensagemDaFalha(undefined));
    });
    return () => controle.abort();
  }, [api, emFoco]);

  return (
    <Dialogo
      titulo={emFoco.tipo === 'perdidos' ? 'Caso de pet perdido' : 'Aviso de achado'}
      aoFechar={aoFechar}
      papel="dialog"
      largo
    >
      {falha && <Banner tipo="erro">{falha}</Banner>}
      {!falha && lido === undefined && <span className="spin" aria-label="Carregando" />}
      {lido?.tipo === 'perdidos' && <DetalheDoCaso caso={lido.item} />}
      {lido?.tipo === 'achados' && <DetalheDoAchado achado={lido.item} />}
      <div className="acoes">
        <button type="button" className="btn sec" data-foco-inicial onClick={aoFechar}>
          Fechar
        </button>
      </div>
    </Dialogo>
  );
}

function DialogoDeEncerramento({
  emFoco,
  aoConfirmar,
  aoFechar,
}: {
  emFoco: EmFoco;
  aoConfirmar: (motivo: string, desfecho: Desfecho) => Promise<Resultado>;
  aoFechar: () => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [desfecho, setDesfecho] = useState<Desfecho>('false_alarm');
  const [erro, setErro] = useState<string>();
  const [falha, setFalha] = useState<string>();
  const [carregando, setCarregando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const idDoCorpo = useId();
  const idDoMotivo = useId();
  const idDoDesfecho = useId();
  const ehCaso = emFoco.tipo === 'perdidos';

  async function confirmar() {
    if (carregando) return;
    setFalha(undefined);
    const problema = erroDoMotivo(motivo);
    if (problema !== undefined) {
      setErro(problema);
      campo.current?.focus();
      return;
    }
    setErro(undefined);
    setCarregando(true);
    try {
      const resultado = await aoConfirmar(motivo.trim(), desfecho);
      if (resultado.ok) aoFechar();
      else setFalha(resultado.mensagem);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <Dialogo
      titulo={ehCaso ? 'Encerrar o caso?' : 'Encerrar o aviso?'}
      aoFechar={carregando ? undefined : aoFechar}
      descricaoId={idDoCorpo}
      largo
    >
      <div id={idDoCorpo} className={CLASSE_DO_CORPO_DO_DIALOGO}>
        <p className="t-body">
          <strong>
            {emFoco.tipo === 'perdidos' ? petDoCaso(emFoco.item) : petDoAchado(emFoco.item)}
          </strong>
          {emFoco.tipo === 'perdidos'
            ? ` · ${apelido(emFoco.item.owner_handle, 'tutor sem apelido')}`
            : ` · ${ROTULO_DA_ORIGEM[emFoco.item.origin]}`}
        </p>
        {ehCaso ? (
          <>
            <p className="t-body c-sec">
              O caso sai do ar: da lista pública e do alerta. Nada é apagado, nem o caso nem o
              pet. O tutor lê “Encerrado pela equipe do bichu.” e pode reabrir em até 7 dias,
              como no encerramento que ele mesmo faz.
            </p>
            <p className="t-body c-sec">Ninguém é avisado.</p>
          </>
        ) : (
          <>
            <p className="t-body c-sec">
              O aviso deixa de aceitar complemento e foto. Nada é apagado: ele continua gravado,
              com o seu motivo na trilha.
            </p>
            <p className="t-body c-sec">Ninguém é avisado.</p>
          </>
        )}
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
        {ehCaso && (
          <div className="field">
            <label htmlFor={idDoDesfecho}>Desfecho *</label>
            <div className="ordem sel campo-sel">
              <select
                id={idDoDesfecho}
                data-cy="desfecho-do-encerramento"
                value={desfecho}
                disabled={carregando}
                onChange={(e) => setDesfecho(e.target.value as Desfecho)}
              >
                {DESFECHOS.map((d) => (
                  <option key={d} value={d}>
                    {ROTULO_DO_DESFECHO[d]}
                  </option>
                ))}
              </select>
              <Icone nome="expand" tamanho="s20" />
            </div>
          </div>
        )}
        <div className={erro ? 'field err' : 'field'}>
          <label htmlFor={idDoMotivo}>Motivo do encerramento *</label>
          <textarea
            ref={campo}
            id={idDoMotivo}
            className="input"
            rows={3}
            maxLength={LIMITE_DO_MOTIVO}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            readOnly={carregando}
            aria-invalid={erro ? true : undefined}
            aria-describedby={`${idDoMotivo}-ajuda`}
            data-cy="motivo-do-encerramento"
            data-foco-inicial
          />
          {erro ? (
            <span className="help err" id={`${idDoMotivo}-ajuda`} aria-live="polite">
              <Icone nome="error" tamanho="s20" />
              {erro}
            </span>
          ) : (
            <span className="help" id={`${idDoMotivo}-ajuda`}>
              {AJUDA_DO_MOTIVO}
            </span>
          )}
        </div>
        <div className="acoes">
          <button type="button" className="btn sec" onClick={aoFechar}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn danger"
            data-cy="confirmar-encerramento"
            aria-busy={carregando || undefined}
          >
            {carregando && <span className="spin" aria-hidden="true" />}
            {ehCaso ? 'Encerrar caso' : 'Encerrar aviso'}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

function AcoesDoItem({
  noAr,
  aoVer,
  aoEncerrar,
}: {
  noAr: boolean;
  aoVer: () => void;
  aoEncerrar: () => void;
}) {
  return (
    <AcoesDaLinha>
      <button type="button" className="btn ghost" data-cy="ver-item" onClick={aoVer}>
        Ver
      </button>
      {noAr && (
        <button type="button" className="btn danger" data-cy="encerrar-item" onClick={aoEncerrar}>
          Encerrar
        </button>
      )}
    </AcoesDaLinha>
  );
}

export default function PerdidosEAchados() {
  const { api } = useSessao();
  const [parametros, mudar] = useParametrosDaLista(PADROES);
  const tipo = (TIPOS.includes(parametros.tipo as Tipo) ? parametros.tipo : 'perdidos') as Tipo;
  const aba = (ABAS.includes(parametros.estado as Estado) ? parametros.estado : 'open') as Estado;
  const termo = termoParaOServidor(parametros.busca);

  const [emFoco, setEmFoco] = useState<EmFoco>();
  const [aviso, setAviso] = useState<string>();

  const buscar = useCallback(
    async (pagina: number, sinal: AbortSignal) => {
      const query = { state: aba, ...(termo === undefined ? {} : { q: termo }), page: pagina, limit: 50 };
      if (tipo === 'perdidos') {
        const { data } = await api.GET('/admin/lost-cases', { params: { query }, signal: sinal });
        return data === undefined ? undefined : { itens: data.items.map((item) => ({ tipo, item }) as const), total: data.total };
      }
      const { data } = await api.GET('/admin/found-reports', { params: { query }, signal: sinal });
      return data === undefined ? undefined : { itens: data.items.map((item) => ({ tipo, item }) as const), total: data.total };
    },
    [api, tipo, aba, termo],
  );

  const { estado, carregarMais, recarregar } = useListaPaginada<
    { tipo: 'perdidos'; item: Caso } | { tipo: 'achados'; item: Achado }
  >(`${tipo}|${aba}|${termo ?? ''}`, buscar);

  async function encerrar(alvo: EmFoco, motivo: string, desfecho: Desfecho): Promise<Resultado> {
    if (alvo.tipo === 'perdidos') {
      const { data, response } = await api.POST('/admin/lost-cases/{caseId}/closure', {
        params: { path: { caseId: alvo.item.id } },
        body: { outcome: desfecho, reason: motivo },
      });
      if (data === undefined) return { ok: false, mensagem: mensagemDaFalha(response.status) };
      recarregar();
      setAviso(`Caso de ${data.pet.name} encerrado: ${ROTULO_DO_STATUS_DO_CASO[data.status]}.`);
      return { ok: true };
    }
    const { data, response } = await api.POST('/admin/found-reports/{foundReportId}/closure', {
      params: { path: { foundReportId: alvo.item.id } },
      body: { reason: motivo },
    });
    if (data === undefined) return { ok: false, mensagem: mensagemDaFalha(response.status) };
    recarregar();
    setAviso(`Aviso de achado encerrado (${petDoAchado(data)}).`);
    return { ok: true };
  }

  return (
    <>
      <CabecalhoDaFila titulo="Perdidos e achados">
        <p className="t-body c-sec">
          Os casos de pet perdido e os avisos de achado que estão no ar. Encerrar tira do ar e não
          apaga nada; pede motivo, e ninguém é avisado.
        </p>
      </CabecalhoDaFila>

      <AvisosDaFila aviso={aviso} aoFecharAviso={() => setAviso(undefined)} falha={undefined} />

      <BarraDeListagem
        rotuloDaBusca="Buscar"
        placeholder="Nome do pet, cidade ou @apelido"
        busca={parametros.busca}
        aoBuscar={(valor) => mudar({ busca: valor })}
        chips={ABAS.map((a) => ({ valor: a, rotulo: ROTULO_DA_ABA[a] }))}
        chipAtivo={aba}
        aoEscolherChip={(valor) => mudar({ estado: valor })}
        rotuloDosChips="Situação"
        seletores={[
          {
            id: 'tipo-de-item',
            rotuloAcessivel: 'Tipo',
            prefixoVisivel: 'Tipo',
            valor: tipo,
            opcoes: TIPOS.map((t) => ({ valor: t, rotulo: ROTULO_DO_TIPO[t] })),
            aoMudar: (valor) => mudar({ tipo: valor }),
          },
        ]}
        limpar={
          rotuloDeLimpar(parametros.busca !== '', false)
            ? {
                rotulo: rotuloDeLimpar(parametros.busca !== '', false) ?? 'Limpar',
                aoLimpar: () => mudar({ busca: '' }),
              }
            : undefined
        }
      />

      <ErroDaFila estado={estado} aoTentarDeNovo={recarregar} />

      <TabelaDaFila
        colunas={[...COLUNAS[tipo]]}
        estado={estado}
        legenda={tipo === 'perdidos' ? 'Casos de pet perdido' : 'Avisos de achado'}
      >
        {estado.itens.map((linha) =>
          linha.tipo === 'perdidos' ? (
            <tr key={linha.item.id} data-cy="linha-do-caso">
              <th scope="row">
                <div className="prod">
                  <span className="thumb iniciais" aria-hidden="true">
                    {iniciais(linha.item.pet.name)}
                  </span>
                  <span className="tx">
                    <Principal>{linha.item.pet.name}</Principal>
                    <Apoio>{petDoCaso(linha.item)}</Apoio>
                  </span>
                </div>
              </th>
              <td>{apelido(linha.item.owner_handle, 'sem apelido')}</td>
              <td>{linha.item.area_label ?? 'sem área'}</td>
              <td>{dataCurta(linha.item.opened_at)}</td>
              <td>
                <Selo tipo={SELO_DO_STATUS_DO_CASO[linha.item.status]} />
                <Apoio>{ROTULO_DO_STATUS_DO_CASO[linha.item.status]}</Apoio>
              </td>
              <td className="w-acts">
                <AcoesDoItem
                  noAr={casoNoAr(linha.item)}
                  aoVer={() => setEmFoco({ tipo: 'perdidos', acao: 'ver', item: linha.item })}
                  aoEncerrar={() => setEmFoco({ tipo: 'perdidos', acao: 'encerrar', item: linha.item })}
                />
              </td>
            </tr>
          ) : (
            <tr key={linha.item.id} data-cy="linha-do-achado">
              <th scope="row">
                <div className="prod">
                  <span className="thumb iniciais" aria-hidden="true">
                    {linha.item.pet ? iniciais(linha.item.pet.name) : <Icone nome="lupa" tamanho="s20" />}
                  </span>
                  <span className="tx">
                    <Principal>{ROTULO_DA_ORIGEM[linha.item.origin]}</Principal>
                    <Apoio>{petDoAchado(linha.item)}</Apoio>
                  </span>
                </div>
              </th>
              <td>{apelido(linha.item.reporter_handle, 'achador sem conta')}</td>
              <td>{linha.item.area_label ?? 'sem área'}</td>
              <td>{dataCurta(linha.item.created_at)}</td>
              <td>
                <Selo tipo={SELO_DO_STATUS_DO_ACHADO[linha.item.status]} />
                <Apoio>{ROTULO_DO_STATUS_DO_ACHADO[linha.item.status]}</Apoio>
              </td>
              <td className="w-acts">
                <AcoesDoItem
                  noAr={achadoNoAr(linha.item)}
                  aoVer={() => setEmFoco({ tipo: 'achados', acao: 'ver', item: linha.item })}
                  aoEncerrar={() => setEmFoco({ tipo: 'achados', acao: 'encerrar', item: linha.item })}
                />
              </td>
            </tr>
          ),
        )}
      </TabelaDaFila>

      <RodapeDaFila
        estado={estado}
        visiveis={estado.itens.length}
        corpoVazio={termo === undefined ? VAZIO[tipo][aba] : 'Nada casa com a busca.'}
        destino="/perdidos"
        aoCarregarMais={carregarMais}
      />

      {emFoco?.acao === 'ver' && <DialogoDeDetalhe emFoco={emFoco} aoFechar={() => setEmFoco(undefined)} />}
      {emFoco?.acao === 'encerrar' && (
        <DialogoDeEncerramento
          emFoco={emFoco}
          aoConfirmar={(motivo, desfecho) => encerrar(emFoco, motivo, desfecho)}
          aoFechar={() => setEmFoco(undefined)}
        />
      )}
    </>
  );
}
