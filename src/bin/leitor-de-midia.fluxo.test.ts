import assert from 'node:assert/strict';
import { createServer, request, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PassThrough, Readable } from 'node:stream';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import type { Cabecalho, LeituraEmFluxo } from '../modules/media/ports/object-storage.js';
import { criarTratadorDoLeitor, type ArmazenamentoDoLeitor } from './leitor-de-midia.js';

const GUARDA_MS = 3_000;

/** Espera com prazo: um caso que penduraria reprova nomeando o que não veio. */
async function dentroDaGuarda<T>(oQue: string, promessa: Promise<T>): Promise<T> {
  let guarda: NodeJS.Timeout | undefined;
  const pendurou = new Promise<never>((_, rejeitar) => {
    guarda = setTimeout(
      () => rejeitar(new Error(`não aconteceu em ${String(GUARDA_MS)} ms: ${oQue}`)),
      GUARDA_MS,
    );
  });
  try {
    return await Promise.race([promessa, pendurou]);
  } finally {
    clearTimeout(guarda);
  }
}

/**
 * Espera uma condição, e DESISTE no prazo. A sondagem para junto com a espera:
 * um laço que seguisse sondando depois de reprovar seguraria o processo do
 * teste aberto, e o caso penduraria em vez de reprovar.
 */
async function ate(oQue: string, condicao: () => boolean): Promise<void> {
  const limite = Date.now() + GUARDA_MS;
  while (!condicao()) {
    if (Date.now() > limite) throw new Error(`não aconteceu em ${String(GUARDA_MS)} ms: ${oQue}`);
    await new Promise<void>((seguir) => setTimeout(seguir, 5));
  }
}

type Abrir = (chave: string, sinal: AbortSignal | undefined) => Promise<LeituraEmFluxo | null>;

let abrir: Abrir = () => Promise.resolve(null);
let cabecalho: Cabecalho | null = null;
let chamadas: string[] = [];

/**
 * O dublê tem SÓ os dois métodos que o leitor pode usar. `get`, que carrega o
 * objeto inteiro, não existe aqui: o leitor não tem como chamá-lo, e a
 * tipagem de `criarTratadorDoLeitor` é o que garante isso na compilação.
 */
const armazenamento: ArmazenamentoDoLeitor = {
  head: (classe, chave) => {
    chamadas.push(`head ${classe} ${chave}`);
    return Promise.resolve(cabecalho);
  },
  abrirLeitura: (classe, chave, sinal) => {
    chamadas.push(`abrirLeitura ${classe} ${chave}`);
    return abrir(chave, sinal);
  },
};

function leitura(corpo: Readable, contentLength: number | undefined): LeituraEmFluxo {
  return { contentLength, contentType: 'application/octet-stream', etag: '"abc"', corpo };
}

let servidor: Server;
let porta: number;
let registrados: string[] = [];
const erroDoConsoleOriginal = console.error;
const naoCapturados: unknown[] = [];
const anotarNaoCapturado = (erro: unknown): void => {
  naoCapturados.push(erro);
};

before(async () => {
  servidor = createServer(criarTratadorDoLeitor(armazenamento));
  await new Promise<void>((pronto) => servidor.listen(0, '127.0.0.1', pronto));
  porta = (servidor.address() as AddressInfo).port;
  process.on('uncaughtException', anotarNaoCapturado);
  process.on('unhandledRejection', anotarNaoCapturado);
});

after(async () => {
  process.off('uncaughtException', anotarNaoCapturado);
  process.off('unhandledRejection', anotarNaoCapturado);
  servidor.closeAllConnections();
  await new Promise<void>((fechado) => servidor.close(() => fechado()));
});

beforeEach(() => {
  abrir = () => Promise.resolve(null);
  cabecalho = null;
  chamadas = [];
  registrados = [];
  console.error = (...argumentos: unknown[]) => {
    registrados.push(argumentos.map(String).join(' '));
  };
});

afterEach(() => {
  console.error = erroDoConsoleOriginal;
  assert.deepEqual(naoCapturados, [], 'o processo do leitor levou um erro não tratado');
});

