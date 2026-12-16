import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { criarObjectStorage } from './s3-object-storage.js';
import { comoObjectKey } from '../../domain/chave-de-objeto.js';
import { PrazoDoArmazenamentoEsgotadoError } from '../../ports/object-storage.js';

const PRAZO_CURTO_MS = 150;
const PRAZO_DE_TRANSFERENCIA_MS = 300;
const GUARDA_MS = 3_000;

const CHAVE = comoObjectKey('pets/p/original/abc');

type Comportamento = (pedido: IncomingMessage, resposta: ServerResponse) => void;

let servidor: Server;
let comportamento: Comportamento = () => undefined;

function armazenamentoEm(porta: number): ReturnType<typeof criarObjectStorage> {
  return criarObjectStorage({
    endpoint: `http://127.0.0.1:${String(porta)}`,
    region: 'regiao-de-teste',
    accessKeyId: 'chave-de-teste',
    secretAccessKey: 'segredo-de-teste',
    forcePathStyle: true,
    bucketPrivate: 'privado-de-teste',
    bucketPublic: 'publico-de-teste',
    prazoCurtoMs: PRAZO_CURTO_MS,
    prazoDeTransferenciaMs: PRAZO_DE_TRANSFERENCIA_MS,
  });
}

let armazenamento: ReturnType<typeof criarObjectStorage>;

before(async () => {
  servidor = createServer((pedido, resposta) => {
    pedido.resume();
    comportamento(pedido, resposta);
  });
  await new Promise<void>((pronto) => servidor.listen(0, '127.0.0.1', pronto));
  armazenamento = armazenamentoEm((servidor.address() as AddressInfo).port);
});

after(async () => {
  servidor.closeAllConnections();
  await new Promise<void>((fechado) => servidor.close(() => fechado()));
});

const mudo: Comportamento = () => undefined;

const corpoQueTrava: Comportamento = (_pedido, resposta) => {
  resposta.writeHead(200, { 'content-length': '1024', 'content-type': 'image/jpeg' });
  resposta.write(Buffer.alloc(512));
};

const responde = (status: number, corpo?: Buffer): Comportamento => (_pedido, resposta) => {
  resposta.writeHead(status, corpo ? { 'content-length': String(corpo.length) } : {});
  resposta.end(corpo);
};

async function rejeicaoDentroDaGuarda(chamada: () => Promise<unknown>): Promise<{ erro: unknown; ms: number }> {
  const inicio = performance.now();
  let guarda: NodeJS.Timeout | undefined;
  const pendurou = new Promise<never>((_, rejeitar) => {
    guarda = setTimeout(
      () => rejeitar(new Error(`SEM PRAZO: a chamada ficou pendurada por mais de ${String(GUARDA_MS)} ms`)),
      GUARDA_MS,
    );
  });
  try {
    await Promise.race([chamada(), pendurou]);
  } catch (erro) {
    if (erro instanceof Error && erro.message.startsWith('SEM PRAZO')) throw erro;
    return { erro, ms: performance.now() - inicio };
  } finally {
    clearTimeout(guarda);
  }
  throw new Error('a chamada resolveu contra um servidor que não respondeu');
}

function assertPrazoEsgotado(erro: unknown, operacao: string, prazoMs: number): void {
  assert.ok(erro instanceof PrazoDoArmazenamentoEsgotadoError, `esperava erro de prazo, veio ${String(erro)}`);
  assert.equal(erro.operacao, operacao);
  assert.equal(erro.prazoMs, prazoMs);
  for (const proibido of ['127.0.0.1', 'privado-de-teste', 'pets/p/original', 'chave-de-teste', 'segredo']) {
    assert.ok(!erro.message.includes(proibido), `a mensagem vazou "${proibido}": ${erro.message}`);
  }
}

