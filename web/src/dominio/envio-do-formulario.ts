/**
 * Reduz o `Resultado` de um POST de formulário público do site (Contato,
 * cadastro de Estabelecimento) ao estado que a página renderiza. Sem estado no
 * cliente: a página do site é SSR (`prerender = false`), o navegador faz o POST
 * nativo e o servidor devolve uma destas telas.
 *
 *   enviado            202, com o `reference` do recibo (PublicFormReceipt).
 *   invalido           400: o contrato devolve `errors[].field`/`code`; viram um
 *                      mapa campo -> mensagem para marcar cada campo no formulário.
 *   muitas-tentativas  429: o teto por IP (5/1h e 20/24h). `esperaSegundos` do
 *                      Retry-After, quando veio.
 *   nao-confirmado     403 `captcha-rejected`: o desafio anti-robo (ADR-0034
 *                      emenda 1) nao confirmou uma pessoa. Nada foi gravado, e
 *                      a pagina volta preenchida dizendo o que fazer.
 *   fora-do-ar         5xx, tempo limite ou falha de rede: o recado não saiu.
 */
import type { Resultado } from './resultado.ts';

export interface Recibo {
  reference: string;
  created_at: string;
}

export type EnvioDoFormulario =
  | { estado: 'enviado'; referencia: string }
  | { estado: 'invalido'; erros: Map<string, string>; mensagemGeral: string | null }
  | { estado: 'muitas-tentativas'; esperaSegundos: number | null }
  | { estado: 'nao-confirmado' }
  | { estado: 'fora-do-ar' };

/** Mensagem legível para um `code` de validação quando o contrato não trouxe `message`. */
function mensagemDoCodigo(code: string): string {
  if (code.endsWith('_required') || code === 'required') return 'Preencha este campo.';
  if (code.includes('format') || code.includes('invalid')) return 'Confira o formato deste campo.';
  if (code.includes('max') || code.includes('long')) return 'Texto longo demais.';
  return 'Confira este campo.';
}

export function reduzirEnvio(r: Resultado<Recibo>): EnvioDoFormulario {
  if (r.tipo === 'ok') return { estado: 'enviado', referencia: r.dados.reference };
  if (r.tipo === 'falha') return { estado: 'fora-do-ar' };

  if (r.status === 429) return { estado: 'muitas-tentativas', esperaSegundos: r.esperaSegundos };

  // Pelo TIPO, e nao so pelo status: outro 403 (que estas operacoes nao
  // declaram) e defeito, e cai em `fora-do-ar` como qualquer resposta inesperada.
  if (r.slug === 'captcha-rejected') return { estado: 'nao-confirmado' };

  if (r.status === 400) {
    const erros = new Map<string, string>();
    for (const e of r.problema?.errors ?? []) {
      if (!erros.has(e.field)) erros.set(e.field, e.message ?? mensagemDoCodigo(e.code));
    }
    const mensagemGeral = erros.size === 0 ? (r.problema?.detail ?? 'Confira os campos e tente de novo.') : null;
    return { estado: 'invalido', erros, mensagemGeral };
  }

  return { estado: 'fora-do-ar' };
}
