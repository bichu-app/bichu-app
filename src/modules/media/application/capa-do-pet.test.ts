/**
 * A AUTORIZACAO DE ENVIO DA CAPA DO PET, com as portas em duble.
 *
 * Este arquivo existe porque `capa-do-pet.ts` nao aparecia em relatorio de
 * cobertura nenhum: o unico importador de valor dele e `src/bin/api.ts`, e
 * `media-routes.ts` so o importa como TIPO, que o compilador apaga. A capa
 * funcionava e nenhum caso a exercitava.
 *
 * O que os casos travam e o que o cabecalho da classe promete:
 *
 * - o proposito e `pet_cover` e nenhum outro, porque e o proposito que separa a
 *   capa do pet da capa do encontro;
 * - a dimensao declarada abaixo de 1280 x 720 e recusada ANTES de assinar;
 * - a intencao e gravada com o autor de quem chamou e com os valores que o
 *   preparador devolveu, DEPOIS da assinatura e uma vez so.
 *
 * Os dados sao ficticios: identificadores de teste, nenhum de pessoa real.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { DbExecutor } from '../../../shared/db/pool.js';
import { AppError } from '../../../shared/http/errors.js';
import type { IdGenerator } from '../../../shared/ports/index.js';
import { comoData } from '../../../shared/time/clock.js';
import type { AbsoluteUrl, Instant, UserId } from '../../../shared/types/brands.js';
import { comoObjectKey } from '../domain/chave-de-objeto.js';
import {
  DIMENSAO_MINIMA,
  type EnvioPreparado,
  type PreparadorDeEnvioDeCatalogo,
  type PropositoDaImagem,
} from '../ports/imagem-de-catalogo.js';
import { CapaDoPet, type CorpoDaIntencaoDaCapaDoPet } from './capa-do-pet.js';

const AUTOR = '0192a3b4-0000-7000-8000-00000000aaaa' as UserId;
const ID_DO_ENVIO = '0192a3b4-0000-7000-8000-00000000bbbb';
const CHAVE = comoObjectKey('pets/original/0192a3b40000700080000000000000cc');
const EXPIRA_EM = 1_770_000_000_000 as Instant;
const TETO_DE_BYTES = 6_000_000;

const DB = { marcaDoExecutorInjetado: 'o-de-quem-chama' } as unknown as DbExecutor;

/**
 * O gerador de identificadores que a classe recebe e NAO usa: o `uploadId` sai
 * do preparador. Qualquer chamada aqui reprova o caso, que e como se descobre
 * o dia em que a classe passar a cunhar identificador proprio.
 */
const IDS_QUE_NAO_PODEM_SER_CHAMADOS = new Proxy(
  {},
  {
    get: (_alvo, nome) => () => {
      throw new Error(`a capa do pet chamou ids.${String(nome)}; o uploadId sai do preparador`);
    },
  },
) as unknown as IdGenerator;

const CORPO_BOM: CorpoDaIntencaoDaCapaDoPet = {
  content_type: 'image/jpeg',
  byte_size: 900_000,
  width: 1920,
  height: 1080,
};

interface IntencaoGravada {
  readonly db: DbExecutor;
  readonly id: string;
  readonly userId: string;
  readonly objectKey: string;
  readonly declaredType: string;
  readonly maxBytes: number;
  readonly expiresAt: Date;
}

function bancada() {
  const assinaturas: { contentType: string; byteSize: number; proposito: PropositoDaImagem }[] = [];
  const gravadas: IntencaoGravada[] = [];
  const ordem: ('assinar' | 'gravar')[] = [];

  const envios: PreparadorDeEnvioDeCatalogo = {
    preparar: (contentType: string, byteSize: number, proposito: PropositoDaImagem) => {
      ordem.push('assinar');
      assinaturas.push({ contentType, byteSize, proposito });
      const preparado: EnvioPreparado = {
        uploadId: ID_DO_ENVIO,
        chave: CHAVE,
        contentType,
        maxBytes: TETO_DE_BYTES,
        autorizacao: {
          metodo: 'POST',
          url: 'https://armazenamento.exemplo.invalid/envio' as AbsoluteUrl,
          campos: { key: CHAVE },
          expiraEm: comoData(EXPIRA_EM),
          maxBytes: TETO_DE_BYTES,
        },
      };
      return Promise.resolve(preparado);
    },
  };

  const caso = new CapaDoPet({
    envios,
    registrarIntencao: (db, nova) => {
      ordem.push('gravar');
      gravadas.push({ db, ...nova });
      return Promise.resolve();
    },
    db: DB,
    ids: IDS_QUE_NAO_PODEM_SER_CHAMADOS,
  });

  return { caso, envios, assinaturas, gravadas, ordem };
}

