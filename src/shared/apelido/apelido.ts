import { problemas, type AppError } from '../http/errors.js';

/** A forma do apelido: **5 a 20**, minúsculas latinas, dígitos e hífen. */
export const FORMA_DO_APELIDO = /^[a-z0-9][a-z0-9-]{3,18}[a-z0-9]$/;

/** O piso da faixa, para a mensagem dizer o número e não uma aproximação. */
export const MINIMO_DO_APELIDO = 5;

/** O teto da faixa. Do normalizado — que é idêntico ao digitado, ver o topo. */
export const MAXIMO_DO_APELIDO = 20;

const PARECIDOS: ReadonlyMap<string, string> = new Map([
  ['0', 'o'],
  ['1', 'l'],
  ['i', 'l'],
  ['5', 's'],
  ['3', 'e'],
]);

/** As palavras reservadas do plano 4-C.6, refeitas para o piso de 5. */
export const RESERVADAS: readonly string[] = [
  'public',
  'media',
  'static',
  'assets',
  'health',
  'cartaz',
  'login',
  'entrar',
  'conta',
  'perfil',
  'perto',
  'achado',
  'perdido',
  'plaquinha',
  'evento',
  'eventos',
  'diretorio',
  'busca',
  'termos',
  'privacidade',
  'sobre',
  'bichu',
  'oficial',
  'equipe',
  'suporte',
  'atendimento',
  'ajuda',
  'moderacao',
  'moderador',
  'seguranca',
  'admin',
  'administrador',
  'sistema',
  'contato',
  'noreply',
  'no-reply',
  'verificado',
  'validado',
  'premium',
  'premio',
  'recompensa',
  'sorteio',
  'ganhador',
  'pagamento',
  'cobranca',
  'false',
  'teste',
  'usuario',
  'anonimo',
  'deleted',
  'excluido',
  'undefined',
];

const CONTIDA_PROIBIDA = 'bichu';

const CAMPO = 'handle';

/** O apelido normalizado: minúsculo e aparado, e nada mais. */
export function normalizarApelido(bruto: string): string {
  return bruto.trim().toLowerCase();
}

/** O **esqueleto** de um apelido: sem hífen e com os parecidos colapsados. */
export function esqueletoDoApelido(bruto: string): string {
  const semHifen = normalizarApelido(bruto).replaceAll('-', '');
  let saida = '';
  for (const caractere of semHifen) {
    saida += PARECIDOS.get(caractere) ?? caractere;
  }
  return saida;
}

/**
 * POR QUE o apelido cai numa reserva, ou `undefined` quando não cai.
 *
 * Cliente, 23/12/2026: *"melhorar a mensagem de erro do apelido, com o motivo
 * real"*. Até aqui as duas reservas davam a mesma frase. Agora cada uma diz o
 * que é: `contem_bichu` traz o TRECHO do que foi digitado que caiu na regra
 * (`b1chu`, `bi-chu`), e `reservada` traz a palavra da lista e se o digitado é
 * ela mesma ou um parecido (`5uporte`).
 */
export type MotivoDaReserva =
  | { readonly tipo: 'contem_bichu'; readonly trecho: string }
  | { readonly tipo: 'reservada'; readonly palavra: string; readonly igual: boolean };

/** O trecho do digitado que corresponde a `alvo` no esqueleto, ou `undefined`. */
function trechoNoEsqueleto(normalizado: string, alvo: string): string | undefined {
  const origem: number[] = [];
  let esqueleto = '';
  for (let i = 0; i < normalizado.length; i += 1) {
    const caractere = normalizado.charAt(i);
    if (caractere === '-') continue;
    esqueleto += PARECIDOS.get(caractere) ?? caractere;
    origem.push(i);
  }
  const inicio = esqueleto.indexOf(alvo);
  if (inicio < 0) return undefined;
  const primeiro = origem[inicio] ?? 0;
  const ultimo = origem[inicio + alvo.length - 1] ?? normalizado.length - 1;
  return normalizado.slice(primeiro, ultimo + 1);
}

