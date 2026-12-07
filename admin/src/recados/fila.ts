import { useCallback } from 'react';

import type { ClienteDaApi, Esquemas } from '../api/cliente.ts';
import { usePendentesDaFila } from '../componentes/casca-de-fila.tsx';
import { ATIVIDADES } from '../diretorio/dominio.ts';

export type Contato = Esquemas['AdminSiteContactMessage'];
export type Interesse = Esquemas['AdminEstablishmentInterest'];
export type SituacaoDoRecado = Esquemas['AdminSiteMessageStatus'];
export type MotivoDoContato = Esquemas['ContactReason'];

/** As duas abas de cima: qual formulário se está lendo. */
export type AbaDoRecado = 'contato' | 'estabelecimento';

export const ROTULO_DA_ABA_PRINCIPAL = {
  contato: 'Contato',
  estabelecimento: 'Estabelecimentos',
} as const satisfies Record<AbaDoRecado, string>;

/** As situações, na ordem em que a operadora trabalha. */
export const SITUACOES: readonly SituacaoDoRecado[] = ['open', 'attended'];

export const ROTULO_DA_SITUACAO = {
  open: 'Na fila',
  attended: 'Atendidos',
} as const satisfies Record<SituacaoDoRecado, string>;

export const VAZIO_DO_CONTATO = {
  open: 'Ninguém escreveu pelo site ainda.',
  attended: 'Nenhuma mensagem foi marcada como atendida.',
} as const satisfies Record<SituacaoDoRecado, string>;

export const VAZIO_DO_INTERESSE = {
  open: 'Nenhum negócio pediu para entrar ainda.',
  attended: 'Nenhum pedido foi marcado como atendido.',
} as const satisfies Record<SituacaoDoRecado, string>;

/**
 * Os oito motivos do contato, **palavra por palavra** como o cliente aprovou em
 * 28/11/2026. A lista é fechada no contrato (`ContactReason`); aqui só se dá o
 * rótulo que a operadora lê.
 */
export const ROTULO_DO_MOTIVO = {
  lost_pet: 'Perdi meu pet',
  found_pet: 'Achei um pet',
  collar_tag: 'Plaquinha da coleira',
  account_access: 'Conta e acesso',
  professional_interest: 'Sou profissional e quero entrar',
  report_something: 'Denunciar algo',
  privacy_data: 'Privacidade e meus dados',
  other: 'Outro assunto',
} as const satisfies Record<MotivoDoContato, string>;

/** O rótulo do tipo de negócio, reaproveitado do diretório. */
export function rotuloDoTipo(kind: Interesse['kind']): string {
  return ATIVIDADES[kind];
}

/** O endereço público do negócio, numa linha, com o canal nomeado. */
export function contatoPublico(interesse: Interesse): string {
  const { kind, value } = interesse.public_contact;
  return kind === 'instagram' ? `Instagram ${value}` : value;
}

/** O começo do texto, para a linha da tabela. */
export function previa(texto: string, teto = 120): string {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  return limpo.length <= teto ? limpo : `${limpo.slice(0, teto - 1)}…`;
}

/** A busca da tela de contato, sobre a PÁGINA JÁ CARREGADA. */
export function contatoCasaComABusca(contato: Contato, busca: string): boolean {
  if (busca === '') return true;
  const alvo = `${contato.name} ${contato.message} ${ROTULO_DO_MOTIVO[contato.reason]}`.toLowerCase();
  return alvo.includes(busca);
}

/** A busca da tela de interesse, sobre a PÁGINA JÁ CARREGADA. */
export function interesseCasaComABusca(interesse: Interesse, busca: string): boolean {
  if (busca === '') return true;
  const alvo =
    `${interesse.display_name} ${interesse.city} ${interesse.state} ${interesse.neighborhood ?? ''}`.toLowerCase();
  return alvo.includes(busca);
}

/**
 * A contagem do aviso do menu: quantos recados estão ABERTOS, somando os dois
 * formulários. `undefined` enquanto qualquer uma das duas chamadas não voltou.
 */
export function useRecadosPendentes(api: ClienteDaApi, versao = 0): number | undefined {
  const buscar = useCallback(
    async (sinal: AbortSignal) => {
      const [contatos, interesses] = await Promise.all([
        api.GET('/admin/site-contact-messages', {
          params: { query: { status: 'open', page: 1, limit: 1 } },
          signal: sinal,
        }),
        api.GET('/admin/site-establishment-interest', {
          params: { query: { status: 'open', page: 1, limit: 1 } },
          signal: sinal,
        }),
      ]);
      const umTotal = contatos.data?.pending_total;
      const outroTotal = interesses.data?.pending_total;
      if (umTotal === undefined || outroTotal === undefined) return undefined;
      return umTotal + outroTotal;
    },
    [api],
  );
  return usePendentesDaFila(buscar, versao);
}
