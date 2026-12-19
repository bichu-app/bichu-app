/**
 * **O ENDERECO PARA GRAVAR O CHIP DA PLAQUINHA** (decisao do cliente, 19/12/2026),
 * pela rota montada na superficie administrativa de verdade: guarda, papel, CSRF,
 * teto e `no-store` sao os de producao; so o banco e a cifra sao dubles.
 *
 * | mexa em | reprova |
 * |---|---|
 * | aceitar `pending`, `declined` ou pedido ja despachado | `so pedido aceito e ainda nao despachado` |
 * | por o codigo, ou o sufixo, na trilha | `a trilha diz quem, quando, qual pedido e qual tag` |
 * | logar o codigo | `o codigo nao vai para o log` |
 * | tirar o `Cache-Control` da rota E o da superficie | `responde o endereco, com no-store` |
 * | trocar o teto proprio pelo balde `admin_write` | `o teto proprio: a 31a revelacao da hora e 429` |
 * | devolver a resposta sem a trilha gravada | `sem trilha, o codigo nao sai` |
 * | projetar o codigo na listagem | `a listagem nao carrega o codigo` |
 *
 * **Os codigos daqui sao sinteticos**, gerados de bytes fixos: nenhum e de pet de
 * ninguem. Mesmo assim nenhuma mensagem de falha os imprime, porque o habito e o
 * que se quer proteger.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { hashDeToken } from '../../../../shared/crypto/digest.js';
import { carregarContrato } from '../../../../shared/http/contract.js';
import { problemas } from '../../../../shared/http/errors.js';
import { escoparRotas, zerarInventario, type RegistradorDeRotas } from '../../../../shared/http/registrar-rota.js';
import { criarServidor } from '../../../../shared/http/server.js';
import {
  escoparRotasAdministrativas,
  type PortaDaSessaoAdministrativa,
  type SessaoAdministrativaConferida,
} from '../../../../shared/http/superficie-administrativa.js';
import { tetoDeTeste } from '../../../../shared/http/teto-de-teste.js';
import type { SecretCipher } from '../../../../shared/ports/index.js';
import { comoData } from '../../../../shared/time/clock.js';
import type { AbsoluteUrl, AdminAccountId, Instant } from '../../../../shared/types/brands.js';
import type { AuditEvent, EscritaAuditada } from '../../../audit/ports/audit-log.js';
import { EnderecoParaGravarAPlaquinha } from '../../application/endereco-para-gravar-a-plaquinha.js';
import { FilaDePlaquinhasAdministrativa } from '../../application/pedido-de-plaquinha-service.js';
import { gerarCodigoDaTag, sufixoDoCodigo } from '../../domain/tag-code.js';
import type {
  DecisaoDoPedidoDePlaquinha,
  PassoDaEntrega,
  PedidoDePlaquinhaRepository,
  PedidoNaFilaDePlaquinhas,
} from '../../ports/pedido-de-plaquinha.js';
import type { LeitorDaTagParaGravar } from '../../ports/tag-para-gravar.js';
import { registrarRotasDaFilaDePlaquinhas } from './admin-pedido-de-plaquinha-routes.js';

const ORIGEM = 'https://admin.bichu.test';
const BASE_DE_PROBLEMA = 'https://api.bichu.test/problems' as AbsoluteUrl;
/** O host do site vem da configuracao: este e o do teste, e nao `bichu.app`. */
const BASE_DA_TAG = 'https://site.bichu.test' as AbsoluteUrl;
const AGORA = Date.UTC(2026, 11, 19, 15, 0, 0) as Instant;
const CSRF_ADMIN = 'csrf-admin-0123456789abcdef0123456789';
const CSRF_OUTRO = 'csrf-outro-0123456789abcdef0123456789';

const ID_DO_PEDIDO = '018f3a2b-0000-7000-8000-0000000000e1';
const REF = 'yjJwZ3hBc0RmR2hKa0xtTg';
const REF_DESCONHECIDO = 'bmFvRXhpc3RlRXN0ZVJlZkFx';
const ID_DA_TAG = '018f3a2b-0000-7000-8000-0000000000d7';
const CIFRADO = Uint8Array.from([9, 8, 7, 6, 5, 4, 3, 2, 1]);

