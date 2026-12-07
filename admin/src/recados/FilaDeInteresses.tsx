import { useCallback, useId, useState } from 'react';

import { Selo } from '../componentes/basicos.tsx';
import { BarraDeListagem, rotuloDeLimpar } from '../componentes/BarraDeListagem.tsx';
import {
  AvisosDaFila,
  dataCurta,
  ErroDaFila,
  RodapeDaFila,
  TabelaDaFila,
} from '../componentes/casca-de-fila.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { useListaPaginada, useParametrosDaLista } from '../componentes/lista.ts';
import { useSessao } from '../sessao/ProvedorDeSessao.tsx';
import {
  contatoPublico,
  interesseCasaComABusca,
  rotuloDoTipo,
  ROTULO_DA_SITUACAO,
  SITUACOES,
  VAZIO_DO_INTERESSE,
  type Interesse,
  type SituacaoDoRecado,
} from './fila.ts';

const COLUNAS = ['Negócio', 'Tipo', 'Onde', 'Quando', 'Situação', ''];

const PADROES = { estado: 'open', busca: '' };

function atendimentoDe(interesse: Interesse): string | undefined {
  if (interesse.status !== 'attended') return undefined;
  const quem = interesse.attended_by ?? 'Conta sem nome de exibição';
  return `${quem} · ${dataCurta(interesse.attended_at)}`;
}

/** Cidade, estado e bairro numa linha, pulando o que vier vazio. */
function ondeFica(interesse: Interesse): string {
  const partes = [interesse.neighborhood, `${interesse.city}/${interesse.state}`].filter(
    (p): p is string => typeof p === 'string' && p.length > 0,
  );
  return partes.join(' · ');
}

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <p className="t-body">
      <span className="t-label c-sec">{rotulo}</span>
      <br />
      {children}
    </p>
  );
}

function DialogoDoInteresse({
  interesse,
  aoFechar,
}: {
  interesse: Interesse;
  aoFechar: () => void;
}) {
  const idDoCorpo = useId();
  return (
    <Dialogo
      titulo={interesse.display_name}
      aoFechar={aoFechar}
      papel="dialog"
      descricaoId={idDoCorpo}
      largo
    >
      <div id={idDoCorpo}>
        <p className="t-body c-sec">Chegou em {dataCurta(interesse.created_at)}</p>
        <Campo rotulo="Tipo">{rotuloDoTipo(interesse.kind)}</Campo>
        <Campo rotulo="Onde">
          {ondeFica(interesse)}
          {interesse.postal_code ? ` · CEP ${interesse.postal_code}` : ''}
        </Campo>
        <Campo rotulo="Contato público">{contatoPublico(interesse)}</Campo>
        <Campo rotulo="E-mail de resposta">
          <a href={`mailto:${interesse.contact_email}`}>{interesse.contact_email}</a>
        </Campo>
        {interesse.note ? (
          <Campo rotulo="Recado">
            <span style={{ whiteSpace: 'pre-wrap' }} data-cy="recado-do-interesse">
              {interesse.note}
            </span>
          </Campo>
        ) : null}
      </div>
    </Dialogo>
  );
}

function mensagemDaFalha(status: number | undefined): string {
  if (status === 404) return 'Este pedido não está mais na fila: alguém marcou antes.';
  if (status === 429) return 'Muitas marcações em pouco tempo. Tente de novo em alguns minutos.';
  return 'Não conseguimos falar com o servidor. Confira a internet e tente de novo.';
}

