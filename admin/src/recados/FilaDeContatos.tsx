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
import { Icone } from '../componentes/Icone.tsx';
import { useListaPaginada, useParametrosDaLista } from '../componentes/lista.ts';
import { SeloDeStatus } from '../componentes/pagina.tsx';
import {
  AcoesDaLinha,
  Apoio,
  CLASSE_DO_CORPO_DO_DIALOGO,
  Etiqueta,
  Principal,
} from '../filas/pecas.tsx';
import { useSessao } from '../sessao/ProvedorDeSessao.tsx';
import {
  contatoCasaComABusca,
  previa,
  ROTULO_DA_SITUACAO,
  ROTULO_DO_MOTIVO,
  SITUACOES,
  VAZIO_DO_CONTATO,
  type Contato,
  type SituacaoDoRecado,
} from './fila.ts';

const COLUNAS = ['Motivo', 'Quem', 'Mensagem', 'Quando', 'Situação', ''];

const PADROES = { estado: 'open', busca: '' };

function atendimentoDe(contato: Contato): string | undefined {
  if (contato.status !== 'attended') return undefined;
  const quem = contato.attended_by ?? 'Conta sem nome de exibição';
  return `${quem} · ${dataCurta(contato.attended_at)}`;
}

function DialogoDoContato({ contato, aoFechar }: { contato: Contato; aoFechar: () => void }) {
  const idDoCorpo = useId();
  return (
    <Dialogo
      titulo={ROTULO_DO_MOTIVO[contato.reason]}
      aoFechar={aoFechar}
      papel="dialog"
      descricaoId={idDoCorpo}
      largo
    >
      <div id={idDoCorpo} className={CLASSE_DO_CORPO_DO_DIALOGO}>
        <p className="t-body c-sec">Chegou em {dataCurta(contato.created_at)}</p>
        <p className="t-body">
          <strong>{contato.name}</strong>
          <br />
          <a href={`mailto:${contato.email}`}>{contato.email}</a>
        </p>
        <p className="t-body" style={{ whiteSpace: 'pre-wrap' }} data-cy="texto-do-contato">
          {contato.message}
        </p>
      </div>
    </Dialogo>
  );
}

function mensagemDaFalha(status: number | undefined): string {
  if (status === 404) return 'Esta mensagem não está mais na fila: alguém marcou antes.';
  if (status === 429) return 'Muitas marcações em pouco tempo. Tente de novo em alguns minutos.';
  return 'Não conseguimos falar com o servidor. Confira a internet e tente de novo.';
}

export default function FilaDeContatos() {
  const { api } = useSessao();
  const [parametros, mudar] = useParametrosDaLista(PADROES);
  const busca = parametros.busca.trim().toLowerCase();
  const aba = (SITUACOES as readonly string[]).includes(parametros.estado)
    ? (parametros.estado as SituacaoDoRecado)
    : 'open';
  const [aberta, setAberta] = useState<Contato>();
  const [marcando, setMarcando] = useState<string>();
  const [aviso, setAviso] = useState<string>();
  const [falha, setFalha] = useState<string>();

  const buscar = useCallback(
    async (pagina: number, sinal: AbortSignal) => {
      const { data } = await api.GET('/admin/site-contact-messages', {
        params: { query: { status: aba, page: pagina, limit: 50 } },
        signal: sinal,
      });
      return data === undefined ? undefined : { itens: data.items ?? [], total: data.total ?? 0 };
    },
    [api, aba],
  );

  const { estado, carregarMais, recarregar } = useListaPaginada<Contato>(aba, buscar);
  const itens = estado.itens.filter((c) => contatoCasaComABusca(c, busca));

  async function marcarAtendida(contato: Contato) {
    setMarcando(contato.ref);
    setFalha(undefined);
    const { data, response } = await api.POST(
      '/admin/site-contact-messages/{messageRef}/attendance',
      { params: { path: { messageRef: contato.ref } } },
    );
    setMarcando(undefined);
    if (data === undefined) {
      setFalha(mensagemDaFalha(response.status));
      return;
    }
    recarregar();
    setAviso(`Mensagem de ${contato.name} marcada como atendida.`);
    if (aberta?.ref === contato.ref) setAberta(data);
  }

  return (
    <>
      <AvisosDaFila aviso={aviso} aoFecharAviso={() => setAviso(undefined)} falha={falha} />
      <ErroDaFila estado={estado} aoTentarDeNovo={recarregar} />

      <BarraDeListagem
        rotuloDaBusca="Buscar mensagem"
        placeholder="Nome, texto ou motivo"
        busca={parametros.busca}
        aoBuscar={(valor) => mudar({ busca: valor })}
        chips={SITUACOES.map((s) => ({ valor: s, rotulo: ROTULO_DA_SITUACAO[s] }))}
        chipAtivo={aba}
        aoEscolherChip={(valor) => mudar({ estado: valor, busca: '' })}
        rotuloDosChips="Situação da mensagem"
        limpar={
          rotuloDeLimpar(parametros.busca !== '', false)
            ? {
                rotulo: rotuloDeLimpar(parametros.busca !== '', false) ?? 'Limpar',
                aoLimpar: () => mudar({ busca: '' }),
              }
            : undefined
        }
      />

      <TabelaDaFila colunas={COLUNAS} estado={estado} legenda="Mensagens de contato do site">
        {itens.map((contato) => (
          <tr key={contato.ref} data-cy="linha-do-contato">
            <th scope="row">
              <Etiqueta>{ROTULO_DO_MOTIVO[contato.reason]}</Etiqueta>
            </th>
            <td>
              <Principal>{contato.name}</Principal>
              <Apoio>{contato.email}</Apoio>
            </td>
            <td>{previa(contato.message)}</td>
            <td>{dataCurta(contato.created_at)}</td>
            <td>
              {contato.status === 'attended' ? (
                <>
                  <Selo tipo="ativa" />
                  <Apoio dataCy="atendimento">{atendimentoDe(contato)}</Apoio>
                </>
              ) : (
                <SeloDeStatus tom="manteiga">Na fila</SeloDeStatus>
              )}
            </td>
            <td className="w-acts">
              <AcoesDaLinha>
                <button
                  type="button"
                  className="btn ghost"
                  data-cy="abrir-contato"
                  onClick={() => setAberta(contato)}
                >
                  Abrir
                </button>
                {contato.status === 'open' && (
                  <button
                    type="button"
                    className="btn ghost"
                    data-cy="marcar-atendida"
                    aria-busy={marcando === contato.ref || undefined}
                    disabled={marcando !== undefined}
                    onClick={() => void marcarAtendida(contato)}
                  >
                    <Icone nome="tick" tamanho="s16" />
                    Marcar atendida
                  </button>
                )}
              </AcoesDaLinha>
            </td>
          </tr>
        ))}
      </TabelaDaFila>

      <RodapeDaFila
        estado={estado}
        visiveis={itens.length}
        corpoVazio={
          busca === ''
            ? VAZIO_DO_CONTATO[aba]
            : 'Nenhuma mensagem desta página casa com a busca.'
        }
        destino="/recados"
        aoCarregarMais={carregarMais}
      />

      {aberta && <DialogoDoContato contato={aberta} aoFechar={() => setAberta(undefined)} />}
    </>
  );
}
