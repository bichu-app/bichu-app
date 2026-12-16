import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { pipeline } from 'node:stream/promises';

import { criarObjectStorage } from '../modules/media/adapters/external/s3-object-storage.js';
import { CATEGORIAS_PUBLICAS, comoObjectKey } from '../modules/media/domain/chave-de-objeto.js';
import type { ObjectStorage } from '../modules/media/ports/object-storage.js';
import { criarSecretProvider } from '../shared/adapters/external/env-var-secret-provider.js';
import { loadAppConfig } from '../shared/config/app-config.js';
import { optionalEnv } from '../shared/config/env.js';
import { resolverSegredos } from '../shared/config/segredos.js';
import type { ObjectKey } from '../shared/types/brands.js';

const PORTA = Number(optionalEnv('LEITOR_DE_MIDIA_PORTA') ?? '8080');
const FORMA_DE_DERIVADA = new RegExp(
  `^(?:(?:${CATEGORIAS_PUBLICAS.join('|')})/)?(?:thumb|card|banner)/[A-Za-z0-9_-]+\\.(?:webp|jpg|jpeg)$`,
);
const TIPO_POR_EXTENSAO: Readonly<Record<string, string>> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

/** A chave pedida, ou `null` se ela nao for derivada publica. */
export function chaveDeDerivadaPublica(caminho: string): ObjectKey | null {
  const chave = caminho.replace(/^\//, '');
  if (!FORMA_DE_DERIVADA.test(chave)) return null;
  try {
    return comoObjectKey(chave);
  } catch {
    return null;
  }
}

/** O que o leitor usa do armazenamento, e nada além. */
export type ArmazenamentoDoLeitor = Pick<ObjectStorage, 'head' | 'abrirLeitura'>;

/**
 * O TRATADOR DE REQUISIÇÃO do leitor da mídia pública.
 *
 * **UMA ida ao armazenamento por requisição, e o corpo em fluxo.** Até
 * 12/12/2026 o `GET` fazia duas (`head` e depois `get`), e o `get` carregava o
 * objeto inteiro na memória antes de responder, num contêiner com
 * `mem_limit: 96m`: cada leitura em curso segurava o seu objeto inteiro, e
 * cada uma pagava duas viagens.
 *
 * Agora o `GET` abre a leitura (`abrirLeitura`) e encaminha os bytes conforme
 * chegam. O `content-length` sai do cabeçalho da resposta do armazenamento, e
 * por isso continua indo ANTES do corpo. O `HEAD` continua sendo um `head`: já
 * era uma ida só, e não tem corpo para encaminhar.
 *
 * ## Quem encerra o quê
 *
 * O fluxo tem duas pontas, e cada uma pode sumir no meio:
 *
 *  - **o armazenamento falha no meio do corpo**: os cabeçalhos já foram, então
 *    não há status para corrigir. A resposta é DESTRUÍDA, o cliente vê a
 *    conexão cair com menos bytes que o `content-length` prometeu, e o erro é
 *    registrado. Como antes: `resposta.destroy()`.
 *  - **o cliente desconecta no meio**: a leitura do armazenamento é CANCELADA
 *    (o sinal aborta o `fetch` e o fluxo é destruído), para a conexão com o
 *    armazenamento não ficar aberta enchendo um destino que não existe mais.
 *    Isto NÃO é erro e não é registrado: é o aplicativo rolando a lista.
 *
 * As duas pontas se confundem depois do fato (as duas terminam com os dois
 * fluxos destruídos), então quem decide é a ORDEM: o primeiro dos dois eventos
 * que acontecer diz o motivo, e o segundo é consequência dele.
 */
export function criarTratadorDoLeitor(
  armazenamento: ArmazenamentoDoLeitor,
): (pedido: IncomingMessage, resposta: ServerResponse) => void {
  return (pedido, resposta) => {
    const caminho = new URL(pedido.url ?? '/', 'http://leitor').pathname;
    const responder = (status: number, texto: string): void => {
      resposta.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      resposta.end(pedido.method === 'HEAD' ? undefined : texto);
    };
    if (caminho === '/healthz') return responder(200, 'ok');
    if (pedido.method !== 'GET' && pedido.method !== 'HEAD') return responder(405, 'metodo nao permitido');
    const chave = chaveDeDerivadaPublica(caminho);
    if (chave === null) return responder(404, 'nao encontrado');

    let fim: 'cliente_desconectou' | 'armazenamento_falhou' | undefined;
    const desistencia = new AbortController();
    resposta.once('close', () => {
      if (resposta.writableFinished || fim !== undefined) return;
      fim = 'cliente_desconectou';
      desistencia.abort();
    });

    void (async () => {
      try {
        const extensao = chave.slice(chave.lastIndexOf('.') + 1);
        const comum = {
          'content-type': TIPO_POR_EXTENSAO[extensao] ?? 'application/octet-stream',
          'cache-control': 'public, max-age=31536000, immutable',
          'x-content-type-options': 'nosniff',
          'cross-origin-resource-policy': 'cross-origin',
        };
        if (pedido.method === 'HEAD') {
          const cabecalho = await armazenamento.head('publico', chave);
          if (cabecalho === null) return responder(404, 'nao encontrado');
          resposta.writeHead(200, { ...comum, 'content-length': String(cabecalho.contentLength) });
          resposta.end();
          return;
        }

        const leitura = await armazenamento.abrirLeitura('publico', chave, desistencia.signal);
        if (leitura === null) return responder(404, 'nao encontrado');
        if (fim === 'cliente_desconectou') {
          leitura.corpo.destroy();
          return;
        }
        leitura.corpo.once('error', () => {
          fim ??= 'armazenamento_falhou';
        });
        resposta.writeHead(200, {
          ...comum,
          ...(leitura.contentLength === undefined
            ? {}
            : { 'content-length': String(leitura.contentLength) }),
        });
        // `pipeline` e não `pipe`: ele destrói as DUAS pontas quando uma cai, e
        // é isso que cancela a leitura do armazenamento se o cliente sumir.
        await pipeline(leitura.corpo, resposta);
      } catch (erro) {
        if (fim === 'cliente_desconectou') return;
        console.error(JSON.stringify({ msg: 'leitura de midia falhou', chave, erro: String(erro) }));
        if (!resposta.headersSent) responder(502, 'indisponivel');
        else resposta.destroy();
      }
    })();
  };
}

async function principal(): Promise<void> {
  await resolverSegredos(criarSecretProvider(optionalEnv('ENVIRONMENT') ?? 'dev'));
  const config = loadAppConfig();
  const armazenamento = criarObjectStorage(config.objectStorage);

  const servidor = createServer(criarTratadorDoLeitor(armazenamento));

  servidor.listen(PORTA, () => {
    console.log(JSON.stringify({ msg: 'leitor de midia no ar', porta: PORTA }));
  });
}

if (process.argv[1]?.endsWith('leitor-de-midia.js')) {
  principal().catch((erro: unknown) => {
    console.error(erro);
    process.exit(1);
  });
}