export function motivoDaReserva(bruto: string): MotivoDaReserva | undefined {
  const normalizado = normalizarApelido(bruto);
  const trecho = trechoNoEsqueleto(normalizado, esqueletoDoApelido(CONTIDA_PROIBIDA));
  if (trecho !== undefined) return { tipo: 'contem_bichu', trecho };

  const esqueleto = esqueletoDoApelido(normalizado);
  const palavra =
    RESERVADAS.find((p) => p === normalizado) ??
    RESERVADAS.find((p) => esqueletoDoApelido(p) === esqueleto);
  if (palavra === undefined) return undefined;
  return { tipo: 'reservada', palavra, igual: palavra === normalizado };
}

/** `true` quando o apelido cai numa palavra reservada. */
export function apelidoEhReservado(bruto: string): boolean {
  return motivoDaReserva(bruto) !== undefined;
}

/**
 * Os textos de cada motivo, num lugar só. **Os mesmos de
 * `app/lib/formato/apelido.dart`**: o app mostra a frase do servidor quando ela
 * vem e a dele quando confere antes de enviar, e as duas têm de dizer o mesmo.
 */
export const TEXTOS_DO_APELIDO = {
  obrigatorio: 'Escolha um apelido.',
  curto: `Use no mínimo ${String(MINIMO_DO_APELIDO)} caracteres no apelido.`,
  longo: `Use no máximo ${String(MAXIMO_DO_APELIDO)} caracteres no apelido.`,
  espaco: 'Apelido não aceita espaço. Para separar palavras, use hífen.',
  ponto: 'Apelido não aceita ponto. Para separar palavras, use hífen.',
  sublinhado: 'Apelido não aceita sublinhado (_). Para separar palavras, use hífen.',
  arroba: 'Não precisa do @: escreva só o apelido.',
  acento: 'Sem acento nem ç: use letras de a a z.',
  maiuscula: 'Use só letras minúsculas no apelido.',
  outroCaractere: (caractere: string): string =>
    `Apelido não aceita “${caractere}”. Use letras de a a z, números e hífen.`,
  hifenNaPonta: 'O hífen não pode ficar no começo nem no fim.',
  forma: `De ${String(MINIMO_DO_APELIDO)} a ${String(MAXIMO_DO_APELIDO)} caracteres: letras minúsculas, números e hífen.`,
  contemBichu: 'Apelidos com “bichu” são reservados à equipe do Bichu.',
  contemBichuEscritoDiferente: (trecho: string): string =>
    `Apelidos com “bichu”, mesmo escrito como “${trecho}”, são reservados à equipe do Bichu.`,
  reservada: (palavra: string): string =>
    `“${palavra}” é uma palavra reservada do Bichu. Escolha outro apelido.`,
  parecidaComReservada: (palavra: string): string =>
    `Parecido demais com “${palavra}”, uma palavra reservada do Bichu. Escolha outro apelido.`,
  dePessoa: (apelido: string): string => `@${apelido} já é de outro usuário.`,
  dePet: (apelido: string): string => `@${apelido} já é o apelido de um pet no Bichu.`,
  seuAnterior: (apelido: string): string =>
    `@${apelido} foi o seu apelido anterior e fica guardado: não dá para voltar a ele.`,
  guardado: (apelido: string): string =>
    `@${apelido} já foi usado no Bichu e continua guardado.`,
  emUso: (apelido: string): string => `@${apelido} já está em uso. Escolha outro.`,
  parecido:
    'Parecido demais com um apelido que já existe. No apelido, o hífen não conta, e ' +
    '“0” e “o”, “1”, “i” e “l”, “5” e “s”, “3” e “e” contam como a mesma letra.',
  parecidoComSeuAnterior:
    'Parecido demais com o seu apelido anterior, que fica guardado. No apelido, o hífen ' +
    'não conta, e “0” e “o”, “1”, “i” e “l”, “5” e “s”, “3” e “e” contam como a mesma letra.',
} as const;

const ACENTUADAS = 'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ';

/** A frase de um caractere que o apelido não aceita. */
export function textoDoCaractereRecusado(caractere: string): string {
  if (/\s/.test(caractere)) return TEXTOS_DO_APELIDO.espaco;
  if (caractere === '.') return TEXTOS_DO_APELIDO.ponto;
  if (caractere === '_') return TEXTOS_DO_APELIDO.sublinhado;
  if (caractere === '@') return TEXTOS_DO_APELIDO.arroba;
  if (ACENTUADAS.includes(caractere.toLowerCase())) return TEXTOS_DO_APELIDO.acento;
  if (/^[A-Z]$/.test(caractere)) return TEXTOS_DO_APELIDO.maiuscula;
  return TEXTOS_DO_APELIDO.outroCaractere(caractere);
}

