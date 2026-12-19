import { dataEHora, hora } from './horario.ts';
import type { Encontro, FiltrosDaLista, OrdemDaLista } from './tipos.ts';

/**
 * QUEM CADASTROU (decisao do cliente de 19/12/2026): o evento proposto no app
 * aparecia misturado aos da equipe. `''` e "as duas", o padrao, e nao vai para
 * a consulta: o contrato nao da padrao ao filtro de proposito.
 */
export type Origem = NonNullable<Encontro['origin']>;

export const ORIGENS: Record<Origem, string> = {
  admin: 'Equipe',
  community: 'Comunidade',
};

export function ehOrigem(v: string | null): v is Origem {
  return v === 'admin' || v === 'community';
}

/** O complemento da frase de contagem: "da equipe", "da comunidade" ou nada. */
function daOrigem(origem: Origem | ''): string {
  return origem === '' ? '' : ` da ${ORIGENS[origem].toLowerCase()}`;
}

export type Filtro = 'todos' | 'rascunhos' | 'agendados' | 'agora' | 'encerrados' | 'cancelados';

/**
 * `rascunhos` vem logo depois de `Todos`, e a posicao e a decisao: ele e a fila
 * de aprovacao que o cliente pediu em 15/11/2026 (ADR-0027 item 25), e quem abre
 * a tela para aprovar nao deve ter de caçar o filtro no fim da fileira.
 */
export const FILTROS: Record<Filtro, string> = {
  todos: 'Todos',
  rascunhos: 'Rascunhos',
  agendados: 'Agendados',
  agora: 'Acontecendo agora',
  encerrados: 'Encerrados',
  cancelados: 'Cancelados',
};

export function ehFiltro(v: string | null): v is Filtro {
  return v !== null && v in FILTROS;
}

export function ehOrdem(v: string | null): v is OrdemDaLista {
  return v === 'agenda' || v === 'atualizado';
}

export function consultaDaLista(
  filtro: Filtro,
  q: string,
  ordem: OrdemDaLista,
  page: number,
  limit: number,
  origem: Origem | '' = '',
): FiltrosDaLista {
  const base: FiltrosDaLista = { sort: ordem, page, limit };
  const busca = q.trim();
  if (busca.length >= 2) base.q = busca.slice(0, 80);
  if (origem !== '') base.origin = origem;
  switch (filtro) {
    case 'rascunhos':
      // Sem `timing`: o rascunho vencido (data ja passada) e justamente o que
      // alguem precisa ver para decidir, e recortar por `upcoming` o esconderia.
      return { ...base, publication_status: 'draft' };
    case 'agendados':
      return { ...base, publication_status: 'published', timing: 'upcoming' };
    case 'agora':
      return { ...base, publication_status: 'published', timing: 'happening' };
    case 'encerrados':
      return { ...base, publication_status: 'published', timing: 'ended' };
    case 'cancelados':
      return { ...base, publication_status: 'cancelled' };
    case 'todos':
      return base;
  }
}

export type Selo = 'rascunho' | 'agendado' | 'agora' | 'encerrado' | 'cancelado' | 'removido';

export const SELOS: Record<Selo, string> = {
  rascunho: 'Rascunho',
  agendado: 'Agendado',
  agora: 'Acontecendo agora',
  encerrado: 'Encerrado',
  cancelado: 'Cancelado',
  removido: 'Removido',
};

export function seloDoEncontro(e: Pick<Encontro, 'publication_status' | 'timing'>): Selo {
  if (e.publication_status === 'removed') return 'removido';
  if (e.publication_status === 'cancelled') return 'cancelado';
  // ANTES do `timing`, de proposito: o rascunho e rascunho mesmo quando a data
  // dele ja passou. Cair em "Encerrado" diria que ele aconteceu, e ele nunca
  // esteve no app (15/11/2026).
  if (e.publication_status === 'draft') return 'rascunho';
  return e.timing === 'upcoming' ? 'agendado' : e.timing === 'happening' ? 'agora' : 'encerrado';
}

const plural = (n: number) => (n === 1 ? 'evento' : 'eventos');

export function textoDaContagem(carregados: number, total: number, filtro: Filtro, q: string, origem: Origem | '' = ''): string {
  if (carregados < total) return `Mostrando ${carregados} de ${total} ${plural(total)}`;
  let t = `${total} ${plural(total)}${daOrigem(origem)}`;
  if (q.trim()) t += ` com “${q.trim()}”`;
  if (filtro !== 'todos') t += ` em ${FILTROS[filtro]}`;
  return t;
}

export function textoSemResultado(filtro: Filtro, q: string, origem: Origem | '' = ''): { frase: string; limpar: string } {
  const busca = q.trim();
  const temF = filtro !== 'todos' || origem !== '';
  const evento = `Nenhum evento${daOrigem(origem)}`;
  const emStatus = filtro !== 'todos' ? ` em ${FILTROS[filtro]}` : '';
  if (busca && temF) return { frase: `${evento} com “${busca}”${emStatus}.`, limpar: 'Limpar busca e filtro' };
  if (temF) return { frase: `${evento}${emStatus}.`, limpar: 'Limpar filtro' };
  return { frase: `${evento} com “${busca}”.`, limpar: 'Limpar busca' };
}

/** O que o menu da linha oferece, pelo estado do encontro (25.5.2). */
export function acoesDoEncontro(e: Pick<Encontro, 'publication_status' | 'timing' | 'visibility'>) {
  const vivo = e.publication_status !== 'removed';
  return {
    editar: vivo,
    pedidos: vivo && e.visibility === 'private',
    // Publicar aparece SO em rascunho, e so enquanto o encontro nao terminou: o
    // servidor recusa rascunho vencido com `event_in_past`, e oferecer o botao
    // que vai recusar e prometer o que nao se cumpre.
    publicar: e.publication_status === 'draft' && e.timing !== 'ended',
    // Cancelar continua so para publicado: rascunho nao tem o que desmarcar, e
    // quem desiste dele usa Remover.
    cancelar: e.publication_status === 'published' && e.timing !== 'ended',
    remover: vivo,
  };
}

/**
 * Ate quando o encontro cancelado continua no app (decisao do cliente de 23/09 e
 * contrato): ate o fim previsto; sem fim declarado, ate 23:59:59 do dia do inicio,
 * no fuso do encontro.
 */
export function textosDoCancelamento(e: Pick<Encontro, 'starts_at' | 'ends_at' | 'time_zone'>): { corpo: string; sucesso: string } {
  const fuso = e.time_zone;
  const ate = e.ends_at
    ? `até o horário de fim, às ${hora(e.ends_at, fuso)} de ${dataEHora(e.ends_at, fuso).slice(0, 10)}`
    : `até o fim do dia ${dataEHora(e.starts_at, fuso).slice(0, 10)}`;
  const abertura = e.ends_at
    ? `O evento continua no app, marcado como cancelado, ${ate}.`
    : `O evento não tem horário de fim, então continua no app, marcado como cancelado, ${ate}.`;
  return {
    corpo: `${abertura} Não dá para desfazer: se ele for acontecer em outra data, crie um evento novo. Todos os administradores recebem aviso.`,
    sucesso: `Evento cancelado. O app mostra o aviso de cancelado ${ate}.`,
  };
}