const CODIGO = gerarCodigoDaTag(Uint8Array.from([0x3c, 0x91, 0x5e, 0x07, 0xa2, 0x6b, 0xd4, 0x18, 0xf3, 0x40]));
const SUFIXO = sufixoDoCodigo(CODIGO);

function sessao(id: string, csrf: string, papeis: readonly string[]): SessaoAdministrativaConferida {
  return {
    sessionId: `sessao-${id}`,
    adminAccountId: `0192a3b4-0000-7000-8000-0000000000${id === 'admin' ? 'a1' : 'b2'}` as AdminAccountId,
    displayName: 'Operacao',
    papeis,
    csrfTokenHash: hashDeToken(csrf),
    etiqueta: '0011223344556677',
    idleExpiresAt: comoData(AGORA),
    absoluteExpiresAt: comoData(AGORA),
    instanteDaSenha: comoData(AGORA),
  };
}

function pedido(status: DecisaoDoPedidoDePlaquinha, passo: PassoDaEntrega): PedidoNaFilaDePlaquinhas {
  return {
    id: ID_DO_PEDIDO,
    ref: REF,
    petNome: 'Bidu',
    petEspecie: 'dog',
    endereco: {
      destinatario: 'Mariana Destinataria',
      telefone: '+5511987654321',
      cep: '01311000',
      logradouro: 'Avenida Paulista Ficticia',
      numero: '1578B',
      complemento: null,
      bairro: 'Bela Vista Inventada',
      cidade: 'Sao Paulo dos Testes',
      uf: 'SP',
    },
    observacao: null,
    status,
    solicitadoEm: comoData(AGORA),
    decididoEm: status === 'pending' ? null : comoData(AGORA),
    passoDaEntrega: passo,
    codigoDeRastreio: null,
    despachadoEm: passo === 'requested' ? null : comoData(AGORA),
    entregueEm: passo === 'arrived' ? comoData(AGORA) : null,
  };
}

function naoUsado(nome: string): never {
  throw new Error(`o duble nao implementa ${nome}: nenhum caso deste arquivo chega la`);
}

interface Bancada {
  readonly app: RegistradorDeRotas;
  readonly eventos: AuditEvent[];
  readonly decifrados: number[];
  readonly log: string[];
}