/** Um campo recusado, na forma do `errors[]` do contrato. */
export interface RecusaDoCampo {
  readonly field: string;
  readonly code: string;
  readonly message: string;
}

/**
 * O motivo de FORMA, conferido sobre `valor` como ele está (sem normalizar), ou
 * `undefined` quando a forma passa.
 *
 * Primeiro o caractere que não cabe, depois o tamanho, depois o hífen na ponta:
 * trocar o tamanho não resolve um ponto, então o ponto vem antes. **A regra é a
 * mesma de sempre** (`FORMA_DO_APELIDO`); só a frase diz qual parte reprovou.
 */
export function motivoDeFormato(valor: string): RecusaDoCampo | undefined {
  if (FORMA_DO_APELIDO.test(valor)) return undefined;

  for (const caractere of valor) {
    if (!/[a-z0-9-]/.test(caractere)) {
      return { field: CAMPO, code: 'format', message: textoDoCaractereRecusado(caractere) };
    }
  }
  if (valor.length < MINIMO_DO_APELIDO) {
    return { field: CAMPO, code: 'too_short', message: TEXTOS_DO_APELIDO.curto };
  }
  if (valor.length > MAXIMO_DO_APELIDO) {
    return { field: CAMPO, code: 'too_long', message: TEXTOS_DO_APELIDO.longo };
  }
  if (valor.startsWith('-') || valor.endsWith('-')) {
    return { field: CAMPO, code: 'format', message: TEXTOS_DO_APELIDO.hifenNaPonta };
  }
  return { field: CAMPO, code: 'format', message: TEXTOS_DO_APELIDO.forma };
}

/** A recusa de reserva, com o código e a frase de cada motivo. */
export function recusaDeReserva(motivo: MotivoDaReserva): RecusaDoCampo {
  if (motivo.tipo === 'contem_bichu') {
    return {
      field: CAMPO,
      code: 'contains_bichu',
      message:
        motivo.trecho === CONTIDA_PROIBIDA
          ? TEXTOS_DO_APELIDO.contemBichu
          : TEXTOS_DO_APELIDO.contemBichuEscritoDiferente(motivo.trecho),
    };
  }
  return {
    field: CAMPO,
    code: 'reserved',
    message: motivo.igual
      ? TEXTOS_DO_APELIDO.reservada(motivo.palavra)
      : TEXTOS_DO_APELIDO.parecidaComReservada(motivo.palavra),
  };
}

/** Três sugestões derivadas do que a pessoa digitou. */
export function sugestoesDeApelido(bruto: string): readonly string[] {
  const base = normalizarApelido(bruto)
    .replace(/[^a-z0-9-]/g, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAXIMO_DO_APELIDO - 3);

  const semente = base.length > 0 ? base : 'pessoa';

  const sufixos = ['-bichu-1', '-01', '-oi'];
  const candidatas: string[] = [];
  for (const sufixo of sufixos) {
    let candidata = `${semente}${sufixo}`.slice(0, MAXIMO_DO_APELIDO);
    candidata = candidata.replace(/-+$/g, '');
    while (candidata.length < MINIMO_DO_APELIDO) candidata += '0';
    if (FORMA_DO_APELIDO.test(candidata) && !apelidoEhReservado(candidata)) {
      candidatas.push(candidata);
    }
  }

  for (const extra of ['-10', '-20', '-30', '-40', '-50']) {
    if (candidatas.length >= 3) break;
    let candidata = `${semente}${extra}`.slice(0, MAXIMO_DO_APELIDO).replace(/-+$/g, '');
    while (candidata.length < MINIMO_DO_APELIDO) candidata += '0';
    if (
      FORMA_DO_APELIDO.test(candidata) &&
      !apelidoEhReservado(candidata) &&
      !candidatas.includes(candidata)
    ) {
      candidatas.push(candidata);
    }
  }

  return candidatas.slice(0, 3);
}

/** Confere o apelido recebido e devolve o **normalizado**. */
export function verificarApelido(bruto: unknown): string {
  if (typeof bruto !== 'string' || bruto.trim().length === 0) {
    throw problemas.validacao([
      { field: CAMPO, code: 'required', message: TEXTOS_DO_APELIDO.obrigatorio },
    ]);
  }

  const apelido = normalizarApelido(bruto);

  const deFormato = motivoDeFormato(apelido);
  if (deFormato !== undefined) throw problemas.validacao([deFormato]);

  const reserva = motivoDaReserva(apelido);
  if (reserva !== undefined) throw problemas.validacao([recusaDeReserva(reserva)]);

  return apelido;
}