interface Resposta {
  readonly status: number;
  readonly cabecalhos: IncomingHttpHeaders;
  readonly corpo: Buffer;
  /** `false` quando a conexão caiu antes de o corpo prometido chegar inteiro. */
  readonly completa: boolean;
}

function pedir(caminho: string, metodo = 'GET'): Promise<Resposta> {
  return dentroDaGuarda(
    `resposta de ${metodo} ${caminho}`,
    new Promise<Resposta>((resolver, rejeitar) => {
      const pedido = request({ host: '127.0.0.1', port: porta, path: caminho, method: metodo, agent: false }, (r) => {
        const pedacos: Buffer[] = [];
        r.on('data', (pedaco: Buffer) => pedacos.push(pedaco));
        r.on('error', () => undefined);
        r.on('close', () => {
          resolver({
            status: r.statusCode ?? 0,
            cabecalhos: r.headers,
            corpo: Buffer.concat(pedacos),
            completa: r.complete,
          });
        });
      });
      pedido.on('error', rejeitar);
      pedido.end();
    }),
  );
}

const DERIVADA = '/pets/card/abc123.jpeg';
const CHAVE = 'pets/card/abc123.jpeg';

void describe('leitor de mídia: GET em uma ida ao armazenamento, com o corpo em fluxo', () => {
  void it('UMA chamada ao armazenamento por GET, e os bytes chegam inteiros', async () => {
    const bytes = Buffer.from('os bytes da derivada, do primeiro ao ultimo');
    abrir = () => Promise.resolve(leitura(Readable.from([bytes.subarray(0, 10), bytes.subarray(10)]), bytes.length));

    const r = await pedir(DERIVADA);

    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo, bytes);
    assert.equal(r.completa, true);
    assert.deepEqual(
      chamadas,
      [`abrirLeitura publico ${CHAVE}`],
      'o GET tem de custar UMA ida ao armazenamento: sem `head` antes, e na classe pública',
    );
  });

  void it('os cabeçalhos não mudaram, e o content-length é o que o armazenamento declarou', async () => {
    const bytes = Buffer.alloc(2048, 7);
    abrir = () => Promise.resolve(leitura(Readable.from([bytes]), bytes.length));

    const jpeg = await pedir(DERIVADA);
    assert.equal(jpeg.cabecalhos['content-length'], '2048');
    assert.equal(jpeg.cabecalhos['content-type'], 'image/jpeg');
    assert.equal(jpeg.cabecalhos['cache-control'], 'public, max-age=31536000, immutable');
    assert.equal(jpeg.cabecalhos['x-content-type-options'], 'nosniff');
    assert.equal(jpeg.cabecalhos['cross-origin-resource-policy'], 'cross-origin');
    assert.equal(
      jpeg.cabecalhos['transfer-encoding'],
      undefined,
      'com content-length a resposta não pode sair em pedaços (chunked)',
    );

    const webp = await pedir('/people/thumb/abc123.webp');
    assert.equal(
      webp.cabecalhos['content-type'],
      'image/webp',
      'o tipo sai da EXTENSÃO da chave, e não do que o armazenamento disser',
    );
  });

  void it('o corpo é ENCAMINHADO, não acumulado: o primeiro pedaço chega antes de o armazenamento terminar', async () => {
    const fonte = new PassThrough();
    abrir = () => Promise.resolve(leitura(fonte, 8));

    const primeiroPedaco = new Promise<Buffer>((resolver, rejeitar) => {
      const pedido = request({ host: '127.0.0.1', port: porta, path: DERIVADA, agent: false }, (r) => {
        r.once('data', (pedaco: Buffer) => resolver(pedaco));
        r.on('error', () => undefined);
      });
      pedido.on('error', rejeitar);
      pedido.end();
    });

    fonte.write(Buffer.from('1234'));
    // A fonte AINDA não terminou. Um leitor que juntasse tudo antes de
    // responder não teria mandado nada, e esta espera estouraria a guarda.
    const recebido = await dentroDaGuarda('o primeiro pedaço com a fonte ainda aberta', primeiroPedaco);
    assert.equal(recebido.toString(), '1234');
    assert.equal(fonte.writableEnded, false);

    fonte.end(Buffer.from('5678'));
  });

  void it('armazenamento sem content-length: a resposta sai sem ele, e os bytes chegam do mesmo jeito', async () => {
    const bytes = Buffer.from('sem tamanho declarado');
    abrir = () => Promise.resolve(leitura(Readable.from([bytes]), undefined));

    const r = await pedir(DERIVADA);

    assert.equal(r.status, 200);
    assert.equal(r.cabecalhos['content-length'], undefined);
    assert.deepEqual(r.corpo, bytes);
    assert.equal(r.completa, true);
  });

  void it('objeto ausente continua 404, em uma ida só', async () => {
    abrir = () => Promise.resolve(null);

    const r = await pedir(DERIVADA);

    assert.equal(r.status, 404);
    assert.equal(r.corpo.toString(), 'nao encontrado');
    assert.equal(r.cabecalhos['cache-control'], 'no-store', 'um 404 não pode ser guardado como imutável');
    assert.deepEqual(chamadas, [`abrirLeitura publico ${CHAVE}`]);
    assert.deepEqual(registrados, [], 'objeto ausente é caso normal, e não erro a registrar');
  });

  void it('armazenamento que falha ANTES dos cabeçalhos: 502, e o erro é registrado', async () => {
    abrir = () => Promise.reject(new Error('GET 503 no armazenamento'));

    const r = await pedir(DERIVADA);

    assert.equal(r.status, 502);
    assert.equal(r.corpo.toString(), 'indisponivel');
    assert.equal(r.cabecalhos['cache-control'], 'no-store');
    assert.equal(registrados.length, 1);
    assert.match(registrados[0]!, /leitura de midia falhou.*GET 503 no armazenamento/);
  });
});

