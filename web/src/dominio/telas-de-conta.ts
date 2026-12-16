import type { Resultado } from './resultado.ts';

type Comum =
  | { tela: 'expirado'; http: 400 | 410 }
  | { tela: 'espere'; http: 429; esperaSegundos: number | null }
  | { tela: 'fora-do-ar'; http: 503 }
  | { tela: 'erro'; http: number; correlationId: string | null };

function comum(r: Extract<Resultado<unknown>, { tipo: 'problema' }>): Comum {
  switch (r.slug) {
    case 'verification-token-expired':
      return { tela: 'expirado', http: 410 };
    case 'rate-limited':
      return { tela: 'espere', http: 429, esperaSegundos: r.esperaSegundos };
    case 'internal':
      return { tela: 'fora-do-ar', http: 503 };
    default:
      return { tela: 'erro', http: r.status >= 400 && r.status < 600 ? r.status : 502, correlationId: r.problema?.correlation_id ?? null };
  }
}

export type TelaDoEmail =
  | { tela: 'confirmar'; http: 200 }
  | { tela: 'confirmado'; http: 200 }
  | { tela: 'nao-confirmou'; http: 503 }
  | Comum;

/**
 * Para onde a pagina manda o navegador (303) depois de confirmar o e-mail: um
 * GET, sem o token. Recarregar a tela de sucesso repete este GET, e nao o POST
 * que reenviava um token ja gasto e mostrava "este link expirou" a quem tinha
 * acabado de confirmar. E a mesma regra do `DEPOIS_DE_SALVAR`.
 */
export const DEPOIS_DE_CONFIRMAR = '/verificar-email?feito=1';

/**
 * GET da pagina. `feito=1`, e so ele, desenha a tela de sucesso, sem chamar a
 * API; qualquer outra consulta abre a tela que pede a confirmacao. Como na
 * senha, a tela de sucesso so informa: nao tem acao e nao diz de quem e a
 * conta.
 */
export function telaAoAbrirVerificacao(consulta: URLSearchParams): TelaDoEmail {
  const feito = consulta.getAll('feito');
  if (feito.length === 1 && feito[0] === '1') return { tela: 'confirmado', http: 200 };
  return { tela: 'confirmar', http: 200 };
}

/** POST /v1/auth/email-verification/confirm (confirmEmailVerification). */
export function telaAoConfirmarEmail(r: Resultado<unknown>): TelaDoEmail {
  if (r.tipo === 'ok') return { tela: 'confirmado', http: 200 };
  if (r.tipo === 'falha') return { tela: 'nao-confirmou', http: 503 };
  if (r.slug === null && r.problema === null && r.status >= 500) return { tela: 'nao-confirmou', http: 503 };
  if (r.slug === 'validation-failed') return { tela: 'expirado', http: 400 };
  return comum(r);
}

/** Codigos de `errors[].code` do 422 `weak-password` e do 400 de senha (UX 23.7). */
export type CodigoDeSenha = 'too_short' | 'too_long' | 'blank' | 'similar_to_identity' | 'breached' | 'desconhecido';

export type TelaDaSenha =
  | { tela: 'formulario'; http: 200 }
  | { tela: 'formulario-com-erro'; http: 400 | 422; codigo: CodigoDeSenha }
  | { tela: 'nao-sabemos-se-salvou'; http: 503 }
  | { tela: 'nao-conferiu'; http: 503 }
  | { tela: 'alterada'; http: 200 }
  | Comum;

/** GET /v1/public/password-reset/{token} (checkPasswordResetToken). */
export function telaAoConferirLink(r: Resultado<unknown>): TelaDaSenha {
  if (r.tipo === 'ok') return { tela: 'formulario', http: 200 };
  if (r.tipo === 'falha') return { tela: 'nao-conferiu', http: 503 };
  if (r.slug === null && r.problema === null && r.status >= 500) return { tela: 'nao-conferiu', http: 503 };
  return comum(r);
}

const CODIGOS: readonly CodigoDeSenha[] = ['too_short', 'too_long', 'blank', 'similar_to_identity', 'breached'];

function codigoDaSenha(erros: unknown): CodigoDeSenha {
  if (!Array.isArray(erros)) return 'desconhecido';
  // `: unknown` e o ponto: `Array.isArray` estreita para `any[]`, e sem a
  // anotacao este `find` entrega `any` -- que atravessa as duas conferencias
  // abaixo sem o compilador ter nada a dizer.
  const doCampo: unknown = erros.find((e) => e && typeof e === 'object' && (e as { field?: unknown }).field === 'new_password')
    ?? erros.find((e) => e && typeof e === 'object' && typeof (e as { code?: unknown }).code === 'string');
  const codigo = (doCampo as { code?: unknown } | undefined)?.code;
  return typeof codigo === 'string' && (CODIGOS as readonly string[]).includes(codigo) ? (codigo as CodigoDeSenha) : 'desconhecido';
}

/**
 * Para onde a pagina manda o navegador (303) depois de salvar: um GET, sem o
 * token. Recarregar a tela de sucesso repete este GET, e nao o POST que
 * reenviava a senha com um link ja usado e mostrava "este link expirou" a quem
 * tinha acabado de trocar a senha.
 */
export const DEPOIS_DE_SALVAR = '/redefinir-senha?feito=1';

/**
 * GET sem token. `feito=1`, e so ele, desenha a tela de sucesso, sem chamar a
 * API. Qualquer pessoa pode abrir esse endereco: a tela so informa, nao tem
 * formulario nem acao, e nao diz de quem e a conta. Provar que houve mesmo um
 * salvamento pediria cookie ou segredo, que o ADR-0028 nao da a este servico.
 */
export function telaSemToken(consulta: URLSearchParams): TelaDaSenha {
  const feito = consulta.getAll('feito');
  if (feito.length === 1 && feito[0] === '1') return { tela: 'alterada', http: 200 };
  return { tela: 'expirado', http: 400 };
}

/**
 * POST /v1/auth/password-reset/confirm (confirmPasswordReset).
 *
 * Esta chamada GRAVA. Quando a resposta nao chega (tempo esgotado, conexao
 * caida) ou chega um 5xx sem o corpo do contrato, o pedido pode ter sido
 * atendido: a tela diz que nao sabe se salvou. Ela nunca afirma que a senha
 * nao mudou, e nao oferece reenviar o mesmo link, que a essa altura pode ja
 * ter sido usado. Quando a API RESPONDE recusando, a tela e a da recusa.
 */
export function telaAoSalvarSenha(r: Resultado<unknown>): TelaDaSenha {
  if (r.tipo === 'ok') return { tela: 'alterada', http: 200 };
  if (r.tipo === 'falha') return { tela: 'nao-sabemos-se-salvou', http: 503 };
  if (r.slug === null && r.problema === null && r.status >= 500) return { tela: 'nao-sabemos-se-salvou', http: 503 };
  if (r.slug === 'weak-password') return { tela: 'formulario-com-erro', http: 422, codigo: codigoDaSenha(r.problema?.errors) };
  if (r.slug === 'validation-failed') {
    const erros = r.problema?.errors;
    const doToken = Array.isArray(erros) && erros.some((e) => e?.field === 'token');
    if (doToken) return { tela: 'expirado', http: 400 };
    return { tela: 'formulario-com-erro', http: 400, codigo: codigoDaSenha(erros) };
  }
  return comum(r);
}
