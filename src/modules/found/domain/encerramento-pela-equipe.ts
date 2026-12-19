import type { ProblemFieldError } from '../../../shared/http/problem.js';

/** O mesmo par de `AdminFoundReportClosureInput.reason` e da moderacao. */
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