void describe('leitor de mídia: quando uma das pontas cai no meio', () => {
  void it('erro NO MEIO do fluxo: a resposta é destruída, o erro é registrado, e o processo segue servindo', async () => {
    const fonte = new PassThrough();
    abrir = () => Promise.resolve(leitura(fonte, 1000));

    let chegouOPrimeiro = (): void => undefined;
    const primeiroPedaco = new Promise<void>((resolver) => {
      chegouOPrimeiro = resolver;
    });
    const resposta = dentroDaGuarda(
      'a conexão do cliente fechar',
      new Promise<Resposta>((resolver, rejeitar) => {
        const pedido = request({ host: '127.0.0.1', port: porta, path: DERIVADA, agent: false }, (r) => {
          const pedacos: Buffer[] = [];
          r.on('data', (pedaco: Buffer) => {
            pedacos.push(pedaco);
            chegouOPrimeiro();
          });
          r.on('error', () => undefined);
          r.on('close', () => {
            resolver({
              status: r.statusCode ?? 0,
              cabecalhos: r.headers,
              corpo: Buffer.concat(pedacos),
              completa: r.complete,
            });
          });
        });
        pedido.on('error', rejeitar);
        pedido.end();
      }),
    );
    fonte.write(Buffer.alloc(400, 1));
    // Só derruba o armazenamento depois que o cliente JÁ recebeu bytes: é o
    // caso em que os cabeçalhos foram e não há mais status para corrigir.
    await dentroDaGuarda('o cliente receber o primeiro pedaço', primeiroPedaco);
    fonte.destroy(new Error('o armazenamento caiu no meio'));

    const r = await resposta;
    assert.equal(r.status, 200, 'os cabeçalhos já tinham ido: não há status para corrigir');
    assert.equal(r.completa, false, 'o cliente tem de VER a conexão cair, e não um corpo curto dado como inteiro');
    assert.ok(r.corpo.length < 1000);
    // O cliente vê a queda antes de o tratador terminar de registrar.
    await ate('o erro ser registrado', () => registrados.length > 0);
    assert.equal(registrados.length, 1);
    assert.match(registrados[0]!, /leitura de midia falhou.*o armazenamento caiu no meio/);

    // O processo não caiu: a requisição seguinte é atendida.
    const bytes = Buffer.from('ainda de pe');
    abrir = () => Promise.resolve(leitura(Readable.from([bytes]), bytes.length));
    const seguinte = await pedir(DERIVADA);
    assert.equal(seguinte.status, 200);
    assert.deepEqual(seguinte.corpo, bytes);
  });

  void it('cliente que desconecta NO MEIO cancela a leitura do armazenamento, sem registrar erro', async () => {
    const fonte = new PassThrough();
    let sinalRecebido: AbortSignal | undefined;
    abrir = (_chave, sinal) => {
      sinalRecebido = sinal;
      return Promise.resolve(leitura(fonte, 1_000_000));
    };

    const recebeuOPrimeiro = new Promise<() => void>((resolver, rejeitar) => {
      const pedido = request({ host: '127.0.0.1', port: porta, path: DERIVADA, agent: false }, (r) => {
        r.on('error', () => undefined);
        r.once('data', () => resolver(() => pedido.destroy()));
      });
      pedido.on('error', rejeitar);
      pedido.end();
    });
    fonte.write(Buffer.alloc(1024, 1));
    const desconectar = await dentroDaGuarda('o cliente receber o primeiro pedaço', recebeuOPrimeiro);

    desconectar();

    await ate('o fluxo do armazenamento ser destruído', () => fonte.destroyed);
    assert.ok(sinalRecebido, 'o leitor não entregou sinal de cancelamento ao armazenamento');
    await ate('o sinal de cancelamento disparar', () => sinalRecebido?.aborted === true);
    assert.deepEqual(registrados, [], 'cliente que foi embora não é falha de leitura');
  });

  void it('cliente que desconecta ANTES de o armazenamento responder cancela a ida, sem registrar erro', async () => {
    let sinalRecebido: AbortSignal | undefined;
    abrir = (_chave, sinal) => {
      sinalRecebido = sinal;
      // Como o `fetch`: a ida pendente rejeita quando o sinal aborta.
      return new Promise<LeituraEmFluxo | null>((_, rejeitar) => {
        sinal?.addEventListener('abort', () => rejeitar(new DOMException('abortado', 'AbortError')));
      });
    };

    const pedido = request({ host: '127.0.0.1', port: porta, path: DERIVADA, agent: false });
    pedido.on('error', () => undefined);
    pedido.end();
    await ate('o leitor abrir a leitura', () => chamadas.length === 1);

    pedido.destroy();

    await ate('o sinal de cancelamento disparar', () => sinalRecebido?.aborted === true);
    // Uma volta no laço para o `catch` do tratador rodar antes de conferir.
    await new Promise<void>((seguir) => setTimeout(seguir, 20));
    assert.deepEqual(registrados, []);
  });
});

