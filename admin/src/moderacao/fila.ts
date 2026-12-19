import { useCallback } from 'react';

import type { ClienteDaApi, Esquemas } from '../api/cliente.ts';
import type { TipoDeSelo } from '../componentes/basicos.tsx';
import { usePendentesDaFila } from '../componentes/casca-de-fila.tsx';

export type Item = Esquemas['AdminModerationItem'];
export type Origem = Esquemas['ModerationOrigin'];
export type EstadoDaFila = Esquemas['ModerationQueueState'];
export type Decisao = Esquemas['ModerationResolution'];
export type Artefato = Esquemas['ModerationProfileArtifact'];

/** As abas, na ordem em que o operador trabalha. */
export const ABAS: readonly EstadoDaFila[] = ['open', 'resolved'];

export const ROTULO_DA_ABA = {
  open: 'Na fila',
  resolved: 'Decididas',
} as const satisfies Record<EstadoDaFila, string>;

export const VAZIO_DA_ABA = {
  open: 'Nenhuma denúncia esperando decisão.',
  resolved: 'Nenhuma denúncia decidida ainda.',
} as const satisfies Record<EstadoDaFila, string>;

/** O rotulo da origem. */
export const ROTULO_DA_ORIGEM = {
  review: 'Avaliação',
  conversation: 'Conversa',
  profile: 'Perfil',
  photo: 'Foto',
  publication: 'Publicação',
} as const satisfies Record<Origem, string>;

export const ROTULO_DA_DECISAO = {
  content_removed: 'Conteúdo removido',
  dismissed: 'Denúncia descartada',
} as const satisfies Record<Decisao, string>;

export const SELO_DA_DECISAO = {
  content_removed: 'retirado',
  dismissed: 'inativo',
} as const satisfies Record<Decisao, TipoDeSelo>;

/**
 * Os motivos das CINCO origens. O contrato entrega `reason` como cadeia livre
 * (cada origem tem a sua lista fechada no banco), entao nada aqui e conferido
 * pelo compilador: faltar um motivo faz a tela mostrar o codigo em ingles.
 * Faltavam os dez das origens `profile`, `photo` e `publication`
 * (`profile_reports`, `photo_reports` e `publication_reports`, migracao
 * `20261018000032`), que o app passou a enviar. Os rotulos novos sao os que a
 * pessoa escolheu no app (`app/lib/api/modelos_seguranca.dart`), para quem
 * modera ler o mesmo que quem denunciou leu; so `i_am_in_it`, que no app esta
 * na primeira pessoa, passa para a terceira.
 */
const MOTIVOS: Record<string, string> = {
  spam: 'Spam',
  offensive: 'Ofensivo',
  false_information: 'Informação falsa',
  not_about_this_place: 'Não é sobre este lugar',
  extortion: 'Extorsão',
  harassment: 'Assédio',
  impersonation: 'Falsa identidade',
  pet_ransom_scam: 'Golpe ou cobrança para devolver um pet',
  minor_suspected: 'Parece ser menor de 16 anos',
  nudity_or_sexual: 'Nudez ou conteúdo sexual',
  child_at_risk: 'Criança em situação de risco',
  animal_violence: 'Violência ou maus-tratos a animal',
  i_am_in_it: 'Aparece na foto e não autorizou',
  offensive_or_discriminatory: 'Ofensa ou discriminação',
  scam_or_animal_sale: 'Golpe, cobrança ou venda de animal',
  false_lost_pet_info: 'Informação falsa sobre um pet perdido',
  spam_or_repetition: 'Propaganda ou repetição',
  other: 'Outro',
};

/**
 * **O ARTEFATO do perfil que sai do ar**, um de cada vez (decisao do cliente
 * de 19/12/2026). As cinco origens se decidem; so no perfil a remocao pede
 * QUAL parte sai, e nunca a conta. A ordem e a de quem le o perfil: nome,
 * apelido, foto.
 */
export const ARTEFATOS: readonly Artefato[] = ['display_name', 'handle', 'photo'];

export const ROTULO_DO_ARTEFATO = {
  display_name: 'Nome de exibição',
  handle: 'Apelido (@)',
  photo: 'Foto do perfil',
} as const satisfies Record<Artefato, string>;

