import type { Db, DbExecutor } from '../../../../shared/db/pool.js';
import { comoData } from '../../../../shared/time/clock.js';
import {
  comoObjectKey,
  PROPOSITO_DA_CAPA_DO_PEDIDO,
  PROPOSITO_DO_LOGOTIPO_DO_PEDIDO,
  type PropositoDaImagem,
} from '../../../media/ports/imagem-de-catalogo.js';
import type {
  MidiaDoPedidoDeInteresse,
  PedidoDeInteresseRepository,
  PedidoPelaCredencial,
  TransacaoDoPedidoDeInteresse,
} from '../../ports/pedido-de-interesse.js';

const FORMA_DE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A vaga de imagem de cada proposito, num ponto so.
 *
 * `Record` e nao `if`: o dia em que um terceiro proposito de pedido existir, o
 * TypeScript cobra a entrada aqui em vez de deixar um `else` silencioso escolher
 * a coluna errada.
 */
const COLUNA_DA_VAGA: Readonly<Record<string, 'logo_image_id' | 'photo_image_id'>> = {
  [PROPOSITO_DO_LOGOTIPO_DO_PEDIDO]: 'logo_image_id',
  [PROPOSITO_DA_CAPA_DO_PEDIDO]: 'photo_image_id',
};

function colunaDaVaga(purpose: PropositoDaImagem): 'logo_image_id' | 'photo_image_id' {
  const coluna = COLUNA_DA_VAGA[purpose];
  if (coluna === undefined) {
    throw new Error(`proposito sem vaga no pedido de interesse: ${purpose}`);
  }
  return coluna;
}

function projetarPedido(linha: {
  id: string;
  ref: string;
  logo_image_id: string | null;
  photo_image_id: string | null;
}): PedidoPelaCredencial {
  return {
    id: linha.id,
    ref: linha.ref,
    logoImageId: linha.logo_image_id,
    photoImageId: linha.photo_image_id,
  };
}

async function pedidoPorId(db: DbExecutor, pedidoId: string): Promise<PedidoPelaCredencial | null> {
  if (!FORMA_DE_UUID.test(pedidoId)) return null;
  const linha = await db
    .selectFrom('directory_interest_requests')
    .select(['id', 'ref', 'logo_image_id', 'photo_image_id'])
    .where('id', '=', pedidoId)
    .executeTakeFirst();
  return linha === undefined ? null : projetarPedido(linha);
}

function transacao(trx: DbExecutor, midia: MidiaDoPedidoDeInteresse): TransacaoDoPedidoDeInteresse {
  return {
    envioDoProposito: (pedidoId, purpose) => midia.envioDoProposito(trx, pedidoId, purpose),

    confirmarEnvio: (entrada) => midia.confirmarEnvio(trx, entrada),

    /**
     * Liga a imagem a vaga, e **so quando a vaga esta vazia**.
     *
     * O `WHERE ... IS NULL` nao e zelo: ele e o que faz a chamada repetida ser
     * inofensiva. Quem perdeu a resposta por queda de rede repete a confirmacao,
     * e a segunda escrita nao troca uma imagem que ja esta la por outra.
     */
    async ligarImagemAoPedido({ pedidoId, purpose, imagemId }) {
      const coluna = colunaDaVaga(purpose);
      await trx
        .updateTable('directory_interest_requests')
        .set({ [coluna]: imagemId })
        .where('id', '=', pedidoId)
        .where(coluna, 'is', null)
        .execute();
    },

    pedido: (pedidoId) => pedidoPorId(trx, pedidoId),
  };
}

/**
 * O repositorio do pedido, com a esteira de imagem entrando por PORTA.
 *
 * `midia` nao e comodidade de teste: `eslint` reprova `import` de
 * `modules/<outro>/adapters`, e a primeira versao deste arquivo importava o
 * adaptador de midia direto. A porta esta declarada em
 * `ports/pedido-de-interesse.ts`, e quem liga os dois lados e a raiz de
 * composicao, que e o unico lugar autorizado a conhecer os dois.
 */