void describe('servidor que aceita a conexão e nunca responde', () => {
  void it('HEAD é abortado pelo prazo CURTO, e vira erro tipado', async () => {
    comportamento = mudo;
    const { erro, ms } = await rejeicaoDentroDaGuarda(() => armazenamento.head('privado', CHAVE));
    assertPrazoEsgotado(erro, 'HEAD', PRAZO_CURTO_MS);
    assert.ok(ms < PRAZO_DE_TRANSFERENCIA_MS, `HEAD levou ${String(ms)} ms: usou o prazo longo`);
  });

  void it('DELETE é abortado pelo prazo curto', async () => {
    comportamento = mudo;
    const { erro } = await rejeicaoDentroDaGuarda(() => armazenamento.delete('privado', CHAVE));
    assertPrazoEsgotado(erro, 'DELETE', PRAZO_CURTO_MS);
  });

  void it('GET é abortado pelo prazo de TRANSFERÊNCIA', async () => {
    comportamento = mudo;
    const { erro, ms } = await rejeicaoDentroDaGuarda(() => armazenamento.get('privado', CHAVE));
    assertPrazoEsgotado(erro, 'GET', PRAZO_DE_TRANSFERENCIA_MS);
    assert.ok(ms >= PRAZO_DE_TRANSFERENCIA_MS - 20, `GET abortou em ${String(ms)} ms: usou o prazo curto`);
  });

  void it('PUT é abortado pelo prazo de transferência', async () => {
    comportamento = mudo;
    const { erro } = await rejeicaoDentroDaGuarda(() =>
      armazenamento.put('publico', comoObjectKey('card/xyz.webp'), Buffer.alloc(4096), 'image/webp'),
    );
    assertPrazoEsgotado(erro, 'PUT', PRAZO_DE_TRANSFERENCIA_MS);
  });

  void it('GET cujo corpo trava no meio também é abortado: o prazo cobre a leitura dos bytes', async () => {
    comportamento = corpoQueTrava;
    const { erro } = await rejeicaoDentroDaGuarda(() => armazenamento.get('privado', CHAVE));
    assertPrazoEsgotado(erro, 'GET', PRAZO_DE_TRANSFERENCIA_MS);
  });
});

