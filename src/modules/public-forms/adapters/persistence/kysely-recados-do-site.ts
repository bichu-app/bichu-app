import { eventoAdministrativo } from '../../../audit/ports/trilha-administrativa.js';
import type { AtorAdministrativo } from '../../../audit/ports/trilha-administrativa.js';
import type { EscritaAuditada } from '../../../audit/ports/audit-log.js';
import type { Db } from '../../../../shared/db/pool.js';
import type { IdGenerator } from '../../../../shared/ports/id-generator.js';
import { comoData } from '../../../../shared/time/clock.js';
import type { Instant } from '../../../../shared/types/brands.js';
import type {
  ContatoNaFila,
  ContatoParaRegistrar,
  InteresseNaFila,
  InteresseParaRegistrar,
  MotivoDoContato,
  PaginaDeContatos,
  PaginaDeInteresses,
  RecadosDoSite,
  ReciboDoRecado,
  SituacaoDoRecado,
  TipoDeContatoDoNegocio,
} from '../../ports/recados-do-site.js';

interface LinhaDeContato {
  ref: string;
  reason: string;
  name: string;
  email: string;
  message: string;
  created_at: Date;
  attended_at: Date | null;
  attended_by: string | null;
}

interface LinhaDeInteresse {
  ref: string;
  display_name: string;
  kind: string;
  entity_kind: string;
  city: string;
  state: string;
  neighborhood: string | null;
  postal_code: string | null;
  contact_kind: string;
  contact_value: string;
  contact_email: string;
  note: string | null;
  created_at: Date;
  attended_at: Date | null;
  attended_by: string | null;
}

function comoContato(linha: LinhaDeContato): ContatoNaFila {
  return {
    ref: linha.ref,
    motivo: linha.reason as MotivoDoContato,
    nome: linha.name,
    email: linha.email,
    mensagem: linha.message,
    criadoEm: linha.created_at.getTime() as Instant,
    ...(linha.attended_at === null ? {} : { atendidoEm: linha.attended_at.getTime() as Instant }),
    ...(linha.attended_by === null ? {} : { atendidoPor: linha.attended_by }),
  };
}

function comoInteresse(linha: LinhaDeInteresse): InteresseNaFila {
  return {
    ref: linha.ref,
    nome: linha.display_name,
    atividade: linha.kind,
    tipoDeEntidade: linha.entity_kind,
    cidade: linha.city,
    uf: linha.state,
    ...(linha.neighborhood === null ? {} : { bairro: linha.neighborhood }),
    ...(linha.postal_code === null ? {} : { cep: linha.postal_code }),
    contatoTipo: linha.contact_kind as TipoDeContatoDoNegocio,
    contatoValor: linha.contact_value,
    contatoEmail: linha.contact_email,
    ...(linha.note === null ? {} : { recado: linha.note }),
    criadoEm: linha.created_at.getTime() as Instant,
    ...(linha.attended_at === null ? {} : { atendidoEm: linha.attended_at.getTime() as Instant }),
    ...(linha.attended_by === null ? {} : { atendidoPor: linha.attended_by }),
  };
}

const COLUNAS_DE_CONTATO = [
  'c.ref',
  'c.reason',
  'c.name',
  'c.email',
  'c.message',
  'c.created_at',
  'c.attended_at',
  'a.display_name as attended_by',
] as const;

const COLUNAS_DE_INTERESSE = [
  'i.ref',
  'i.display_name',
  'i.kind',
  'i.entity_kind',
  'i.city',
  'i.state',
  'i.neighborhood',
  'i.postal_code',
  'i.contact_kind',
  'i.contact_value',
  'i.contact_email',
  'i.note',
  'i.created_at',
  'i.attended_at',
  'a.display_name as attended_by',
] as const;

const TRILHA_DO_CONTATO = {
  action: 'admin.site_contact_message.attended',
  resourceKind: 'site_contact_message',
} as const;

const TRILHA_DO_INTERESSE = {
  action: 'admin.site_establishment_interest.attended',
  resourceKind: 'site_establishment_interest',
} as const;

/**
 * O EXPURGO POR PRAZO das mensagens de contato (ADR-0034). Apaga o que passou
 * do corte. Funcao solta, e nao so metodo do repo, porque o worker a chama sem
 * a `EscritaAuditada` que o repo exige para atender. E um dos dois expurgos que
 * `src/tools/portao-de-retencao-declarada.ts` declara.
 */