function bancada(
  opcoes: {
    status?: DecisaoDoPedidoDePlaquinha;
    passo?: PassoDaEntrega;
    temTag?: boolean;
    trilhaFalha?: boolean;
  } = {},
): Bancada {
  zerarInventario();
  const atual = pedido(opcoes.status ?? 'fulfilled', opcoes.passo ?? 'requested');
  const eventos: AuditEvent[] = [];
  const decifrados: number[] = [];
  const log: string[] = [];

  const repositorio: PedidoDePlaquinhaRepository = {
    criarOuDevolverPendente: () => naoUsado('criarOuDevolverPendente'),
    listarDoPet: () => naoUsado('listarDoPet'),
    listarFila: () => Promise.resolve({ itens: [atual], total: 1 }),
    pedidoPorRef: (_trx, ref) => Promise.resolve(ref === REF ? atual : undefined),
    pedidoParaLeitura: (ref) => Promise.resolve(ref === REF ? atual : undefined),
    decidir: () => naoUsado('decidir'),
    atualizarEntrega: () => naoUsado('atualizarEntrega'),
  };

  const tags: LeitorDaTagParaGravar = {
    tagAtivaDoPedido: (_trx, pedidoId) =>
      Promise.resolve(
        opcoes.temTag === false || pedidoId !== ID_DO_PEDIDO
          ? undefined
          : { tagId: ID_DA_TAG, codeCiphertext: CIFRADO },
      ),
  };

  const cifra: SecretCipher = {
    encrypt: () => naoUsado('encrypt'),
    decrypt: (cifrado) => {
      decifrados.push(cifrado.length);
      return Promise.resolve(CODIGO);
    },
  };

  const escrita: EscritaAuditada = {
    executar: async (trabalho) => {
      const { resultado, evento } = await trabalho(
        undefined as unknown as Parameters<typeof trabalho>[0],
      );
      if (opcoes.trilhaFalha === true) throw new Error('a trilha caiu no meio da transacao');
      eventos.push(evento);
      return resultado;
    },
  };

  const sessoes = new Map<string, SessaoAdministrativaConferida>([
    ['cookie-admin', sessao('admin', CSRF_ADMIN, ['admin'])],
    ['cookie-outro', sessao('outro', CSRF_OUTRO, ['tutor'])],
  ]);
  const porta: PortaDaSessaoAdministrativa = {
    conferir: (valor) => {
      const achada = sessoes.get(valor);
      return achada === undefined ? Promise.reject(problemas.naoAutenticado()) : Promise.resolve(achada);
    },
    registrarRecusa: () => Promise.resolve(),
    consumirReautenticacao: () => Promise.reject(problemas.reautenticacaoNecessaria()),
  };

  const app = criarServidor({
    problemBaseUrl: BASE_DE_PROBLEMA,
    isProduction: false,
    teto: tetoDeTeste(),
    destinoDoLog: { write: (linha) => void log.push(linha) },
  });
  const contrato = carregarContrato(resolve(process.cwd(), 'api/openapi.yaml'));
  const clock = { now: () => AGORA };
  void escoparRotas(app, '/v1', (v1) => {
    escoparRotasAdministrativas(v1, { origem: ORIGEM, sessoes: porta }, (adm) => {
      registrarRotasDaFilaDePlaquinhas(adm, {
        fila: new FilaDePlaquinhasAdministrativa({ repositorio, escrita, clock }),
        gravacao: new EnderecoParaGravarAPlaquinha({
          pedidos: repositorio,
          tags,
          cifra,
          baseDaTag: BASE_DA_TAG,
          escrita,
        }),
        contrato,
      });
    });
  });
  return { app, eventos, decifrados, log };
}

interface Resposta {
  readonly status: number;
  readonly corpo: Record<string, unknown>;
  readonly bruto: string;
  readonly cacheControl: string | undefined;
}

async function revelar(
  b: Bancada,
  opcoes: { ref?: string; conta?: 'admin' | 'outro'; csrf?: boolean; metodo?: 'POST' | 'GET' } = {},
): Promise<Resposta> {
  const conta = opcoes.conta ?? 'admin';
  const headers: Record<string, string> = {
    'x-internal-surface': 'admin',
    origin: ORIGEM,
    cookie: `__Host-bichu_adm=cookie-${conta}`,
  };
  if (opcoes.csrf !== false) headers['x-csrf-token'] = conta === 'admin' ? CSRF_ADMIN : CSRF_OUTRO;
  const r = await b.app.inject({
    method: opcoes.metodo ?? 'POST',
    url: `/v1/admin/tag-requests/${opcoes.ref ?? REF}/tag-url-disclosure`,
    headers,
  });
  const cabecalho = r.headers['cache-control'];
  return {
    status: r.statusCode,
    corpo: r.body === '' ? {} : (JSON.parse(r.body) as Record<string, unknown>),
    bruto: r.body,
    cacheControl: typeof cabecalho === 'string' ? cabecalho : undefined,
  };
}

function codigoDoErro(corpo: Record<string, unknown>): string | undefined {
  const erros = corpo['errors'] as { code?: string }[] | undefined;
  return erros?.[0]?.code;
}

