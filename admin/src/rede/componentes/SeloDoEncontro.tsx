import { SeloDeStatus, type TomDoSelo } from '../../componentes/pagina.tsx';
import { SELOS, seloDoEncontro, type Selo } from '../dominio/lista.ts';
import type { Encontro } from '../dominio/tipos.ts';

/**
 * O tom de cada estado no visual de 19/12/2026 (handoff do backoffice, tela
 * Rede): verde para o que esta no ar agora, manteiga para o agendado, goiaba
 * para o cancelado e cinza para rascunho, encerrado e removido.
 *
 * O RASCUNHO usava o par de `warning` (15/11/2026, ADR-0027 item 25) para puxar
 * o olho na lista. O handoff aprovado em 19/12/2026 o poe em cinza, e o
 * manteiga passa a ser do Agendado: quem procura rascunho usa o filtro
 * Rascunhos, que continua logo depois de Todos.
 */
const TOM: Record<Selo, TomDoSelo> = {
  rascunho: 'cinza',
  agendado: 'manteiga',
  agora: 'verde',
  encerrado: 'cinza',
  cancelado: 'goiaba',
  removido: 'cinza',
};

/**
 * AGENDADO, ACONTECENDO AGORA e ENCERRADO sao os textos do app (UX 29.5).
 * RASCUNHO (15/11/2026, ADR-0027 item 25) **nao tem texto no app**, e nao
 * poderia ter: o rascunho nunca chega la. Ele existe so nesta tela. O texto e o
 * sinal; a cor so reforca.
 */
export function SeloDoEncontro({ encontro }: { encontro: Pick<Encontro, 'publication_status' | 'timing'> }) {
  const tipo = seloDoEncontro(encontro);
  return <SeloDeStatus tom={TOM[tipo]}>{SELOS[tipo]}</SeloDeStatus>;
}
