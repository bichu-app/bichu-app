import { problemas } from '../../../shared/http/errors.js';
import type { Clock } from '../../../shared/time/clock.js';
import type { UserId } from '../../../shared/types/brands.js';
import type { DuvidasDeAjuda } from '../ports/duvidas-de-ajuda.js';

/** Os mesmos numeros de `HelpRequestInput` e dos dois `CHECK` da migracao. */
export const TETO_DO_ASSUNTO = 120;
export const TETO_DO_TEXTO = 4000;
const PISO = 2;

export interface ChamadorDaAjuda {
  readonly userId: UserId;
}

export interface DuvidaDeAjudaService {
  registrar(chamador: ChamadorDaAjuda, assunto: string, texto: string): Promise<void>;
}

/**
 * A REGUA E O CARACTERE, e nao a unidade UTF-16.
 *
 * O contrato conta `minLength`/`maxLength` por caractere (o Ajv do Fastify usa
 * `ucs2length`) e os dois `CHECK` de `help_requests` usam `char_length`.
 * `valor.length` conta unidades UTF-16, e um caractere fora do plano basico (um
 * emoji) vale DUAS. Medido por HTTP em 13/12/2026, antes desta funcao existir:
 *
 * - `subject: " \u{1F600} "` respondia **500**. O aparo deixa UM caractere, que
 *   valia 2 aqui e passava no piso, e o banco recusava a linha em
 *   `help_requests_assunto_tamanho`. O mesmo em `body`;
 * - 120 emojis de assunto e 4000 de texto, que o contrato e o banco aceitam,
 *   eram recusados com `too_long`.
 *
 * E a mesma conta de `errosDeTexto` (rede): `[...valor].length` itera por
 * caractere.
 */
function tamanhoEmCaracteres(valor: string): number {
  return [...valor].length;
}

function aparado(
  valor: string,
  campo: string,
  teto: number,
): { readonly texto: string } | { readonly erro: { field: string; code: string; message: string } } {
  const limpo = valor.trim();
  const tamanho = tamanhoEmCaracteres(limpo);
  if (tamanho < PISO) {
    return {
      erro: {
        field: campo,
        code: 'too_short',
        message: 'Escreva um pouco mais: tem de sobrar texto depois dos espaços.',
      },
    };
  }
  if (tamanho > teto) {
    return {
      erro: {
        field: campo,
        code: 'too_long',
        message: `Encurte para no máximo ${String(teto)} caracteres.`,
      },
    };
  }
  return { texto: limpo };
}

export function criarDuvidaDeAjudaService(
  duvidas: DuvidasDeAjuda,
  relogio: Clock,
): DuvidaDeAjudaService {
  return {
    async registrar(chamador: ChamadorDaAjuda, assunto: string, texto: string): Promise<void> {
      const a = aparado(assunto, 'subject', TETO_DO_ASSUNTO);
      const t = aparado(texto, 'body', TETO_DO_TEXTO);

      if ('erro' in a || 'erro' in t) {
        throw problemas.validacao([
          ...('erro' in a ? [a.erro] : []),
          ...('erro' in t ? [t.erro] : []),
        ]);
      }

      await duvidas.registrar(
        { autor: chamador.userId, assunto: a.texto, texto: t.texto },
        relogio.now(),
      );
    },
  };
}