export const AJUDA_DO_ARTEFATO = {
  display_name: 'O nome fica em branco, e o app pede um nome novo à pessoa.',
  handle: 'O apelido fica reservado e não volta a ser usado. O perfil público sai do ar até a pessoa escolher outro.',
  photo: 'A foto sai de todas as telas, e a pessoa pode enviar outra.',
} as const satisfies Record<Artefato, string>;

/** O artefato que a foto do perfil oferece so existe quando ha foto. */
export function artefatoDisponivel(item: Item, artefato: Artefato): boolean {
  return artefato !== 'photo' || Boolean(item.photo_url);
}

export function rotuloDoMotivo(valor: string): string {
  return MOTIVOS[valor] ?? valor;
}

/** O teto do motivo da decisao: o MESMO numero do `CHECK` do banco. */
export const LIMITE_DO_MOTIVO = 500;
/** O piso. Tres simbolos nao e justificativa: e "nao e vazio". */
export const MINIMO_DO_MOTIVO = 3;

export const AJUDA_DO_MOTIVO =
  'Quem vai ler isto é quem auditar depois e o próximo moderador — não quem denunciou e não ' +
  'quem foi denunciado. Ninguém é avisado.';

export function erroDoMotivo(valor: string): string | undefined {
  const limpo = valor.trim();
  if (limpo.length < MINIMO_DO_MOTIVO) return 'Escreva o motivo da decisão.';
  if (limpo.length > LIMITE_DO_MOTIVO) {
    return `O motivo tem no máximo ${LIMITE_DO_MOTIVO} caracteres.`;
  }
  return undefined;
}

/** O SINAL DE REPETICAO numa linha -- o que separa briga de problema real. */
export function repeticaoDe(item: Item): string {
  const pessoas = item.report_count === 1 ? '1 denúncia' : `${item.report_count} denúncias`;
  return item.repeat_total > item.report_count
    ? `${pessoas} · ${item.repeat_total} no total`
    : pessoas;
}

/** Esta linha merece destaque? */
export const DENUNCIANTES_PARA_DESTAQUE = 3;

export function eInsistente(item: Item): boolean {
  return item.report_count >= DENUNCIANTES_PARA_DESTAQUE;
}

/**
 * O CONTEUDO DENUNCIADO, como a tela o escreve -- ou a explicacao de por que ele
 * nao esta ali.
 */
export function conteudoDo(item: Item): { texto: string; ausente: boolean } {
  // Na origem `photo` o `content` e a CHAVE da imagem no armazenamento, e nao
  // texto publicado: citada entre aspas, ela parecia o que a pessoa escreveu.
  // A foto em si sai por `photo_url`, desenhada ao lado.
  if (item.origin === 'photo') {
    return item.photo_url
      ? { texto: 'Foto denunciada. Abra para ver em tamanho maior.', ausente: true }
      : { texto: 'A foto denunciada não está mais disponível.', ausente: true };
  }
  if (item.content) return { texto: item.content, ausente: false };
  if (item.origin === 'profile' || item.origin === 'publication') {
    return { texto: 'O conteúdo denunciado não está mais disponível.', ausente: true };
  }
  if (item.origin === 'conversation') {
    return {
      texto:
        'A conversa é privada entre as duas pessoas e não é mostrada aqui. Decida pelo motivo e ' +
        'pelo relato de quem denunciou.',
      ausente: true,
    };
  }
  return { texto: 'Avaliação sem texto: só a nota.', ausente: true };
}

/** A nota em estrelas, quando o alvo tem nota. */
export function notaDe(item: Item): string {
  return item.rating === null || item.rating === undefined ? '—' : `${item.rating}★`;
}

/** A CONTAGEM DO AVISO do item do menu. */
export function useDenunciasPendentes(api: ClienteDaApi, versao = 0): number | undefined {
  const buscar = useCallback(
    async (sinal: AbortSignal) => {
      const { data } = await api.GET('/admin/moderation/reports', {
        params: { query: { state: 'open', page: 1, limit: 1 } },
        signal: sinal,
      });
      return data?.pending_total;
    },
    [api],
  );
  return usePendentesDaFila(buscar, versao);
}
