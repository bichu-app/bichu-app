import { sql, type RawBuilder } from 'kysely';

import type { Db, DbExecutor } from '../../../../shared/db/pool.js';
import type { TransacaoDeEscrita } from '../../../audit/ports/audit-log.js';
import type { Especie, Porte } from '../../domain/cruzamento.js';
import { rotuloDaArea } from '../../domain/registro-de-achado.js';
import type {
  AchadoNoPainel,
  AchadosNoPainelRepository,
  PaginaDeAchadosNoPainel,
  RecorteDosAchadosNoPainel,
  StatusDoAchado,
} from '../../ports/achados-no-painel.js';

interface LinhaDoAchadoNoPainel {
  readonly id: string;
  readonly origin: 'tag_scan' | 'stray_report';
  readonly status: StatusDoAchado;
  readonly pet_name: string | null;
  readonly pet_species: Especie | null;
  readonly species: Especie | null;
  readonly size: Porte | null;
  readonly found_city: string | null;
  readonly found_neighborhood: string | null;
  readonly tem_ponto: boolean;
  readonly tem_foto: boolean;
  readonly reporter_handle: string | null;
  readonly owner_handle: string | null;
  readonly found_at: Date;
  readonly created_at: Date;
}

function comoAchado(l: LinhaDoAchadoNoPainel): AchadoNoPainel {
  return {
    id: l.id,
    origem: l.origin,
    status: l.status,
    pet:
      l.pet_name === null || l.pet_species === null
        ? null
        : { nome: l.pet_name, especie: l.pet_species },
    especie: l.species,
    porte: l.size,
    rotuloDaArea: rotuloDaArea({
      city: l.found_city ?? undefined,
      neighborhood: l.found_neighborhood ?? undefined,
    }),
    temPonto: l.tem_ponto,
    temFoto: l.tem_foto,
    apelidoDoRelator: l.reporter_handle,
    apelidoDoTutor: l.owner_handle,
    achadoEm: l.found_at,
    criadoEm: l.created_at,
  };
}

/**
 * As colunas da leitura. Do achador, NADA: nem `finder_display_name`, nem
 * `finder_email`, nem `notes`. Da coordenada, so o booleano (ADR-0006).
 */
const COLUNAS = sql`
  f.id, f.origin, f.status,
  p.name AS pet_name, p.species_code AS pet_species,
  f.species, f.size, f.found_city, f.found_neighborhood,
  (f.found_point IS NOT NULL) AS tem_ponto,
  (f.photo_upload_id IS NOT NULL) AS tem_foto,
  relator.handle AS reporter_handle,
  tutor.handle AS owner_handle,
  f.found_at, f.created_at
`;

const ORIGEM = sql`
  found_reports f
  LEFT JOIN pets p ON p.id = f.pet_id
  LEFT JOIN users tutor ON tutor.id = p.owner_user_id
  LEFT JOIN users relator ON relator.id = f.reporter_user_id
`;

/**
 * Conta desabilitada fica de fora (decisao do cliente de 17/10), dos dois lados:
 * quem registrou e o tutor do pet da plaquinha. `conta_habilitada(NULL)` e
 * verdadeiro de proposito: o achador sem conta nao e conta desabilitada.
 */
const VISIVEL = sql<boolean>`
  conta_habilitada(f.reporter_user_id)
  AND (f.pet_id IS NULL OR (p.deleted_at IS NULL AND conta_habilitada(p.owner_user_id)))
`;

function filtroDoEstado(recorte: RecorteDosAchadosNoPainel): RawBuilder<boolean> {
  return recorte.estado === 'open'
    ? sql<boolean>`f.status <> 'closed'`
    : sql<boolean>`f.status = 'closed'`;
}

/** Nome do pet, cidade ou apelido (de quem registrou ou do tutor). */
function filtroDaBusca(recorte: RecorteDosAchadosNoPainel): RawBuilder<boolean> {
  if (recorte.busca === undefined) return sql<boolean>`TRUE`;
  const padrao = sql`padrao_de_busca(${recorte.busca})`;
  return sql<boolean>`(
    texto_para_busca(p.name) LIKE ${padrao}
    OR texto_para_busca(f.found_city) LIKE ${padrao}
    OR texto_para_busca(relator.handle) LIKE ${padrao}
    OR texto_para_busca(tutor.handle) LIKE ${padrao}
  )`;
}

async function lerUm(
  executor: DbExecutor,
  id: string,
  travar: boolean,
): Promise<AchadoNoPainel | undefined> {
  const r = await sql<LinhaDoAchadoNoPainel>`
    SELECT ${COLUNAS}
      FROM ${ORIGEM}
     WHERE f.id = ${id}::uuid
       AND ${VISIVEL}
     ${travar ? sql`FOR UPDATE OF f` : sql``}
  `.execute(executor);
  const linha = r.rows[0];
  return linha === undefined ? undefined : comoAchado(linha);
}

export function criarAchadosNoPainelRepository(db: Db): AchadosNoPainelRepository {
  return {
    async listar(recorte: RecorteDosAchadosNoPainel): Promise<PaginaDeAchadosNoPainel> {
      const deslocamento = (recorte.page - 1) * recorte.limit;
      const pagina = await sql<LinhaDoAchadoNoPainel>`
        SELECT ${COLUNAS}
          FROM ${ORIGEM}
         WHERE ${VISIVEL}
           AND ${filtroDoEstado(recorte)}
           AND ${filtroDaBusca(recorte)}
         ORDER BY f.created_at DESC, f.id DESC
         LIMIT ${recorte.limit} OFFSET ${deslocamento}
      `.execute(db);
      const contagem = await sql<{ total: string }>`
        SELECT count(*)::text AS total
          FROM ${ORIGEM}
         WHERE ${VISIVEL}
           AND ${filtroDoEstado(recorte)}
           AND ${filtroDaBusca(recorte)}
      `.execute(db);
      return {
        itens: pagina.rows.map(comoAchado),
        total: Number(contagem.rows[0]?.total ?? '0'),
      };
    },

    ler(id: string): Promise<AchadoNoPainel | undefined> {
      return lerUm(db, id, false);
    },

    lerParaEncerrar(trx: TransacaoDeEscrita, id: string): Promise<AchadoNoPainel | undefined> {
      return lerUm(trx, id, true);
    },

    /** `status = 'closed'`, e mais nada: o aviso continua gravado. */
    async encerrar(trx: TransacaoDeEscrita, id: string): Promise<AchadoNoPainel | undefined> {
      const r = await sql<{ id: string }>`
        UPDATE found_reports
           SET status = 'closed'
         WHERE id = ${id}::uuid
           AND status <> 'closed'
        RETURNING id
      `.execute(trx);
      if (r.rows[0] === undefined) return undefined;
      return lerUm(trx, id, false);
    },
  };
}