export async function expurgarContatosDoSiteVencidos(db: Db, corte: Date): Promise<number> {
  const r = await db
    .deleteFrom('site_contact_messages')
    .where('created_at', '<', corte)
    .executeTakeFirst();
  return Number(r.numDeletedRows ?? 0n);
}

/** O EXPURGO POR PRAZO dos pedidos de estabelecimento (ADR-0034). */
export async function expurgarInteressesDoSiteVencidos(db: Db, corte: Date): Promise<number> {
  const r = await db
    .deleteFrom('site_establishment_interest')
    .where('created_at', '<', corte)
    .executeTakeFirst();
  return Number(r.numDeletedRows ?? 0n);
}

/**
 * **A transacao que nao mudou nada VOLTA ATRAS.** Mesmo desenho de
 * `kysely-duvidas-de-ajuda.ts`: `EscritaAuditada.executar` exige um evento de
 * todo trabalho, e marcar de novo o que ja estava atendido (ou um `ref` que
 * nao existe) nao e trabalho. So `throw` desfaz no Kysely; `return` COMITA. O
 * sinal carrega a linha LIDA dentro da transacao para a rota responder `200`
 * com ela como esta -- idempotencia de verdade, e nao `409`.
 */
class NadaMudou<T> extends Error {
  constructor(readonly linha: T | undefined) {
    super('a marcacao de atendido nao mudou nada; a transacao volta atras');
    this.name = 'NadaMudou';
  }
}