void describe('abrirLeitura: o prazo e o cancelamento alcançam o corpo em fluxo', () => {
  async function consumir(corpo: AsyncIterable<Buffer>): Promise<Buffer> {
    const pedacos: Buffer[] = [];
    for await (const pedaco of corpo) pedacos.push(pedaco);
    return Buffer.concat(pedacos);
  }

  /** Resolve quando o servidor vê a conexão do pedido fechar. */
  function conexaoFechada(aoResponder: Comportamento): Promise<void> {
    return new Promise<void>((fechou) => {
      comportamento = (pedido, resposta) => {
        resposta.on('close', () => {
          if (!resposta.writableFinished) fechou();
        });
        aoResponder(pedido, resposta);
      };
    });
  }

  /** Reprova, em vez de pendurar, se o armazenamento não vir a conexão fechar. */
  async function fechouDentroDaGuarda(fechou: Promise<void>): Promise<void> {
    let guarda: NodeJS.Timeout | undefined;
    const ficouAberta = new Promise<never>((_, rejeitar) => {
      guarda = setTimeout(
        () => rejeitar(new Error('a conexão com o armazenamento ficou aberta')),
        GUARDA_MS,
      );
    });
    try {
      await Promise.race([fechou, ficouAberta]);
    } finally {
      clearTimeout(guarda);
    }
  }

  void it('contra servidor que responde: cabeçalhos e bytes na mesma ida', async () => {
    comportamento = responde(200, Buffer.from([1, 2, 3]));
    const leitura = await armazenamento.abrirLeitura('publico', CHAVE);
    assert.ok(leitura);
    assert.equal(leitura.contentLength, 3);
    assert.deepEqual([...(await consumir(leitura.corpo))], [1, 2, 3]);
  });

  void it('servidor que nunca responde: abortado pelo prazo de TRANSFERÊNCIA, com o erro tipado', async () => {
    comportamento = mudo;
    const { erro } = await rejeicaoDentroDaGuarda(() => armazenamento.abrirLeitura('publico', CHAVE));
    assertPrazoEsgotado(erro, 'GET', PRAZO_DE_TRANSFERENCIA_MS);
  });

  void it('corpo que trava no meio: o fluxo é abortado pelo prazo, em vez de pendurar para sempre', async () => {
    comportamento = corpoQueTrava;
    const leitura = await armazenamento.abrirLeitura('publico', CHAVE);
    assert.ok(leitura, 'os cabeçalhos chegaram: a leitura abre');
    assert.equal(leitura.contentLength, 1024);

    const { erro, ms } = await rejeicaoDentroDaGuarda(() => consumir(leitura.corpo));
    assert.ok(erro instanceof Error, `esperava erro no fluxo, veio ${String(erro)}`);
    assert.ok(ms < GUARDA_MS, `o fluxo levou ${String(ms)} ms para cair`);
  });

  void it('o sinal de quem chama cancela NO MEIO do corpo, e o armazenamento vê a conexão fechar', async () => {
    const fechou = conexaoFechada(corpoQueTrava);
    const desistencia = new AbortController();
    const leitura = await armazenamento.abrirLeitura('publico', CHAVE, desistencia.signal);
    assert.ok(leitura);
    const consumo = consumir(leitura.corpo).catch((erro: unknown) => erro);

    desistencia.abort();

    const { erro } = await rejeicaoDentroDaGuarda(async () => {
      throw await consumo;
    });
    assert.ok(erro instanceof Error);
    await fechouDentroDaGuarda(fechou);
  });

  void it('destruir o corpo também fecha a conexão: é o que o leitor faz quando o cliente some', async () => {
    const fechou = conexaoFechada(corpoQueTrava);
    const leitura = await armazenamento.abrirLeitura('publico', CHAVE);
    assert.ok(leitura);
    leitura.corpo.once('error', () => undefined);

    leitura.corpo.destroy();

    await fechouDentroDaGuarda(fechou);
  });

  void it('sinal já abortado antes da ida: rejeita sem virar erro de prazo', async () => {
    comportamento = mudo;
    const desistencia = new AbortController();
    desistencia.abort();
    const { erro } = await rejeicaoDentroDaGuarda(() =>
      armazenamento.abrirLeitura('publico', CHAVE, desistencia.signal),
    );
    assert.ok(!(erro instanceof PrazoDoArmazenamentoEsgotadoError), 'desistência de quem chama não é prazo esgotado');
  });
});

void describe('chamada normal passa', () => {
  void it('HEAD, GET, PUT e DELETE contra servidor que responde', async () => {
    comportamento = (pedido, resposta) => {
      if (pedido.method === 'GET') return responde(200, Buffer.from([1, 2, 3]))(pedido, resposta);
      if (pedido.method === 'HEAD') {
        resposta.writeHead(200, { 'content-length': '2048', 'content-type': 'image/jpeg' });
        return resposta.end();
      }
      return responde(pedido.method === 'DELETE' ? 204 : 200)(pedido, resposta);
    };

    assert.equal((await armazenamento.head('privado', CHAVE))?.contentLength, 2048);
    assert.deepEqual([...(await armazenamento.get('privado', CHAVE))], [1, 2, 3]);
    await armazenamento.put('publico', comoObjectKey('card/xyz.webp'), Buffer.from('x'), 'image/webp');
    await armazenamento.delete('privado', CHAVE);
  });

  void it('resposta lenta, mas dentro do prazo, não é abortada', async () => {
    comportamento = (pedido, resposta) => {
      setTimeout(() => responde(200, Buffer.from([9]))(pedido, resposta), PRAZO_DE_TRANSFERENCIA_MS / 3);
    };
    assert.deepEqual([...(await armazenamento.get('privado', CHAVE))], [9]);
  });

  void it('status de erro continua sendo o erro de status, e não de prazo', async () => {
    comportamento = responde(503);
    await assert.rejects(
      () => armazenamento.head('privado', CHAVE),
      (erro: unknown) => !(erro instanceof PrazoDoArmazenamentoEsgotadoError) && /HEAD 503/.test(String(erro)),
    );
  });
});
