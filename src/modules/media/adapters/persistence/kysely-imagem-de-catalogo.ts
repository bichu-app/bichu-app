import type { DbExecutor } from '../../../../shared/db/pool.js';
import type { PropositoDaImagemDeCatalogo } from '../../../../shared/db/schema.js';
import type { ObjectKey } from '../../../../shared/types/brands.js';
import {
  TRABALHO_DE_IMAGEM_DE_CATALOGO,
  type ChavesDaImagemDeCatalogo,
  type ConfirmacaoDeCatalogo,
  type EnvioDeCatalogo,
  type ImagemParaProcessar,
  type ImagensDeCatalogoDoWorker,
  type RegistroDeImagemDeCatalogo,
} from '../../ports/imagem-de-catalogo.js';
import { comoObjectKey } from '../../domain/chave-de-objeto.js';

export async function registrarIntencaoDeCatalogo(
  db: DbExecutor,
  nova: {
    readonly id: string;
    readonly adminAccountId: string;
    readonly purpose: PropositoDaImagemDeCatalogo;
    readonly objectKey: ObjectKey;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Date;
  },
): Promise<void> {
  await db
    .insertInto('catalog_upload_intents')
    .values({
      id: nova.id,
      admin_account_id: nova.adminAccountId,
      purpose: nova.purpose,
      object_key: nova.objectKey,
      declared_type: nova.declaredType,
      max_bytes: nova.maxBytes,
      expires_at: nova.expiresAt,
    })
    .execute();
}

/**
 * A intencao de envio da CAPA do encontro, com autor de `users` (ADR-0025 emenda
 * 3).
 */
export async function registrarIntencaoDeCapaDaComunidade(
  db: DbExecutor,
  nova: {
    readonly id: string;
    readonly userId: string;
    readonly objectKey: string;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Date;
  },
): Promise<void> {
  await db
    .insertInto('catalog_upload_intents')
    .values({
      id: nova.id,
      admin_account_id: null,
      user_id: nova.userId,
      purpose: 'network_event',
      object_key: nova.objectKey,
      declared_type: nova.declaredType,
      max_bytes: nova.maxBytes,
      expires_at: nova.expiresAt,
    })
    .execute();
}

/**
 * A intencao de envio da FOTO DE CAPA DO PET (cliente, 06/11/2026).
 *
 * `admin_account_id: null` e `user_id` preenchido: o autor e a CONTA, e nao o
 * painel. `catalog_upload_intents_um_autor` ja impoe exatamente um dos dois, e e
 * `user_id` que permite `capaDoEnvioDoPet` conferir a conta na clausula `WHERE`.
 */
export async function registrarIntencaoDaCapaDoPet(
  db: DbExecutor,
  nova: {
    readonly id: string;
    readonly userId: string;
    readonly objectKey: string;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Date;
  },
): Promise<void> {
  await db
    .insertInto('catalog_upload_intents')
    .values({
      id: nova.id,
      admin_account_id: null,
      user_id: nova.userId,
      purpose: 'pet_cover',
      object_key: nova.objectKey,
      declared_type: nova.declaredType,
      max_bytes: nova.maxBytes,
      expires_at: nova.expiresAt,
    })
    .execute();
}

/** A intencao de envio da FOTO DO PROPRIO USUARIO (cliente, 18/10/2026). */
export async function registrarIntencaoDeFotoDoUsuario(
  db: DbExecutor,
  nova: {
    readonly id: string;
    readonly userId: string;
    readonly objectKey: string;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Date;
  },
): Promise<void> {
  await db
    .insertInto('catalog_upload_intents')
    .values({
      id: nova.id,
      admin_account_id: null,
      user_id: nova.userId,
      purpose: 'user_photo',
      object_key: nova.objectKey,
      declared_type: nova.declaredType,
      max_bytes: nova.maxBytes,
      expires_at: nova.expiresAt,
    })
    .execute();
}