export function criarRecadosDoSite(
  db: Db,
  ids: IdGenerator,
  escrita: EscritaAuditada,
): RecadosDoSite {
  const refNovo = (): string => Buffer.from(ids.random128()).toString('base64url');

  return {
    async registrarContato(
      contato: ContatoParaRegistrar,
      agora: Instant,
    ): Promise<ReciboDoRecado> {
      const ref = refNovo();
      await db
        .insertInto('site_contact_messages')
        .values({
          id: ids.uuidv7(),
          ref,
          reason: contato.motivo,
          name: contato.nome,
          email: contato.email,
          message: contato.mensagem,
          created_at: comoData(agora),
        })
        .execute();
      return { ref, criadoEm: agora };
    },

    async registrarInteresse(
      interesse: InteresseParaRegistrar,
      agora: Instant,
    ): Promise<ReciboDoRecado> {
      const ref = refNovo();
      await db
        .insertInto('site_establishment_interest')
        .values({
          id: ids.uuidv7(),
          ref,
          display_name: interesse.nome,
          kind: interesse.atividade,
          entity_kind: interesse.tipoDeEntidade,
          city: interesse.cidade,
          state: interesse.uf,
          neighborhood: interesse.bairro ?? null,
          postal_code: interesse.cep ?? null,
          contact_kind: interesse.contatoTipo,
          contact_value: interesse.contatoValor,
          contact_email: interesse.contatoEmail,
          note: interesse.recado ?? null,
          created_at: comoData(agora),
        })
        .execute();
      return { ref, criadoEm: agora };
    },

    async listarContatos(
      situacao: SituacaoDoRecado,
      motivo: MotivoDoContato | undefined,
      pagina: number,
      limite: number,
    ): Promise<PaginaDeContatos> {
      const deslocamento = (pagina - 1) * limite;
      const aberta = situacao === 'open';

      let consulta = db
        .selectFrom('site_contact_messages as c')
        .leftJoin('admin_accounts as a', 'a.id', 'c.attended_by_admin_id')
        .select(COLUNAS_DE_CONTATO)
        .where('c.attended_at', aberta ? 'is' : 'is not', null);
      if (motivo !== undefined) consulta = consulta.where('c.reason', '=', motivo);

      const linhas = await consulta
        .orderBy('c.created_at', 'desc')
        .offset(deslocamento)
        .limit(limite)
        .execute();

      let totalQuery = db
        .selectFrom('site_contact_messages')
        .select((eb) => eb.fn.countAll<string>().as('total'))
        .where('attended_at', aberta ? 'is' : 'is not', null);
      if (motivo !== undefined) totalQuery = totalQuery.where('reason', '=', motivo);

      const [{ total }, { abertas }] = await Promise.all([
        totalQuery.executeTakeFirstOrThrow(),
        db
          .selectFrom('site_contact_messages')
          .select((eb) => eb.fn.countAll<string>().as('abertas'))
          .where('attended_at', 'is', null)
          .executeTakeFirstOrThrow(),
      ]);

      return { itens: linhas.map(comoContato), total: Number(total), abertas: Number(abertas) };
    },

    async listarInteresses(
      situacao: SituacaoDoRecado,
      pagina: number,
      limite: number,
    ): Promise<PaginaDeInteresses> {
      const deslocamento = (pagina - 1) * limite;
      const aberta = situacao === 'open';

      const linhas = await db
        .selectFrom('site_establishment_interest as i')
        .leftJoin('admin_accounts as a', 'a.id', 'i.attended_by_admin_id')
        .select(COLUNAS_DE_INTERESSE)
        .where('i.attended_at', aberta ? 'is' : 'is not', null)
        .orderBy('i.created_at', 'desc')
        .offset(deslocamento)
        .limit(limite)
        .execute();

      const [{ total }, { abertas }] = await Promise.all([
        db
          .selectFrom('site_establishment_interest')
          .select((eb) => eb.fn.countAll<string>().as('total'))
          .where('attended_at', aberta ? 'is' : 'is not', null)
          .executeTakeFirstOrThrow(),
        db
          .selectFrom('site_establishment_interest')
          .select((eb) => eb.fn.countAll<string>().as('abertas'))
          .where('attended_at', 'is', null)
          .executeTakeFirstOrThrow(),
      ]);

      return { itens: linhas.map(comoInteresse), total: Number(total), abertas: Number(abertas) };
    },

    async marcarContatoAtendido(
      ator: AtorAdministrativo,
      ref: string,
      agora: Instant,
    ): Promise<ContatoNaFila | undefined> {
      try {
        return await escrita.executar(async (trx) => {
          const marcadas = await trx
            .updateTable('site_contact_messages')
            .set({ attended_at: comoData(agora), attended_by_admin_id: ator.adminAccountId })
            .where('ref', '=', ref)
            .where('attended_at', 'is', null)
            .executeTakeFirst();

          const linha = await trx
            .selectFrom('site_contact_messages as c')
            .leftJoin('admin_accounts as a', 'a.id', 'c.attended_by_admin_id')
            .select(COLUNAS_DE_CONTATO)
            .where('c.ref', '=', ref)
            .executeTakeFirst();
          const recado = linha === undefined ? undefined : comoContato(linha);

          if (Number(marcadas.numUpdatedRows) === 0) throw new NadaMudou(recado);

          return {
            resultado: recado,
            evento: eventoAdministrativo(TRILHA_DO_CONTATO, ator, {
              resourceId: ref,
              before: { status: 'open' },
              after: { status: 'attended' },
            }),
          };
        });
      } catch (erro) {
        if (erro instanceof NadaMudou) return erro.linha as ContatoNaFila | undefined;
        throw erro;
      }
    },

    async marcarInteresseAtendido(
      ator: AtorAdministrativo,
      ref: string,
      agora: Instant,
    ): Promise<InteresseNaFila | undefined> {
      try {
        return await escrita.executar(async (trx) => {
          const marcados = await trx
            .updateTable('site_establishment_interest')
            .set({ attended_at: comoData(agora), attended_by_admin_id: ator.adminAccountId })
            .where('ref', '=', ref)
            .where('attended_at', 'is', null)
            .executeTakeFirst();

          const linha = await trx
            .selectFrom('site_establishment_interest as i')
            .leftJoin('admin_accounts as a', 'a.id', 'i.attended_by_admin_id')
            .select(COLUNAS_DE_INTERESSE)
            .where('i.ref', '=', ref)
            .executeTakeFirst();
          const pedido = linha === undefined ? undefined : comoInteresse(linha);

          if (Number(marcados.numUpdatedRows) === 0) throw new NadaMudou(pedido);

          return {
            resultado: pedido,
            evento: eventoAdministrativo(TRILHA_DO_INTERESSE, ator, {
              resourceId: ref,
              before: { status: 'open' },
              after: { status: 'attended' },
            }),
          };
        });
      } catch (erro) {
        if (erro instanceof NadaMudou) return erro.linha as InteresseNaFila | undefined;
        throw erro;
      }
    },

    /** Delega ao expurgo solto, para o `deleteFrom` viver num lugar so. */
    expurgarContatosVencidos(corte: Date): Promise<number> {
      return expurgarContatosDoSiteVencidos(db, corte);
    },

    expurgarInteressesVencidos(corte: Date): Promise<number> {
      return expurgarInteressesDoSiteVencidos(db, corte);
    },
  };
}