export default function FilaDeInteresses() {
  const { api } = useSessao();
  const [parametros, mudar] = useParametrosDaLista(PADROES);
  const busca = parametros.busca.trim().toLowerCase();
  const aba = (SITUACOES as readonly string[]).includes(parametros.estado)
    ? (parametros.estado as SituacaoDoRecado)
    : 'open';
  const [aberto, setAberto] = useState<Interesse>();
  const [marcando, setMarcando] = useState<string>();
  const [aviso, setAviso] = useState<string>();
  const [falha, setFalha] = useState<string>();

  const buscar = useCallback(
    async (pagina: number, sinal: AbortSignal) => {
      const { data } = await api.GET('/admin/site-establishment-interest', {
        params: { query: { status: aba, page: pagina, limit: 50 } },
        signal: sinal,
      });
      return data === undefined ? undefined : { itens: data.items ?? [], total: data.total ?? 0 };
    },
    [api, aba],
  );

  const { estado, carregarMais, recarregar } = useListaPaginada<Interesse>(aba, buscar);
  const itens = estado.itens.filter((i) => interesseCasaComABusca(i, busca));

  async function marcarAtendido(interesse: Interesse) {
    setMarcando(interesse.ref);
    setFalha(undefined);
    const { data, response } = await api.POST(
      '/admin/site-establishment-interest/{requestRef}/attendance',
      { params: { path: { requestRef: interesse.ref } } },
    );
    setMarcando(undefined);
    if (data === undefined) {
      setFalha(mensagemDaFalha(response.status));
      return;
    }
    recarregar();
    setAviso(`Pedido de “${interesse.display_name}” marcado como atendido.`);
    if (aberto?.ref === interesse.ref) setAberto(data);
  }

  return (
    <>
      <AvisosDaFila aviso={aviso} aoFecharAviso={() => setAviso(undefined)} falha={falha} />
      <ErroDaFila estado={estado} aoTentarDeNovo={recarregar} />

      <BarraDeListagem
        rotuloDaBusca="Buscar negócio"
        placeholder="Nome, cidade ou bairro"
        busca={parametros.busca}
        aoBuscar={(valor) => mudar({ busca: valor })}
        chips={SITUACOES.map((s) => ({ valor: s, rotulo: ROTULO_DA_SITUACAO[s] }))}
        chipAtivo={aba}
        aoEscolherChip={(valor) => mudar({ estado: valor, busca: '' })}
        rotuloDosChips="Situação do pedido"
        limpar={
          rotuloDeLimpar(parametros.busca !== '', false)
            ? {
                rotulo: rotuloDeLimpar(parametros.busca !== '', false) ?? 'Limpar',
                aoLimpar: () => mudar({ busca: '' }),
              }
            : undefined
        }
      />

      <TabelaDaFila colunas={COLUNAS} estado={estado}>
        {itens.map((interesse) => (
          <tr key={interesse.ref} data-cy="linha-do-interesse">
            <td>
              <span className="t-label-lg">{interesse.display_name}</span>
            </td>
            <td>
              <span className="t-body c-sec">{rotuloDoTipo(interesse.kind)}</span>
            </td>
            <td>
              <span className="t-body c-sec">{ondeFica(interesse)}</span>
            </td>
            <td>
              <span className="t-body c-sec">{dataCurta(interesse.created_at)}</span>
            </td>
            <td>
              {interesse.status === 'attended' ? (
                <>
                  <Selo tipo="ativa" />
                  <span className="t-body c-sec bloco" data-cy="atendimento">
                    {atendimentoDe(interesse)}
                  </span>
                </>
              ) : (
                <span className="t-body c-sec">Na fila</span>
              )}
            </td>
            <td>
              <button
                type="button"
                className="btn ghost"
                data-cy="abrir-interesse"
                onClick={() => setAberto(interesse)}
              >
                Abrir
              </button>
              {interesse.status === 'open' && (
                <button
                  type="button"
                  className="btn sec"
                  data-cy="marcar-atendido"
                  aria-busy={marcando === interesse.ref || undefined}
                  disabled={marcando !== undefined}
                  onClick={() => void marcarAtendido(interesse)}
                >
                  Marcar atendido
                </button>
              )}
            </td>
          </tr>
        ))}
      </TabelaDaFila>

      <RodapeDaFila
        estado={estado}
        visiveis={itens.length}
        corpoVazio={
          busca === ''
            ? VAZIO_DO_INTERESSE[aba]
            : 'Nenhum pedido desta página casa com a busca.'
        }
        destino="/recados"
        aoCarregarMais={carregarMais}
      />

      {aberto && <DialogoDoInteresse interesse={aberto} aoFechar={() => setAberto(undefined)} />}
    </>
  );
}