/** A intencao de envio da VITRINE DE FOTOS DO USUARIO (18/10/2026). */
export async function registrarIntencaoDaVitrineDoUsuario(
  db: DbExecutor,
  nova: {
    readonly id: string;
    readonly userId: string;
    readonly objectKey: string;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Date;
    readonly purpose: 'user_showcase';
  },
): Promise<void> {
  await db
    .insertInto('catalog_upload_intents')
    .values({
      id: nova.id,
      admin_account_id: null,
      user_id: nova.userId,
      purpose: nova.purpose,
      object_key: nova.objectKey,
      declared_type: nova.declaredType,
      max_bytes: nova.maxBytes,
      expires_at: nova.expiresAt,
    })
    .execute();
}

/** A intencao da FOTO DE UMA PUBLICACAO DO MURAL (20/10/2026). */
export async function registrarIntencaoDaFotoDaPublicacao(
  db: DbExecutor,
  nova: {
    readonly id: string;
    readonly userId: string;
    readonly objectKey: string;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Date;
    readonly purpose: 'user_publication';
  },
): Promise<void> {
  await db
    .insertInto('catalog_upload_intents')
    .values({
      id: nova.id,
      admin_account_id: null,
      user_id: nova.userId,
      purpose: nova.purpose,
      object_key: nova.objectKey,
      declared_type: nova.declaredType,
      max_bytes: nova.maxBytes,
      expires_at: nova.expiresAt,
    })
    .execute();
}

/** A intencao de envio do LOGOTIPO DA INDICACAO (cliente, 29/10/2026). */
export async function registrarIntencaoDoLogotipoDaIndicacao(
  db: DbExecutor,
  nova: {
    readonly id: string;
    readonly userId: string;
    readonly objectKey: string;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Date;
    readonly purpose: 'directory_suggestion_logo';
  },
): Promise<void> {
  await db
    .insertInto('catalog_upload_intents')
    .values({
      id: nova.id,
      admin_account_id: null,
      user_id: nova.userId,
      purpose: nova.purpose,
      object_key: nova.objectKey,
      declared_type: nova.declaredType,
      max_bytes: nova.maxBytes,
      expires_at: nova.expiresAt,
    })
    .execute();
}

/**
 * A intencao de envio de UMA FOTO DO ESTABELECIMENTO na indicacao (cliente,
 * 30/10/2026).
 *
 * **Funcao propria e nao reuso da do logotipo**, pela razao de sempre neste
 * arquivo: o `purpose` esta FECHADO no tipo. E isso que impede o produto de
 * pedir uma autorizacao de foto do PAINEL por uma rota do aplicativo -- a
 * fronteira que o proposito separado existe para fechar.
 */
export async function registrarIntencaoDaFotoDaIndicacao(
  db: DbExecutor,
  nova: {
    readonly id: string;
    readonly userId: string;
    readonly objectKey: string;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Date;
    readonly purpose: 'directory_suggestion_photo';
  },
): Promise<void> {
  await db
    .insertInto('catalog_upload_intents')
    .values({
      id: nova.id,
      admin_account_id: null,
      user_id: nova.userId,
      purpose: nova.purpose,
      object_key: nova.objectKey,
      declared_type: nova.declaredType,
      max_bytes: nova.maxBytes,
      expires_at: nova.expiresAt,
    })
    .execute();
}

const FORMA_DE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * O envio pelo `id`, com a imagem que ja nasceu dele, e `FOR UPDATE` na linha do
 * envio.
 */
/**
 * A intencao de envio do LOGOTIPO do PEDIDO DE INTERESSE (cliente, 28/11/2026).
 *
 * **O autor e o PEDIDO**, e nao uma conta nem uma sessao de painel: quem preenche
 * o formulario publico nao tem nenhuma das duas, e autor nulo nao era opcao
 * porque `catalog_upload_intents_um_autor` exige exatamente um dos TRES.
 *
 * Funcao propria com o `purpose` FECHADO no tipo, pela razao de sempre neste
 * arquivo: e isso que impede o produto de pedir uma autorizacao de logo do PAINEL
 * por uma rota publica.
 */
