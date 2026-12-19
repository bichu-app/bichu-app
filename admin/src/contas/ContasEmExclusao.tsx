import { useCallback, useEffect, useState } from 'react';

import { Banner } from '../componentes/basicos.tsx';
import {
  CabecalhoDaFila,
  dataCurta,
  ErroDaFila,
  RodapeDaFila,
  TabelaDaFila,
} from '../componentes/casca-de-fila.tsx';
import { Icone } from '../componentes/Icone.tsx';
import { useListaPaginada, useParametrosDaLista } from '../componentes/lista.ts';
import { useSessao } from '../sessao/ProvedorDeSessao.tsx';
import {
  COLUNAS,
  dataEHora,
  ehFiltro,
  FILTROS,
  nomeDaConta,
  PADROES,
  passosLegiveis,
  resumoDaRodada,
  ROTULO_DO_FILTRO,
  situacaoDaConta,
  VAZIO_DO_FILTRO,
  type ContaEmExclusao,
  type EstadoDoExpurgo,
  type Filtro,
} from './fila.ts';

type CargaDoEstado = { fase: 'carregando' } | { fase: 'erro' } | { fase: 'pronto'; estado: EstadoDoExpurgo };

/**
 * O ESTADO DO EXPURGO: ligado ou simulando, quantas contas em cada situacao e o
 * que a ultima rodada fez (ou faria). Decisao do cliente de 19/12/2026: ate
 * aqui isso so existia no log do worker.
 */
