import { problemas } from '../../../shared/http/errors.js';
import { recusaPorExigenciaDeCanal } from '../../../shared/autorizacao/matriz-de-capacidades.js';
import { textoDeLugar, textoDeLugarOpcional } from '../../../shared/lugar/texto-de-lugar.js';
import type { UserId } from '../../../shared/types/brands.js';
import type { RevisaoDaIndicacao } from '../domain/fila-de-indicacoes.js';
import type { AuditLog } from '../../audit/ports/audit-log.js';
import {
  atividadesDaSugestao,
  errosDaSugestao,
  projetarMinhaIndicacao,
  projetarRecibo,
  type CorpoDaSugestaoDoDiretorio,
  type PaginaDasMinhasIndicacoesProjetada,
  type ReciboDaSugestao,
} from '../domain/sugestao-do-diretorio.js';
import type { ConferenciasDeTexto } from '../ports/conferencias-de-texto.js';
import type { DirectorySuggestionRepository } from '../ports/directory-suggestion-repository.js';

/** A leitura de apoio: a conta que chama TEM canal de contato verificado? */
export interface CanalDeContatoDoChamador {
  temCanalVerificado(conta: UserId): Promise<boolean>;
}

/** Quem sugeriu, e o contexto da requisicao que a trilha guarda. */
export interface AutorDaSugestao {
  readonly userId: UserId;
  readonly correlationId: string;
  /** Em claro. A porta da trilha o transforma em HMAC (SEC-010); este arquivo nao. */
  readonly ip: string | undefined;
}

/** **Sem `ids` e sem `clock`**, e a ausencia dos dois e decisao. */
export interface DependenciasDaSugestaoDoDiretorio {
  readonly sugestoes: DirectorySuggestionRepository;
  readonly trilha: AuditLog;
  /** Ver `ports/conferencias-de-texto.ts`: o detector de D59 nao mora neste modulo. */
  readonly conferencias: ConferenciasDeTexto;
  /** Ver `CanalDeContatoDoChamador`: a trava de "conta validada", no SERVIDOR. */
  readonly canal: CanalDeContatoDoChamador;
}

function aparado(valor: string | undefined): string | null {
  const texto = valor?.trim();
  return texto === undefined || texto === '' ? null : texto;
}

/** `aparado`, com o lugar em NFC (ver `shared/lugar/texto-de-lugar.ts`). */
function lugarAparado(valor: string | undefined): string | null {
  return aparado(textoDeLugarOpcional(valor));
}

export class SugestaoDoDiretorio {
  constructor(private readonly deps: DependenciasDaSugestaoDoDiretorio) {}

  async sugerir(
    autor: AutorDaSugestao,
    corpo: CorpoDaSugestaoDoDiretorio,
  ): Promise<ReciboDaSugestao> {
    /**
     * **A DECISAO SAI DA MATRIZ DE CAPACIDADES, e nao desta linha.**
     *
     * Antes de 02/11/2026 o nivel exigido por *"recomendar profissionais"* era o
     * `if` acima: a regra estava num modulo, e saber o que cada nivel libera
     * exigia abrir seis arquivos. O cliente pos a tabela em UM lugar, e
     * `NIVEL_EXIGIDO.recomendar_profissional` e esse lugar.
     *
     * **A leitura nao mudou:** `temCanalVerificado` continua sendo a mesma
     * consulta, com a mesma regua em SQL -- o que mudou e quem decide o que
     * fazer com a resposta.
     *
     * `recusaPorExigenciaDeCanal` e nao `recusaDaCapacidade` porque este caso de uso **nao
     * tem `clock`**, e a ausencia dele esta escrita como decisao em
     * `DependenciasDaSugestaoDoDiretorio`. A porta sem relogio LANCA se um dia
     * `recomendar_profissional` entrar na regra dos 15 dias, em vez de deixar o
     * prazo de fora calado.
     */
    const recusa = recusaPorExigenciaDeCanal('recomendar_profissional', {
      canalConfirmado: await this.deps.canal.temCanalVerificado(autor.userId),
    });
    if (recusa !== null) {
      throw problemas.canalDeContatoNaoVerificadoParaSugestao();
    }

    const atividades = atividadesDaSugestao(corpo);
    const erros = [
      ...('erros' in atividades ? atividades.erros : []),
      ...errosDaSugestao(corpo, this.deps.conferencias),
    ];
    if (erros.length > 0 || 'erros' in atividades) throw problemas.validacao(erros);

    const gravada = await this.deps.sugestoes.registrar({
      autor: autor.userId,
      displayName: corpo.display_name.trim(),
      kinds: atividades.ok,
      entityKind: corpo.entity_kind ?? 'professional',
      city: textoDeLugar(corpo.city),
      state: textoDeLugar(corpo.state),
      neighborhood: lugarAparado(corpo.neighborhood),
      postalCode: aparado(corpo.postal_code),
      contatoKind: corpo.public_contact.kind,
      contatoValue: corpo.public_contact.value.trim(),
      note: aparado(corpo.note),
      logoUploadId: corpo.logo_upload_id ?? null,
      photoUploadIds: corpo.photo_upload_ids ?? [],
    });

    if (gravada.tipo === 'envio_nao_serve') {
      throw problemas.validacao([
        {
          field: gravada.campo,
          code: 'upload_not_usable',
          message: 'Essa imagem não serve para esta indicação. Escolha-a de novo.',
        },
      ]);
    }

    await this.deps.trilha.record({
      actorKind: 'user',
      actorUserId: autor.userId,
      actorIp: autor.ip,
      correlationId: autor.correlationId,
      action: 'directory_suggestion.submitted',
      resourceKind: 'directory_suggestion',
      resourceId: gravada.sugestao.ref,
      after: {
        kinds: atividades.ok,
        city: textoDeLugar(corpo.city),
        state: textoDeLugar(corpo.state),
        contact_kind: corpo.public_contact.kind,
        has_note: corpo.note !== undefined,
        has_postal_code: corpo.postal_code !== undefined,
        has_logo: corpo.logo_upload_id !== undefined,
        photo_count: (corpo.photo_upload_ids ?? []).length,
        review_status: 'pending',
      },
    });

    return projetarRecibo(gravada.sugestao);
  }

  /** `listMyDirectorySuggestions`: as indicacoes DA CONTA, com o estado de cada uma. */
  async minhasIndicacoes(
    autor: UserId,
    recorte: {
      readonly page: number;
      readonly limit: number;
      readonly reviewStatus?: RevisaoDaIndicacao | undefined;
    },
  ): Promise<PaginaDasMinhasIndicacoesProjetada> {
    const lida = await this.deps.sugestoes.listarDoAutor({
      autor,
      reviewStatus: recorte.reviewStatus,
      page: recorte.page,
      limit: recorte.limit,
    });

    return {
      items: lida.itens.map(projetarMinhaIndicacao),
      page: recorte.page,
      limit: recorte.limit,
      total: lida.total,
    };
  }
}
