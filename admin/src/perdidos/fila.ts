import type { Esquemas } from '../api/cliente.ts';
import type { TipoDeSelo } from '../componentes/basicos.tsx';

export type Caso = Esquemas['AdminLostCase'];
export type Achado = Esquemas['AdminFoundReport'];
export type Estado = Esquemas['AdminLostAndFoundState'];
export type Desfecho = NonNullable<Esquemas['AdminLostCaseClosureInput']['outcome']>;

/** As duas listas da tela, escolhidas pelo seletor "Tipo". */
export type Tipo = 'perdidos' | 'achados';

export const TIPOS: readonly Tipo[] = ['perdidos', 'achados'];

export const ROTULO_DO_TIPO = {
  perdidos: 'Casos de pet perdido',
  achados: 'Avisos de achado',
} as const satisfies Record<Tipo, string>;

/** As abas, na ordem em que a equipe trabalha. */
export const ABAS: readonly Estado[] = ['open', 'closed'];

export const ROTULO_DA_ABA = {
  open: 'No ar',
  closed: 'Encerrados',
} as const satisfies Record<Estado, string>;

export const VAZIO = {
  perdidos: { open: 'Nenhum caso de pet perdido no ar.', closed: 'Nenhum caso encerrado.' },
  achados: { open: 'Nenhum aviso de achado no ar.', closed: 'Nenhum aviso encerrado.' },
} as const satisfies Record<Tipo, Record<Estado, string>>;

export const ROTULO_DA_ESPECIE = {
  dog: 'Cachorro',
  cat: 'Gato',
  other: 'Outro',
} as const satisfies Record<Esquemas['Species'], string>;

/** A situacao do caso, nas palavras do app. */
export const ROTULO_DO_STATUS_DO_CASO = {
  open: 'Perdido',
  closed_reunited: 'Encontrado',
  closed_not_found: 'Encerrado sem encontrar',
  closed_false_alarm: 'Alarme falso',
} as const satisfies Record<Caso['status'], string>;

export const SELO_DO_STATUS_DO_CASO = {
  open: 'ativo',
  closed_reunited: 'publicado',
  closed_not_found: 'inativo',
  closed_false_alarm: 'retirado',
} as const satisfies Record<Caso['status'], TipoDeSelo>;

export const ROTULO_DO_STATUS_DO_ACHADO = {
  open: 'No ar',
  matched: 'Ligado a um caso',
  closed: 'Encerrado',
} as const satisfies Record<Achado['status'], string>;

export const SELO_DO_STATUS_DO_ACHADO = {
  open: 'ativo',
  matched: 'ativo',
  closed: 'retirado',
} as const satisfies Record<Achado['status'], TipoDeSelo>;

export const ROTULO_DA_ORIGEM = {
  tag_scan: 'Plaquinha lida',
  stray_report: 'Achado avulso',
} as const satisfies Record<Achado['origin'], string>;

/** Os tres desfechos do tutor, com o padrao da equipe primeiro. */
export const DESFECHOS: readonly Desfecho[] = ['false_alarm', 'not_found', 'reunited'];

export const ROTULO_DO_DESFECHO = {
  false_alarm: 'Alarme falso (não devia estar no ar)',
  not_found: 'Encerrado sem encontrar',
  reunited: 'Encontrado',
} as const satisfies Record<Desfecho, string>;

/** O teto do motivo: o MESMO numero do contrato. */
export const LIMITE_DO_MOTIVO = 500;
/** O piso. Tres simbolos nao e justificativa: e "nao e vazio". */
export const MINIMO_DO_MOTIVO = 3;

export const AJUDA_DO_MOTIVO =
  'Fica só na trilha, para quem auditar depois. O tutor não lê este motivo, e ninguém é avisado.';

export function erroDoMotivo(valor: string): string | undefined {
  const limpo = valor.trim();
  if (limpo.length < MINIMO_DO_MOTIVO) return 'Escreva o motivo do encerramento.';
  if (limpo.length > LIMITE_DO_MOTIVO) {
    return `O motivo tem no máximo ${LIMITE_DO_MOTIVO} caracteres.`;
  }
  return undefined;
}

/** O que o servidor recebe em `q`: so a partir de dois simbolos, como o contrato pede. */
export function termoParaOServidor(busca: string): string | undefined {
  const limpo = busca.trim();
  return limpo.length < 2 ? undefined : limpo;
}

/** O apelido como a tela o escreve, ou a ausencia dele. */
export function apelido(valor: string | null | undefined, semApelido: string): string {
  return valor ? `@${valor}` : semApelido;
}

/** O pet do caso numa linha. */
export function petDoCaso(caso: Caso): string {
  return `${caso.pet.name} · ${ROTULO_DA_ESPECIE[caso.pet.species]}`;
}

/** O que identifica o aviso: o pet da plaquinha, ou a especie declarada. */
export function petDoAchado(achado: Achado): string {
  if (achado.pet) return `${achado.pet.name} · ${ROTULO_DA_ESPECIE[achado.pet.species]}`;
  const especie = achado.species ? ROTULO_DA_ESPECIE[achado.species] : 'Animal';
  return achado.size ? `${especie} · porte ${achado.size}` : especie;
}

/** O caso ainda esta no ar? So entao a equipe encerra. */
export function casoNoAr(caso: Caso): boolean {
  return caso.status === 'open';
}

export function achadoNoAr(achado: Achado): boolean {
  return achado.status !== 'closed';
}

export function mensagemDaFalha(status: number | undefined): string {
  if (status === 400) return 'Confira o motivo e tente de novo.';
  if (status === 404) return 'Não encontramos mais este item. Recarregue a lista.';
  if (status === 429) return 'Muitas escritas em pouco tempo. Tente de novo em alguns minutos.';
  return 'Não conseguimos falar com o servidor. Confira a internet e tente de novo.';
}
