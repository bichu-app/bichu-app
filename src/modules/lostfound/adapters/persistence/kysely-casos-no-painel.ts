import { sql, type RawBuilder } from 'kysely';

import type { Db, DbExecutor } from '../../../../shared/db/pool.js';
import type { TransacaoDeEscrita } from '../../../audit/ports/audit-log.js';
import { rotuloDaArea } from '../../domain/abertura-do-caso.js';
import type {
  CasoNoPainel,
  CasosNoPainelRepository,
  EncerramentoPelaEquipe,
  PaginaDeCasosNoPainel,
  RecorteDosCasosNoPainel,
} from '../../ports/casos-no-painel.js';
import type {
  CanalDoReencontro,
  DesfechoDoCaso,
  StatusDoCaso,
} from '../../ports/lost-case-repository.js';

interface LinhaDoCasoNoPainel {
  readonly id: string;
  readonly status: StatusDoCaso;
  readonly pet_name: string;
  readonly pet_species: 'dog' | 'cat' | 'other';
  readonly owner_handle: string | null;
  readonly last_seen_city: string | null;
  readonly last_seen_neighborhood: string | null;
  readonly tem_ponto: boolean;
  readonly description: string | null;
  readonly share_to_public_list: boolean;
  readonly last_seen_at: Date;
  readonly opened_at: Date;
  readonly closed_at: Date | null;
  readonly reopen_deadline: Date | null;
  readonly closure_outcome: DesfechoDoCaso | null;
  readonly closure_channel: CanalDoReencontro | null;
  readonly closure_note: string | null;
}

function comoCaso(l: LinhaDoCasoNoPainel): CasoNoPainel {
  return {
    id: l.id,
    status: l.status,
    petNome: l.pet_name,
    petEspecie: l.pet_species,
    apelidoDoTutor: l.owner_handle,
    rotuloDaArea: rotuloDaArea({
      city: l.last_seen_city ?? undefined,
      neighborhood: l.last_seen_neighborhood ?? undefined,
    }),
    temPonto: l.tem_ponto,
    descricao: l.description,
    naListaPublica: l.share_to_public_list,
    vistoEm: l.last_seen_at,
    abertoEm: l.opened_at,
    encerradoEm: l.closed_at,
    prazoDeReabertura: l.reopen_deadline,
    desfecho: l.closure_outcome,
    canal: l.closure_channel,
    nota: l.closure_note,
  };
}

/**
 * As colunas da leitura. A coordenada NUNCA sai: so o booleano de que ela existe
 * (ADR-0006). Do tutor, so o apelido publico.
 */
const COLUNAS = sql`
  c.id, c.status, p.name AS pet_name, p.species_code AS pet_species,
  u.handle AS owner_handle,
  c.last_seen_city, c.last_seen_neighborhood,
  (c.last_seen_point IS NOT NULL) AS tem_ponto,
  c.description, c.share_to_public_list, c.last_seen_at, c.opened_at,
  c.closed_at, c.reopen_deadline, c.closure_outcome, c.closure_channel, c.closure_note
`;

/**
 * Pet excluido e conta desabilitada ficam de fora, nas tres leituras (decisao do
 * cliente de 17/10: conta desabilitada nao e mais encontrada em nenhuma pagina
 * nem funcionalidade).
 */
const ORIGEM = sql`
  lost_cases c
  JOIN pets p ON p.id = c.pet_id AND p.deleted_at IS NULL
  JOIN users u ON u.id = c.owner_user_id AND u.deleted_at IS NULL
`;

function filtroDoEstado(recorte: RecorteDosCasosNoPainel): RawBuilder<boolean> {
  return recorte.estado === 'open' ? sql<boolean>`c.status = 'open'` : sql<boolean>`c.status <> 'open'`;
}

/** Nome do pet, cidade ou apelido do tutor, sem acento e com curinga neutralizado. */
function filtroDaBusca(recorte: RecorteDosCasosNoPainel): RawBuilder<boolean> {
  if (recorte.busca === undefined) return sql<boolean>`TRUE`;
  const padrao = sql`padrao_de_busca(${recorte.busca})`;
  return sql<boolean>`(
    texto_para_busca(p.name) LIKE ${padrao}
    OR texto_para_busca(c.last_seen_city) LIKE ${padrao}
    OR texto_para_busca(u.handle) LIKE ${padrao}
  )`;
}

async function lerUm(
  executor: DbExecutor,
  id: string,
  travar: boolean,
): Promise<CasoNoPainel | undefined> {
  const r = await sql<LinhaDoCasoNoPainel>`
    SELECT ${COLUNAS}
      FROM ${ORIGEM}
     WHERE c.id = ${id}::uuid
     ${travar ? sql`FOR UPDATE OF c` : sql``}
  `.execute(executor);
  const linha = r.rows[0];
  return linha === undefined ? undefined : comoCaso(linha);
}

export function criarCasosNoPainelRepository(db: Db): CasosNoPainelRepository {
  return {
    async listar(recorte: RecorteDosCasosNoPainel): Promise<PaginaDeCasosNoPainel> {
      const deslocamento = (recorte.page - 1) * recorte.limit;
      const pagina = await sql<LinhaDoCasoNoPainel>`
        SELECT ${COLUNAS}
          FROM ${ORIGEM}
         WHERE ${filtroDoEstado(recorte)}
           AND ${filtroDaBusca(recorte)}
         ORDER BY c.opened_at DESC, c.id DESC
         LIMIT ${recorte.limit} OFFSET ${deslocamento}
      `.execute(db);
      const contagem = await sql<{ total: string }>`
        SELECT count(*)::text AS total
          FROM ${ORIGEM}
         WHERE ${filtroDoEstado(recorte)}
           AND ${filtroDaBusca(recorte)}
      `.execute(db);
      return {
        itens: pagina.rows.map(comoCaso),
        total: Number(contagem.rows[0]?.total ?? '0'),
      };
    },

    ler(id: string): Promise<CasoNoPainel | undefined> {
      return lerUm(db, id, false);
    },

    lerParaEncerrar(trx: TransacaoDeEscrita, id: string): Promise<CasoNoPainel | undefined> {
      return lerUm(trx, id, true);
    },

    /**
     * A MESMA escrita de `encerrar` do tutor (`kysely-lost-case-repository.ts`):
     * status, instante, desfecho e prazo de reabertura. O canal fica nulo (o banco
     * so o aceita com `reunited`, e ele e atribuicao do tutor), e a nota e a frase
     * fixa da equipe.
     */
    async encerrar(
      trx: TransacaoDeEscrita,
      id: string,
      encerramento: EncerramentoPelaEquipe,
    ): Promise<CasoNoPainel | undefined> {
      const r = await sql<{ id: string }>`
        UPDATE lost_cases
           SET status = ${`closed_${encerramento.desfecho}`},
               closed_at = ${encerramento.agora},
               closure_outcome = ${encerramento.desfecho},
               closure_channel = NULL,
               closure_note = ${encerramento.nota},
               reopen_deadline = ${encerramento.prazoDeReabertura}
         WHERE id = ${id}::uuid
           AND status = 'open'
        RETURNING id
      `.execute(trx);
      if (r.rows[0] === undefined) return undefined;
      return lerUm(trx, id, false);
    },
  };
}
