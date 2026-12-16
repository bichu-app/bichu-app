import createClient from 'openapi-fetch';
import type { paths } from './generated/api.ts';
import { resultadoDeProblema, type Resultado } from '../dominio/resultado.ts';

export const TEMPO_LIMITE_MS = 2000;

/**
 * Limite proprio de `POST /auth/password-reset/confirm`, a unica chamada do
 * site que GRAVA devagar: a API calcula o hash da senha nova, derruba as
 * sessoes e so responde depois de entregar o e-mail de aviso ao provedor, que
 * ela espera por ate 10 s. Com os 2 s das leituras a pagina desistia de uma
 * gravacao que terminava logo depois, e dizia "sua senha nao foi alterada" de
 * uma senha ja trocada (medido em 15/12/2026 com a resposta atrasada em 2,6 s).
 *
 * 20 s: cobre o pior caso que a API se permite (os 10 s do e-mail, mais hash e
 * banco, com folga) e fica 10 s abaixo do corte da borda (`write 30s` no
 * Caddyfile, `x-edge-limits.write_timeout_seconds` no contrato). Passar disso
 * entregaria a resposta a borda, que corta a conexao, em vez de a esta pagina,
 * que explica o que fazer. `tests/unidade/chamar.test.ts` cobra a folga.
 */
export const TEMPO_LIMITE_AO_SALVAR_SENHA_MS = 20_000;

function baseDaApi(): string {
  const url = process.env.API_INTERNAL_URL ?? 'http://api:3000';
  return `${url.replace(/\/+$/, '')}/v1`;
}

function cabecalhosRepassados(requisicao: Request, enderecoDoCliente: string | undefined): Record<string, string> {
  const saida: Record<string, string> = {};
  const encaminhado = requisicao.headers.get('x-forwarded-for') ?? enderecoDoCliente;
  if (encaminhado) saida['X-Forwarded-For'] = encaminhado;
  const correlacao = requisicao.headers.get('x-correlation-id');
  if (correlacao) saida['x-correlation-id'] = correlacao;
  return saida;
}

/**
 * fetch com tempo limite garantido: aborta a requisicao E corre contra um
 * relogio proprio. So o sinal de abort nao bastou: com a suite inteira rodando,
 * de forma intermitente, a chamada lenta esperou os 3 s do mock e a pagina
 * mostrou sucesso onde devia mostrar 503. A corrida garante que, passado o
 * limite, a renderizacao segue com `falha`, com ou sem cooperacao do fetch.
 */
function comTempoLimite(limiteMs: number) {
  return async (pedido: Request): Promise<Response> => {
    const controle = new AbortController();
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const estouro = new Promise<never>((_, rejeitar) => {
      relogio = setTimeout(() => {
        const erro = new DOMException('tempo limite', 'TimeoutError');
        controle.abort(erro);
        rejeitar(erro);
      }, limiteMs);
    });
    try {
      return await Promise.race([fetch(new Request(pedido, { signal: controle.signal })), estouro]);
    } finally {
      clearTimeout(relogio);
    }
  };
}

/**
 * `tempoLimiteMs` vale para todas as chamadas deste cliente. O padrao sao os
 * 2 s do ADR-0028; so quem tem motivo escrito passa outro.
 */
export function clienteDaApi(requisicao: Request, enderecoDoCliente?: string, tempoLimiteMs: number = TEMPO_LIMITE_MS) {
  return createClient<paths>({
    baseUrl: baseDaApi(),
    headers: cabecalhosRepassados(requisicao, enderecoDoCliente),
    fetch: comTempoLimite(tempoLimiteMs),
  });
}

type RespostaDoCliente<T> = { data?: T; error?: unknown; response: Response };

/**
 * Executa a chamada e reduz a resposta a um `Resultado`. Qualquer excecao de
 * transporte vira `falha`; qualquer resposta que nao seja 2xx vira `problema`.
 */
export async function executar<T>(chamada: () => Promise<RespostaDoCliente<T>>): Promise<Resultado<T>> {
  try {
    const { data, error, response } = await chamada();
    if (response.ok) return { tipo: 'ok', status: response.status, dados: data as T };
    return resultadoDeProblema(response.status, error, response.headers.get('retry-after'));
  } catch (erro) {
    const nome = erro instanceof Error ? erro.name : '';
    return { tipo: 'falha', motivo: nome === 'TimeoutError' || nome === 'AbortError' ? 'tempo' : 'rede' };
  }
}
