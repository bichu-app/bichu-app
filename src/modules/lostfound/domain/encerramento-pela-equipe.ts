import type { ProblemFieldError } from '../../../shared/http/problem.js';
import type { DesfechoDoCaso } from '../ports/lost-case-repository.js';

/**
 * O prazo de REABERTURA de todo encerramento: 7 dias, o que o contrato promete em
 * `reopenLostCase`. Um numero so para o encerramento do tutor e o da equipe.
 */
export const PRAZO_DE_REABERTURA_EM_MS = 7 * 24 * 3600 * 1000;

/**
 * A frase que vai em `closure_note` quando a EQUIPE encerra. E ela que o tutor le
 * em `resolution.note`, e e ela que identifica o encerramento pela equipe no banco
 * (`closure_channel` so existe com `reunited`, entao nao serve de marca).
 */
export const NOTA_DO_ENCERRAMENTO_PELA_EQUIPE = 'Encerrado pela equipe do bichu.';

/** O desfecho quando o corpo nao traz um: o caso que nao devia estar no ar. */
export const DESFECHO_PADRAO_DA_EQUIPE: DesfechoDoCaso = 'false_alarm';

/** O mesmo par de `AdminLostCaseClosureInput.reason` e da moderacao. */
export const MINIMO_DO_MOTIVO = 3;
export const MAXIMO_DO_MOTIVO = 500;

/** Conferencias de texto recebidas como porta, como em `moderation`. */
export interface ConferenciasDeTexto {
  errosDeTextoDeUsuario(
    campo: string,
    valor: string,
    minimo: number,
    maximo: number,
  ): ProblemFieldError[];
}