/**
 * O recusado pelo ESQUEMA do contrato (`Handle` tem `pattern`, `minLength` e
 * `maxLength`), com a frase do motivo real no lugar da frase em inglês do
 * validador. Só troca quando o valor é texto: campo ausente continua com a
 * recusa do esquema (`required`).
 */
export function recusaDoApelidoNoEsquema(valor: unknown): RecusaDoCampo | undefined {
  if (typeof valor !== 'string') return undefined;
  if (valor.trim().length === 0) {
    return { field: CAMPO, code: 'required', message: TEXTOS_DO_APELIDO.obrigatorio };
  }
  return motivoDeFormato(valor);
}

/** Quem ocupa o espaço de nomes no lugar do apelido pedido. */
export interface OcupanteDoApelido {
  readonly handle: string;
  readonly kind: string;
  readonly userId: string | null;
}

/** As duas restrições de `handles` que dizem "o apelido já está ocupado". */
const RESTRICOES_DE_OCUPADO = ['handles_pkey', 'handles_esqueleto_unico'] as const;

/** `true` quando o erro do Postgres é o apelido pedido colidindo com outro. */
export function ehApelidoOcupado(erro: unknown): boolean {
  const comCodigo = erro as { code?: string; constraint?: string; message?: string } | null;
  if (comCodigo?.code !== '23505') return false;
  const alvo = `${comCodigo.constraint ?? ''} ${comCodigo.message ?? ''}`;
  return RESTRICOES_DE_OCUPADO.some((nome) => alvo.includes(nome));
}

/**
 * A recusa de apelido OCUPADO, com o motivo real.
 *
 * Até 23/12/2026 a colisão nem virava recusa de campo: no cadastro ela saía
 * como "E-mail já cadastrado" e na edição do perfil como erro de servidor.
 *
 * - **igual** (`taken`): diz de que espécie é o ocupante: pessoa, pet, o
 *   apelido anterior de quem pede, ou um apelido que já foi usado e ficou
 *   guardado;
 * - **parecido** (`similar`): explica a regra do esqueleto e **não cita o
 *   apelido parecido**. Citar seria entregar um apelido que quem pede não
 *   sabia, e o perfil de pessoa só abre para quem sabe o apelido (política de
 *   privacidade, item 4.21; e não há rota de disponibilidade para não deixar
 *   varrer a base);
 * - palavra da lista (`reserved`), para quando o banco tem uma reservada que a
 *   lista daqui não conferiu antes.
 *
 * Nunca diz QUEM tem o apelido: nem nome nem conta.
 */
export function recusaDoApelidoOcupado(
  pedido: string,
  ocupante: OcupanteDoApelido | undefined,
  quemPede?: string,
): AppError {
  const recusar = (code: string, message: string): AppError =>
    problemas.validacao([{ field: CAMPO, code, message }]);

  if (ocupante === undefined) return recusar('taken', TEXTOS_DO_APELIDO.emUso(pedido));

  const existente = normalizarApelido(ocupante.handle);
  const seu = quemPede !== undefined && ocupante.userId === quemPede;

  if (ocupante.kind === 'reservado' && !seu && RESERVADAS.includes(existente)) {
    return recusar(
      'reserved',
      existente === pedido
        ? TEXTOS_DO_APELIDO.reservada(existente)
        : TEXTOS_DO_APELIDO.parecidaComReservada(existente),
    );
  }

  if (existente !== pedido) {
    return recusar(
      'similar',
      seu ? TEXTOS_DO_APELIDO.parecidoComSeuAnterior : TEXTOS_DO_APELIDO.parecido,
    );
  }

  if (seu) return recusar('taken', TEXTOS_DO_APELIDO.seuAnterior(pedido));
  if (ocupante.kind === 'pessoa') return recusar('taken', TEXTOS_DO_APELIDO.dePessoa(pedido));
  if (ocupante.kind === 'pet') return recusar('taken', TEXTOS_DO_APELIDO.dePet(pedido));
  return recusar('taken', TEXTOS_DO_APELIDO.guardado(pedido));
}