export async function registrarIntencaoDoLogotipoDoPedido(
  db: DbExecutor,
  nova: {
    readonly id: string;
    readonly pedidoId: string;
    readonly objectKey: string;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Date;
    readonly purpose: 'directory_interest_logo';
  },
): Promise<void> {
  await db
    .insertInto('catalog_upload_intents')
    .values({
      id: nova.id,
      admin_account_id: null,
      user_id: null,
      interest_request_id: nova.pedidoId,
      purpose: nova.purpose,
      object_key: nova.objectKey,
      declared_type: nova.declaredType,
      max_bytes: nova.maxBytes,
      expires_at: nova.expiresAt,
    })
    .execute();
}

/** A intencao de envio da FOTO DE CAPA do pedido de interesse (28/11/2026). */
export async function registrarIntencaoDaCapaDoPedido(
  db: DbExecutor,
  nova: {
    readonly id: string;
    readonly pedidoId: string;
    readonly objectKey: string;
    readonly declaredType: string;
    readonly maxBytes: number;
    readonly expiresAt: Date;
    readonly purpose: 'directory_interest_photo';
  },
): Promise<void> {
  await db
    .insertInto('catalog_upload_intents')
    .values({
      id: nova.id,
      admin_account_id: null,
      user_id: null,
      interest_request_id: nova.pedidoId,
      purpose: nova.purpose,
      object_key: nova.objectKey,
      declared_type: nova.declaredType,
      max_bytes: nova.maxBytes,
      expires_at: nova.expiresAt,
    })
    .execute();
}

/**
 * O envio que AQUELE pedido abriu para AQUELE proposito, com trava de linha.
 *
 * **A busca e pelo par (pedido, proposito) e nao por `upload_id`**, porque
 * nenhuma das rotas de intencao devolve identificador (ADR-0010 item 6, e a
 * prosa de `DirectoryInterestUploadIntent`). O par e UNICO por
 * `catalog_upload_intents_um_envio_por_proposito_do_pedido`, entao esta consulta
 * devolve uma linha ou nenhuma, por restricao e nao por sorte.
 */
export async function envioDoPedidoDeInteresse(
  db: DbExecutor,
  pedidoId: string,
  purpose: PropositoDaImagemDeCatalogo,
): Promise<EnvioDeCatalogo | null> {
  if (!FORMA_DE_UUID.test(pedidoId)) return null;
  const linha = await db
    .selectFrom('catalog_upload_intents as u')
    .leftJoin('catalog_images as c', 'c.upload_intent_id', 'u.id')
    .select([
      'u.id as id',
      'u.purpose as purpose',
      'u.expires_at as expires_at',
      'u.confirmed_at as confirmed_at',
      'c.id as catalog_image_id',
    ])
    .where('u.interest_request_id', '=', pedidoId)
    .where('u.purpose', '=', purpose)
    .forUpdate('u')
    .executeTakeFirst();
  if (linha === undefined) return null;
  return {
    id: linha.id,
    kind: 'catalog_image',
    purpose: linha.purpose,
    expiresAt: linha.expires_at,
    confirmedAt: linha.confirmed_at,
    catalogImageId: linha.catalog_image_id,
  };
}

export async function envioDeCatalogo(db: DbExecutor, uploadId: string): Promise<EnvioDeCatalogo | null> {
  if (!FORMA_DE_UUID.test(uploadId)) return null;
  const linha = await db
    .selectFrom('catalog_upload_intents as u')
    .leftJoin('catalog_images as c', 'c.upload_intent_id', 'u.id')
    .select([
      'u.id as id',
      'u.purpose as purpose',
      'u.expires_at as expires_at',
      'u.confirmed_at as confirmed_at',
      'c.id as catalog_image_id',
    ])
    .where('u.id', '=', uploadId)
    .forUpdate('u')
    .executeTakeFirst();
  if (linha === undefined) return null;
  return {
    id: linha.id,
    kind: 'catalog_image',
    purpose: linha.purpose,
    expiresAt: linha.expires_at,
    confirmedAt: linha.confirmed_at,
    catalogImageId: linha.catalog_image_id,
  };
}