function BlocoDoExpurgo({ carga, aoTentarDeNovo }: { carga: CargaDoEstado; aoTentarDeNovo: () => void }) {
  if (carga.fase === 'carregando') {
    return (
      <p className="t-body-sm c-sec" role="status">
        Carregando o estado do expurgo…
      </p>
    );
  }
  if (carga.fase === 'erro') {
    return (
      <Banner
        tipo="erro"
        acao={
          <button type="button" className="btn ghost sm" onClick={aoTentarDeNovo}>
            Tentar de novo
          </button>
        }
      >
        Não conseguimos carregar o estado do expurgo.
      </Banner>
    );
  }
  const { estado } = carga;
  const rodada = estado.last_run;
  const passos = rodada === null ? [] : passosLegiveis(rodada);
  return (
    <section className="bloco" aria-labelledby="titulo-do-expurgo" data-cy="bloco-do-expurgo">
      <h2 className="t-title" id="titulo-do-expurgo">
        Expurgo
      </h2>
      {estado.enabled ? (
        <Banner tipo="alerta" titulo="Ligado" dataCy="expurgo-ligado">
          30 dias depois do pedido, o expurgo apaga de verdade os dados da conta, a cada 15 minutos. Não dá para
          desfazer.
        </Banner>
      ) : (
        <Banner tipo="info" titulo="Em simulação" dataCy="expurgo-em-simulacao">
          O expurgo só conta o que apagaria: nenhuma conta é apagada enquanto ele não for ligado no servidor.
        </Banner>
      )}

      <table className="tabela" data-cy="contagens">
        <caption className="sr">Contas em exclusão por situação</caption>
        <thead>
          <tr>
            <th scope="col">Situação</th>
            <th scope="col">Contas</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Pediram há menos de 30 dias</td>
            <td>{estado.counts.waiting}</td>
          </tr>
          <tr>
            <td>Prazo vencido, ainda não expurgadas</td>
            <td>{estado.counts.due}</td>
          </tr>
          <tr>
            <td>Expurgadas</td>
            <td>{estado.counts.purged}</td>
          </tr>
        </tbody>
      </table>

      {rodada === null ? (
        <p className="t-body c-sec" data-cy="sem-rodada">
          O expurgo ainda não rodou desde que esta tela existe. A primeira rodada aparece aqui em até 15 minutos.
        </p>
      ) : (
        <>
          <p className="t-body" data-cy="ultima-rodada">
            <strong>Última rodada</strong> em {dataEHora(rodada.started_at)},{' '}
            {rodada.mode === 'dry_run' ? 'em simulação' : 'para valer'}: {resumoDaRodada(rodada)}
          </p>
          {passos.length === 0 ? (
            <p className="t-body c-sec">
              {rodada.mode === 'dry_run' ? 'Nenhum dado seria apagado nesta rodada.' : 'Nenhum dado foi apagado nesta rodada.'}
            </p>
          ) : (
            <table className="tabela" data-cy="passos-da-rodada">
              <caption className="sr">
                {rodada.mode === 'dry_run' ? 'O que a última rodada apagaria, por tipo' : 'O que a última rodada apagou, por tipo'}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Tipo de dado</th>
                  <th scope="col">O que acontece</th>
                  <th scope="col">Registros</th>
                </tr>
              </thead>
              <tbody>
                {passos.map((p) => (
                  <tr key={p.codigo} title={p.codigo}>
                    <td>{p.tipo}</td>
                    <td className="c-sec">{p.acao}</td>
                    <td>{p.linhas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}

/**
 * CONTAS EM EXCLUSAO (decisao do cliente de 19/12/2026). SO LEITURA: daqui nao
 * se reativa conta nem se adianta o expurgo.
 *
 * A lista e leitura de pessoa, e segue o desenho da fila de pedidos de encontro
 * (D53 a D57): so o apelido e as datas, sem busca por pessoa, e cada carga fica
 * na trilha do servidor.
 */
export default function ContasEmExclusao() {
  const { api } = useSessao();
  const [parametros, mudar] = useParametrosDaLista(PADROES);
  const filtro: Filtro = ehFiltro(parametros.situacao) ? parametros.situacao : 'todas';
  const [carga, setCarga] = useState<CargaDoEstado>({ fase: 'carregando' });
  const [versaoDoEstado, setVersaoDoEstado] = useState(0);
  const [agora] = useState(() => Date.now());

  useEffect(() => {
    const controle = new AbortController();
    api
      .GET('/admin/account-purge', { signal: controle.signal })
      .then(({ data }) => {
        if (controle.signal.aborted) return;
        setCarga(data === undefined ? { fase: 'erro' } : { fase: 'pronto', estado: data });
      })
      .catch(() => {
        if (!controle.signal.aborted) setCarga({ fase: 'erro' });
      });
    return () => controle.abort();
  }, [api, versaoDoEstado]);

  const buscar = useCallback(
    async (pagina: number, sinal: AbortSignal) => {
      const { data } = await api.GET('/admin/account-deletions', {
        params: { query: { ...(filtro === 'todas' ? {} : { state: filtro }), page: pagina, limit: 50 } },
        signal: sinal,
      });
      return data === undefined ? undefined : { itens: data.items, total: data.total };
    },
    [api, filtro],
  );
  const { estado, carregarMais, recarregar } = useListaPaginada<ContaEmExclusao>(filtro, buscar);
  const ligado = carga.fase === 'pronto' && carga.estado.enabled;

  return (
    <>
      <CabecalhoDaFila titulo="Contas em exclusão">
        <p className="t-body c-sec">
          As contas que pediram para sair do Bichu, da mais recente para a mais antiga. A conta some do app no
          pedido; <strong>30 dias depois</strong>, o expurgo apaga os dados dela.
        </p>
        <p className="t-body c-sec" data-cy="so-leitura">
          Esta tela é só para acompanhar: daqui não dá para reativar uma conta nem adiantar o expurgo. Da conta, só
          aparece o apelido.
        </p>
      </CabecalhoDaFila>

      <BlocoDoExpurgo
        carga={carga}
        aoTentarDeNovo={() => {
          setCarga({ fase: 'carregando' });
          setVersaoDoEstado((v) => v + 1);
        }}
      />

      <div className="chips">
        <div className="chips-grupo" role="radiogroup" aria-label="Situação da conta">
          {FILTROS.map((f) => (
            <button
              key={f}
              type="button"
              className="chip"
              role="radio"
              aria-checked={filtro === f}
              data-cy={`filtro-${f}`}
              onClick={() => mudar({ situacao: f })}
            >
              {filtro === f && <Icone nome="tick" tamanho="s16" />}
              {ROTULO_DO_FILTRO[f]}
            </button>
          ))}
        </div>
      </div>

      <ErroDaFila estado={estado} aoTentarDeNovo={recarregar} />

      <TabelaDaFila colunas={COLUNAS} estado={estado}>
        {estado.itens.map((c, i) => (
          // Sem identificador de proposito (D53): a posicao e a chave. A lista so
          // cresce no fim ("Carregar mais") e troca inteira no filtro.
          <tr key={`${String(i)}#${c.requested_at}`} data-cy="linha-da-conta">
            <td>
              <span className="t-label-lg">{nomeDaConta(c)}</span>
            </td>
            <td>
              <span className="t-body c-sec">{dataCurta(c.requested_at)}</span>
            </td>
            <td>
              <span className="t-body c-sec">{dataCurta(c.purge_due_at)}</span>
            </td>
            <td>
              <span className="t-body">{situacaoDaConta(c, agora, ligado)}</span>
              {c.purged_at !== null && <span className="t-body-sm c-sec"> em {dataCurta(c.purged_at)}</span>}
            </td>
          </tr>
        ))}
      </TabelaDaFila>

      <RodapeDaFila
        estado={estado}
        visiveis={estado.itens.length}
        corpoVazio={VAZIO_DO_FILTRO[filtro]}
        destino="/contas-em-exclusao"
        aoCarregarMais={carregarMais}
      />
    </>
  );
}