void describe('leitor de mídia: o que não é GET de derivada', () => {
  void it('HEAD responde SEM corpo, com o tamanho do `head`, e não abre o corpo', async () => {
    cabecalho = { contentLength: 4096, contentType: 'image/jpeg', etag: '"abc"' };

    const r = await pedir(DERIVADA, 'HEAD');

    assert.equal(r.status, 200);
    assert.equal(r.corpo.length, 0);
    assert.equal(r.cabecalhos['content-length'], '4096');
    assert.equal(r.cabecalhos['content-type'], 'image/jpeg');
    assert.equal(r.cabecalhos['cache-control'], 'public, max-age=31536000, immutable');
    assert.deepEqual(chamadas, [`head publico ${CHAVE}`], 'HEAD também é UMA ida, e sem abrir o corpo');
  });

  void it('HEAD de objeto ausente: 404 sem corpo', async () => {
    cabecalho = null;
    const r = await pedir(DERIVADA, 'HEAD');
    assert.equal(r.status, 404);
    assert.equal(r.corpo.length, 0);
  });

  void it('o que não é derivada pública leva 404 SEM tocar o armazenamento', async () => {
    for (const caminho of ['/', '/pets/original/abc123.webp', '/found-reports/card/abc123.jpeg']) {
      const r = await pedir(caminho);
      assert.equal(r.status, 404, caminho);
    }
    assert.deepEqual(chamadas, []);
  });

  void it('outro método: 405, sem tocar o armazenamento', async () => {
    const r = await pedir(DERIVADA, 'POST');
    assert.equal(r.status, 405);
    assert.deepEqual(chamadas, []);
  });

  void it('a sonda de saúde responde sem armazenamento', async () => {
    const r = await pedir('/healthz');
    assert.equal(r.status, 200);
    assert.equal(r.corpo.toString(), 'ok');
    assert.deepEqual(chamadas, []);
  });
});
