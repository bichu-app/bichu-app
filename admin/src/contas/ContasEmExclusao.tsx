import { useCallback, useEffect, useState } from 'react';

import { Banner, EstadoVazio, LinhasCarregando } from '../componentes/basicos.tsx';
import { dataCurta, ErroDaFila } from '../componentes/casca-de-fila.tsx';
import { Icone } from '../componentes/Icone.tsx';
import { useListaPaginada, useParametrosDaLista } from '../componentes/lista.ts';
import { CabecalhoDaPagina, CarregarMais, SeloDeStatus, Tabela, type TomDoSelo } from '../componentes/pagina.tsx';
import { useSessao } from '../sessao/ProvedorDeSessao.tsx';
import estilos from './contas.module.css';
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
  const contagens = [
    { rotulo: 'Pediram há menos de 30 dias', n: estado.counts.waiting },
    { rotulo: 'Prazo vencido, ainda não expurgadas', n: estado.counts.due },
    { rotulo: 'Expurgadas', n: estado.counts.purged },
  ];
  return (
    <section className="bloco" aria-labelledby="titulo-do-expurgo" data-cy="bloco-do-expurgo">
      <div className={estilos.cabDoBloco}>
        <h2 className={estilos.tituloDoBloco} id="titulo-do-expurgo">
          Expurgo
        </h2>
        {estado.enabled ? (
          <SeloDeStatus tom="verde">Ligado</SeloDeStatus>
        ) : (
          <SeloDeStatus tom="manteiga">Em simulação</SeloDeStatus>
        )}
      </div>
      {estado.enabled ? (
        <Banner tipo="alerta" dataCy="expurgo-ligado">
          30 dias depois do pedido, o expurgo apaga de verdade os dados da conta, a cada 15 minutos. Não dá para
          desfazer.
        </Banner>
      ) : (
        <Banner tipo="alerta" dataCy="expurgo-em-simulacao">
          O expurgo só conta o que apagaria: nenhuma conta é apagada enquanto ele não for ligado no servidor.
        </Banner>
      )}

      <ul className={estilos.contagens} aria-label="Contas em exclusão por situação" data-cy="contagens">
        {contagens.map((c) => (
          <li key={c.rotulo} className={estilos.contagem}>
            <span>{c.rotulo}</span>{' '}
            <span className={c.n > 0 ? `${estilos.numero ?? ''} ${estilos.temConta ?? ''}` : estilos.numero}>{c.n}</span>
          </li>
        ))}
      </ul>

      {rodada === null ? (
        <p className={estilos.rodada} data-cy="sem-rodada">
          O expurgo ainda não rodou desde que esta tela existe. A primeira rodada aparece aqui em até 15 minutos.
        </p>
      ) : (
        <>
          <p className={estilos.rodada} data-cy="ultima-rodada">
            <strong>Última rodada</strong> em {dataEHora(rodada.started_at)},{' '}
            {rodada.mode === 'dry_run' ? 'em simulação' : 'para valer'}: {resumoDaRodada(rodada)}
          </p>
          {passos.length === 0 ? (
            <p className={estilos.rodada}>
              {rodada.mode === 'dry_run' ? 'Nenhum dado seria apagado nesta rodada.' : 'Nenhum dado foi apagado nesta rodada.'}
            </p>
          ) : (
            <div data-cy="passos-da-rodada">
              <Tabela
                legenda={
                  rodada.mode === 'dry_run' ? 'O que a última rodada apagaria, por tipo' : 'O que a última rodada apagou, por tipo'
                }
                colunas={[{ rotulo: 'Tipo de dado' }, { rotulo: 'O que acontece' }, { rotulo: 'Registros', classe: 'w-status' }]}
              >
                {passos.map((p) => (
                  <tr key={p.codigo} title={p.codigo}>
                    <th scope="row">{p.tipo}</th>
                    <td className="c-sec">{p.acao}</td>
                    <td>{p.linhas}</td>
                  </tr>
                ))}
              </Tabela>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/**
 * O TOM do selo da situacao, nas mesmas condicoes de `situacaoDaConta`: cinza
 * dentro do prazo, manteiga com o prazo vencido (atencao) e goiaba na
 * expurgada. So cor; o texto do selo continua sendo o de `situacaoDaConta`.
 */
function tomDaSituacao(c: ContaEmExclusao, agora: number): TomDoSelo {
  if (c.purged_at !== null) return 'goiaba';
  return Date.parse(c.purge_due_at) > agora ? 'cinza' : 'manteiga';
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
  const vazia = estado.fase === 'pronto' && estado.itens.length === 0;

  return (
    <>
      <CabecalhoDaPagina
        titulo="Contas em exclusão"
        descricao={
          <>
            As contas que pediram para sair do Bichu, da mais recente para a mais antiga. A conta some do app no pedido;{' '}
            <strong>30 dias depois</strong>, o expurgo apaga os dados dela.{' '}
            <span data-cy="so-leitura">
              Esta tela é só para acompanhar: daqui não dá para reativar uma conta nem adiantar o expurgo. Da conta, só
              aparece o apelido.
            </span>
          </>
        }
      />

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

      {vazia ? (
        <EstadoVazio titulo="Nada por aqui" corpo={VAZIO_DO_FILTRO[filtro]} acao="Ver a fila" destino="/contas-em-exclusao" />
      ) : (
        <Tabela
          legenda="Contas em exclusão"
          ocupada={estado.fase === 'carregando'}
          colunas={COLUNAS.map((rotulo, i) => (i === 0 ? { rotulo } : { rotulo, classe: estilos.colData ?? '' }))}
        >
          {estado.fase === 'carregando' && <LinhasCarregando linhas={5} colunas={COLUNAS.slice(1)} />}
          {estado.itens.map((c, i) => (
            // Sem identificador de proposito (D53): a posicao e a chave. A lista so
            // cresce no fim ("Carregar mais") e troca inteira no filtro.
            <tr key={`${String(i)}#${c.requested_at}`} data-cy="linha-da-conta">
              <th scope="row">{nomeDaConta(c)}</th>
              <td>{dataCurta(c.requested_at)}</td>
              <td>{dataCurta(c.purge_due_at)}</td>
              <td>
                <span className={estilos.seloLongo}>
                  <SeloDeStatus tom={tomDaSituacao(c, agora)}>{situacaoDaConta(c, agora, ligado)}</SeloDeStatus>
                </span>
                {c.purged_at !== null && <span className={estilos.quando}>em {dataCurta(c.purged_at)}</span>}
              </td>
            </tr>
          ))}
        </Tabela>
      )}

      {estado.fase === 'pronto' && estado.itens.length < estado.total && (
        <CarregarMais aoCarregar={carregarMais} carregando={estado.carregandoMais} />
      )}
    </>
  );
}