export function criarPedidoDeInteresseRepository(
  db: Db,
  midia: MidiaDoPedidoDeInteresse,
): PedidoDeInteresseRepository {
  return {
    async registrar(novo) {
      /**
       * **Sem funcao de banco**, ao contrario de `directory_suggestions_registrar`:
       * aquela existe porque `suggested_by_user_id` e coluna proibida para o SQL
       * da aplicacao, e esta tabela nao tem coluna marcada. Quem preenche o
       * formulario publico nao tem conta, entao nao ha vinculo entre duas pessoas
       * a esconder.
       */
      const linha = await db
        .insertInto('directory_interest_requests')
        .values({
          id: novo.id,
          ref: novo.ref,
          interest_token_hash: novo.tokenHash,
          interest_token_expires_at: comoData(novo.tokenExpiraEm),
          display_name: novo.displayName,
          kinds: [...novo.kinds],
          entity_kind: novo.entityKind,
          about: novo.about,
          postal_code: novo.postalCode,
          street: novo.street,
          street_number: novo.streetNumber,
          complement: novo.complement,
          neighborhood: novo.neighborhood,
          city: novo.city,
          state: novo.state,
          phone_e164: novo.phoneE164,
          site_url: novo.siteUrl,
          submitter_name: novo.submitterName,
          submitter_email: novo.submitterEmail,
          submitter_role: novo.submitterRole,
          consent_at: comoData(novo.consentAt),
          consent_version: novo.consentVersion,
          consent_text: novo.consentText,
        })
        .returning(['ref', 'created_at', 'interest_token_expires_at'])
        .executeTakeFirstOrThrow();
      return {
        ref: linha.ref,
        createdAt: linha.created_at,
        tokenExpiraEm: linha.interest_token_expires_at,
      };
    },

    /**
     * **A VALIDADE ENTRA NA CLAUSULA `WHERE`**, e e isso que faz token vencido e
     * token desconhecido serem a MESMA resposta: as duas consultas devolvem zero
     * linhas, e a rota responde o mesmo `401`. Distinguir exigiria duas consultas
     * e diria a quem tenta que chegou perto.
     *
     * A busca e pelo HASH, nunca pelo token: a coluna guarda SHA-256 e o token em
     * claro nao existe no banco.
     */
    async pelaCredencial(tokenHash, agora) {
      const linha = await db
        .selectFrom('directory_interest_requests')
        .select(['id', 'ref', 'logo_image_id', 'photo_image_id'])
        .where('interest_token_hash', '=', tokenHash)
        .where('interest_token_expires_at', '>', comoData(agora))
        .executeTakeFirst();
      return linha === undefined ? null : projetarPedido(linha);
    },

    async registrarIntencao(nova) {
      const comum = {
        id: nova.id,
        pedidoId: nova.pedidoId,
        objectKey: comoObjectKey(nova.objectKey),
        declaredType: nova.declaredType,
        maxBytes: nova.maxBytes,
        expiresAt: comoData(nova.expiresAt),
      };
      /**
       * O `purpose` fica FECHADO no literal de cada chamada, e nao viaja em
       * variavel: e a mesma razao pela qual o adaptador de midia tem uma funcao
       * por proposito. Um `purpose` que viaja e um `purpose` que um dia chega
       * diferente.
       */
      if (nova.purpose === PROPOSITO_DO_LOGOTIPO_DO_PEDIDO) {
        await midia.registrarIntencaoDoLogotipo(db, {
          ...comum,
          purpose: 'directory_interest_logo',
        });
        return;
      }
      if (nova.purpose === PROPOSITO_DA_CAPA_DO_PEDIDO) {
        await midia.registrarIntencaoDaCapa(db, {
          ...comum,
          purpose: 'directory_interest_photo',
        });
        return;
      }
      throw new Error(`proposito que nao e do pedido de interesse: ${nova.purpose}`);
    },

    emTransacao: (acao) => db.transaction().execute((trx) => acao(transacao(trx, midia))),
  };
}