void describe('discloseAdminCollarTagUrl: o endereco para gravar o chip da plaquinha', () => {
  void it('responde o endereco, com no-store, montado sobre TAG_BASE_URL', async () => {
    const b = bancada();
    try {
      const r = await revelar(b);
      assert.equal(r.status, 200, `Corpo: ${r.status === 200 ? '(credencial)' : r.bruto}`);
      assert.deepEqual(Object.keys(r.corpo).sort(), ['code_suffix', 'url'], 'REPROVA: a resposta saiu da lista fechada.');
      assert.ok(
        r.corpo['url'] === `${BASE_DA_TAG}/t/${CODIGO}`,
        'REPROVA: o endereco nao e `{TAG_BASE_URL}/t/{codigo}` sobre a base da configuracao.',
      );
      assert.equal(r.corpo['code_suffix'], SUFIXO);
      assert.equal(
        r.cacheControl,
        'no-store',
        'REPROVA: a resposta traz uma credencial ao portador e saiu sem `Cache-Control: no-store`.',
      );
      assert.equal(b.decifrados.length, 1);
    } finally {
      await b.app.close();
    }
  });

  void it('a trilha diz quem, quando, qual pedido e qual tag, e nunca o codigo', async () => {
    const b = bancada();
    try {
      const r = await revelar(b);
      assert.equal(r.status, 200);
      assert.equal(b.eventos.length, 1, 'REPROVA: a revelacao nao gravou exatamente uma linha de trilha.');
      const evento = b.eventos[0]!;
      assert.equal(evento.action, 'admin.collar_tag_request.tag_url_disclosed');
      assert.equal(evento.resourceKind, 'collar_tag_request');
      assert.equal(evento.resourceId, ID_DO_PEDIDO, 'REPROVA: a trilha nao aponta o id interno do pedido.');
      assert.equal(evento.actorKind, 'admin');
      assert.equal(evento.actorAdminId, '0192a3b4-0000-7000-8000-0000000000a1', 'REPROVA: a trilha nao diz quem revelou.');
      assert.deepEqual(
        Object.keys(evento.metadata ?? {}).sort(),
        ['ref', 'session', 'surface', 'tag_id'],
        'REPROVA: a trilha ganhou campo fora da lista fechada.',
      );
      assert.equal(evento.metadata?.['tag_id'], ID_DA_TAG);
      assert.deepEqual(
        evento.before,
        { status: 'fulfilled', delivery_state: 'requested' },
        'REPROVA: a trilha perdeu o retrato do pedido no momento da revelacao.',
      );
      assert.equal(evento.after, undefined, 'REPROVA: nenhuma coluna muda, e a trilha afirmou um depois.');
      const texto = JSON.stringify(evento);
      assert.ok(!texto.includes(CODIGO), 'REPROVA: o codigo da plaquinha entrou na trilha.');
      assert.ok(!texto.includes(SUFIXO), 'REPROVA: parte do codigo (o sufixo) entrou na trilha.');
      assert.ok(!texto.includes('Avenida Paulista'), 'REPROVA: o endereco de entrega entrou na trilha.');
    } finally {
      await b.app.close();
    }
  });

  void it('o codigo nao vai para o log', async () => {
    const b = bancada();
    try {
      const r = await revelar(b);
      assert.equal(r.status, 200);
      assert.ok(b.log.length > 0, 'controle: o destino do log recebeu as linhas da requisicao');
      assert.ok(
        b.log.every((linha) => !linha.includes(CODIGO)),
        'REPROVA: o codigo da plaquinha apareceu numa linha de log.',
      );
    } finally {
      await b.app.close();
    }
  });

  void it('sem trilha, o codigo nao sai (D49)', async () => {
    const b = bancada({ trilhaFalha: true });
    try {
      const r = await revelar(b);
      assert.equal(r.status, 500);
      assert.ok(!r.bruto.includes(CODIGO), 'REPROVA: a trilha falhou e o codigo saiu mesmo assim.');
      assert.ok(b.log.every((linha) => !linha.includes(CODIGO)), 'REPROVA: a falha levou o codigo ao log.');
    } finally {
      await b.app.close();
    }
  });

  const FORA_DE_HORA: readonly [DecisaoDoPedidoDePlaquinha, PassoDaEntrega][] = [
    ['pending', 'requested'],
    ['declined', 'requested'],
    ['fulfilled', 'in_transit'],
    ['fulfilled', 'arrived'],
  ];
  for (const [status, passo] of FORA_DE_HORA) {
    void it(`so pedido aceito e ainda nao despachado: ${status}/${passo} responde 400`, async () => {
      const b = bancada({ status, passo });
      try {
        const r = await revelar(b);
        assert.equal(r.status, 400, `Corpo: ${r.bruto}`);
        assert.equal(codigoDoErro(r.corpo), 'request_not_ready_for_engraving');
        assert.equal(b.decifrados.length, 0, 'REPROVA: o cifrado foi aberto para um pedido que nao grava.');
        assert.equal(b.eventos.length, 0);
      } finally {
        await b.app.close();
      }
    });
  }

  void it('pet sem tag ativa responde 400 `no_active_tag`, sem trilha', async () => {
    const b = bancada({ temTag: false });
    try {
      const r = await revelar(b);
      assert.equal(r.status, 400, `Corpo: ${r.bruto}`);
      assert.equal(codigoDoErro(r.corpo), 'no_active_tag');
      assert.equal(b.eventos.length, 0);
    } finally {
      await b.app.close();
    }
  });

  void it('ref desconhecido responde 404', async () => {
    const b = bancada();
    try {
      const r = await revelar(b, { ref: REF_DESCONHECIDO });
      assert.equal(r.status, 404);
      assert.equal(b.decifrados.length, 0);
    } finally {
      await b.app.close();
    }
  });

  void it('so papel admin: conta sem o papel leva 403 e o cifrado nao e aberto', async () => {
    const b = bancada();
    try {
      const r = await revelar(b, { conta: 'outro' });
      assert.equal(r.status, 403, `Corpo: ${r.bruto}`);
      assert.equal(b.decifrados.length, 0);
      assert.equal(b.eventos.length, 0);
    } finally {
      await b.app.close();
    }
  });

  void it('sem o token anti-CSRF leva 403: e escrita, e nao leitura', async () => {
    const b = bancada();
    try {
      const r = await revelar(b, { csrf: false });
      assert.equal(r.status, 403);
      assert.equal(b.decifrados.length, 0);
    } finally {
      await b.app.close();
    }
  });

  void it('GET nao revela: 405', async () => {
    const b = bancada();
    try {
      const r = await revelar(b, { metodo: 'GET' });
      assert.equal(r.status, 405, `Corpo: ${r.bruto}`);
      assert.equal(b.decifrados.length, 0);
    } finally {
      await b.app.close();
    }
  });

  void it('o teto proprio: a 31a revelacao da hora e 429', async () => {
    const b = bancada();
    try {
      for (let i = 1; i <= 30; i++) {
        const r = await revelar(b);
        assert.equal(r.status, 200, `a chamada ${String(i)} deveria passar`);
      }
      const r = await revelar(b);
      assert.equal(r.status, 429, 'REPROVA: a 31a revelacao da hora passou. O teto e 30 por hora por conta.');
      assert.equal(b.decifrados.length, 30, 'REPROVA: a chamada recusada pelo teto abriu o cifrado.');
    } finally {
      await b.app.close();
    }
  });

  void it('a listagem nao carrega o codigo, nem depois de uma revelacao', async () => {
    const b = bancada();
    try {
      assert.equal((await revelar(b)).status, 200);
      const r = await b.app.inject({
        method: 'GET',
        url: '/v1/admin/tag-requests?status=fulfilled',
        headers: {
          'x-internal-surface': 'admin',
          origin: ORIGEM,
          cookie: '__Host-bichu_adm=cookie-admin',
        },
      });
      assert.equal(r.statusCode, 200, `Corpo: ${r.body}`);
      assert.ok(!r.body.includes(CODIGO), 'REPROVA: o codigo da plaquinha apareceu na listagem.');
      const itens = (JSON.parse(r.body) as { items: Record<string, unknown>[] }).items;
      for (const chave of ['url', 'code', 'code_suffix', 'tag_url']) {
        assert.ok(!(chave in (itens[0] ?? {})), `REPROVA: a listagem ganhou \`${chave}\`.`);
      }
    } finally {
      await b.app.close();
    }
  });
});