/**
 * Cria a imagem em `processing`, marca o envio como confirmado e enfileira o
 * processamento, os tres na transacao de quem chama.
 */
export async function confirmarEnvioDeCatalogo(db: DbExecutor, entrada: ConfirmacaoDeCatalogo): Promise<void> {
  await db
    .updateTable('catalog_upload_intents')
    .set({ confirmed_at: new Date(entrada.agora) })
    .where('id', '=', entrada.envioId)
    .where('confirmed_at', 'is', null)
    .execute();
  await db
    .insertInto('catalog_images')
    .values({
      id: entrada.imagemId,
      upload_intent_id: entrada.envioId,
      purpose: entrada.purpose,
      public_key: null,
      rejection_reason: null,
    })
    .execute();
  await db
    .insertInto('jobs')
    .values({
      id: entrada.trabalhoId,
      kind: TRABALHO_DE_IMAGEM_DE_CATALOGO,
      payload: JSON.stringify({ catalog_image_id: entrada.imagemId }),
    })
    .execute();
}

/** O que a escrita administrativa enxerga pela porta. */
export const registroDeImagemDeCatalogo: RegistroDeImagemDeCatalogo = {
  registrarIntencao: registrarIntencaoDeCatalogo,
  envio: envioDeCatalogo,
  confirmar: confirmarEnvioDeCatalogo,
};

export async function imagemDeCatalogoParaProcessar(
  db: DbExecutor,
  imagemId: string,
): Promise<ImagemParaProcessar | null> {
  if (!FORMA_DE_UUID.test(imagemId)) return null;
  const linha = await db
    .selectFrom('catalog_images as c')
    .innerJoin('catalog_upload_intents as u', 'u.id', 'c.upload_intent_id')
    .select(['c.id as id', 'c.status as status', 'c.purpose as purpose', 'u.object_key as object_key'])
    .where('c.id', '=', imagemId)
    .executeTakeFirst();
  if (linha === undefined) return null;
  return {
    id: linha.id,
    status: linha.status,
    purpose: linha.purpose,
    originalKey: comoObjectKey(linha.object_key),
  };
}

/** `ready` so com as chaves, e so a partir de `processing`: estado final nao volta. */
export async function marcarImagemDeCatalogoPronta(
  db: DbExecutor,
  imagemId: string,
  chaves: ChavesDaImagemDeCatalogo,
): Promise<void> {
  await db
    .updateTable('catalog_images')
    .set({
      status: 'ready',
      public_key: chaves.card,
      thumb_key: chaves.thumb ?? null,
      banner_key: chaves.banner ?? null,
    })
    .where('id', '=', imagemId)
    .where('status', '=', 'processing')
    .execute();
}

export async function marcarImagemDeCatalogoRecusada(
  db: DbExecutor,
  imagemId: string,
  motivo: string,
): Promise<void> {
  await db
    .updateTable('catalog_images')
    .set({ status: 'rejected', rejection_reason: motivo })
    .where('id', '=', imagemId)
    .where('status', '=', 'processing')
    .execute();
}

export function criarImagensDeCatalogoDoWorker(db: DbExecutor): ImagensDeCatalogoDoWorker {
  return {
    paraProcessar: (id) => imagemDeCatalogoParaProcessar(db, id),
    marcarPronta: (id, chaves) => marcarImagemDeCatalogoPronta(db, id, chaves),
    marcarRecusada: (id, motivo) => marcarImagemDeCatalogoRecusada(db, id, motivo),
  };
}