async function recusaDe(promessa: Promise<unknown>): Promise<unknown> {
  return promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
}

void describe('CapaDoPet.autorizar', () => {
  void it('assina com `pet_cover`, e nao com o proposito da capa do encontro', async () => {
    const { caso, assinaturas } = bancada();

    await caso.autorizar(AUTOR, CORPO_BOM);

    assert.equal(assinaturas.length, 1);
    assert.equal(
      assinaturas[0]?.proposito,
      'pet_cover',
      'REPROVA: a capa do pet foi assinada com outro proposito. E o proposito que ' +
        'separa este envio da capa do encontro: com `network_event` aqui, a foto de um ' +
        'pet passaria na confirmacao de um encontro da comunidade.',
    );
  });

  void it('o tipo e o tamanho declarados chegam inteiros a assinatura', async () => {
    const { caso, assinaturas } = bancada();

    await caso.autorizar(AUTOR, { ...CORPO_BOM, content_type: 'image/webp', byte_size: 123_456 });

    assert.equal(assinaturas[0]?.contentType, 'image/webp');
    assert.equal(assinaturas[0]?.byteSize, 123_456);
  });

  void it('devolve o identificador e a autorizacao do preparador, e mais nada', async () => {
    const { caso } = bancada();

    const saida = await caso.autorizar(AUTOR, CORPO_BOM);

    assert.deepEqual(
      Object.keys(saida).sort(),
      ['autorizacao', 'uploadId'],
      'REPROVA: a saida carrega campo a mais. A chave do objeto e o teto de bytes do ' +
        'envio ficam no servidor; o cliente recebe so o que precisa para enviar.',
    );
    assert.equal(saida.uploadId, ID_DO_ENVIO);
    assert.equal(saida.autorizacao.metodo, 'POST');
    assert.equal(saida.autorizacao.maxBytes, TETO_DE_BYTES);
    assert.deepEqual(saida.autorizacao.expiraEm, comoData(EXPIRA_EM));
  });

  void it('grava a intencao com o autor de quem chamou, os valores do envio e o executor injetado', async () => {
    const { caso, gravadas } = bancada();

    await caso.autorizar(AUTOR, CORPO_BOM);

    assert.equal(gravadas.length, 1);
    const gravada = gravadas[0];
    assert.ok(gravada);
    assert.equal(gravada.id, ID_DO_ENVIO, 'REPROVA: a intencao gravada nao e a do envio assinado.');
    assert.equal(
      gravada.userId,
      AUTOR,
      'REPROVA: a intencao foi gravada com outro autor. E por este campo que ' +
        '`setPetCover` confere, na confirmacao, que quem enviou e quem confirma.',
    );
    assert.equal(gravada.objectKey, CHAVE);
    assert.equal(gravada.declaredType, CORPO_BOM.content_type);
    assert.equal(gravada.maxBytes, TETO_DE_BYTES);
    assert.deepEqual(
      gravada.expiresAt,
      comoData(EXPIRA_EM),
      'REPROVA: o vencimento gravado nao e o da autorizacao. O varredor recolhe a ' +
        'intencao pelo vencimento, e ele tem de ser o mesmo que o armazenamento cobra.',
    );
    assert.equal(gravada.db, DB);
  });

  void it('assina ANTES de gravar, e grava uma vez so', async () => {
    const { caso, ordem } = bancada();

    await caso.autorizar(AUTOR, CORPO_BOM);

    assert.deepEqual(ordem, ['assinar', 'gravar']);
  });

  void it('o piso e 1280 x 720, e a largura um abaixo dele e recusada SEM assinar nem gravar', async () => {
    assert.deepEqual(DIMENSAO_MINIMA.pet_cover, { largura: 1280, altura: 720 });
    const { caso, assinaturas, gravadas, ordem } = bancada();

    const erro = await recusaDe(caso.autorizar(AUTOR, { ...CORPO_BOM, width: 1279, height: 720 }));

    assert.ok(
      erro instanceof AppError,
      'REPROVA: 1279 de largura passou. Sem a recusa na autorizacao, o envio e ' +
        'assinado, os bytes sobem, e a recusa so chega depois, pelo worker.',
    );
    assert.equal(erro.problemType, 'image-too-small');
    assert.deepEqual(
      (erro.errors ?? []).map((e) => ({ field: e.field, code: e.code })),
      [{ field: 'width', code: 'minimum' }],
    );
    assert.deepEqual(ordem, []);
    assert.equal(assinaturas.length, 0);
    assert.equal(gravadas.length, 0);
  });

  void it('a altura um abaixo do piso e recusada nomeando so ela', async () => {
    const { caso, assinaturas, gravadas } = bancada();

    const erro = await recusaDe(caso.autorizar(AUTOR, { ...CORPO_BOM, width: 1280, height: 719 }));

    assert.ok(erro instanceof AppError);
    assert.deepEqual(
      (erro.errors ?? []).map((e) => e.field),
      ['height'],
    );
    assert.equal(assinaturas.length, 0);
    assert.equal(gravadas.length, 0);
  });

  void it('CONTRAPESO: exatamente 1280 x 720 passa, e a dimensao nao declarada tambem', async () => {
    const noPiso = bancada();
    const saidaNoPiso = await noPiso.caso.autorizar(AUTOR, { ...CORPO_BOM, width: 1280, height: 720 });
    assert.equal(saidaNoPiso.uploadId, ID_DO_ENVIO);
    assert.equal(noPiso.gravadas.length, 1);

    const semDimensao = bancada();
    const saidaSemDimensao = await semDimensao.caso.autorizar(AUTOR, {
      content_type: CORPO_BOM.content_type,
      byte_size: CORPO_BOM.byte_size,
    });
    assert.equal(saidaSemDimensao.uploadId, ID_DO_ENVIO);
    assert.equal(semDimensao.gravadas.length, 1);
  });

  void it('nao grava intencao nenhuma quando a assinatura falha, e a falha sobe como veio', async () => {
    const gravadas: IntencaoGravada[] = [];
    const caso = new CapaDoPet({
      envios: {
        preparar: () => Promise.reject(new AppError('unsupported-media-type', 'tipo fora da lista')),
      },
      registrarIntencao: (db, nova) => {
        gravadas.push({ db, ...nova });
        return Promise.resolve();
      },
      db: DB,
      ids: IDS_QUE_NAO_PODEM_SER_CHAMADOS,
    });

    const erro = await recusaDe(caso.autorizar(AUTOR, CORPO_BOM));

    assert.ok(erro instanceof AppError);
    assert.equal(erro.problemType, 'unsupported-media-type');
    assert.equal(gravadas.length, 0);
  });

  void it('a falha ao gravar a intencao sobe, e a autorizacao NAO e entregue', async () => {
    const { envios, assinaturas } = bancada();
    const caso = new CapaDoPet({
      envios,
      registrarIntencao: () => Promise.reject(new Error('banco fora do ar')),
      db: DB,
      ids: IDS_QUE_NAO_PODEM_SER_CHAMADOS,
    });

    const erro = await recusaDe(caso.autorizar(AUTOR, CORPO_BOM));

    assert.equal(assinaturas.length, 1);
    assert.ok(
      erro instanceof Error && erro.message === 'banco fora do ar',
      'REPROVA: a autorizacao saiu sem a intencao gravada. Envio assinado sem linha ' +
        'em banco e objeto que nenhuma confirmacao aceita e nenhum varredor recolhe.',
    );
  });
});
