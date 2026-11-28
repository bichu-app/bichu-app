// Os blocos de DADO VIVO da pagina de comunidade (pedido do cliente de
// 28/11/2026). Dois foram pedidos no mesmo dia:
//
//   1. os 3 proximos encontros publicos e gratuitos (este arquivo, pronto);
//   2. os profissionais e estabelecimentos melhor avaliados (ver
//      `blocoDeCartoes` abaixo: a proxima frente so precisa do extrator).
//
// Por que os dois moram num arquivo so: o que eles compartilham nao e a forma
// do cartao, e sim a MAQUINA DE ESTADOS de um bloco que depende da API numa
// pagina que nao depende dela. A pagina de comunidade continua sendo
// institucional: se a agenda nao responder, o resto da pagina tem de sair
// inteiro, e o bloco tem de dizer a verdade sobre si mesmo em vez de afirmar
// que nao existe encontro nenhum.

import type { components } from '../api/generated/api.ts';
import type { Resultado } from './resultado.ts';
import {
  dataLonga,
  faixaDeHorario,
  linhaDoLugar,
  textoDaEntrada,
  type EncontroPublico,
} from './telas-do-encontro.ts';

export type PaginaDaAgenda = components['schemas']['NetworkEventPage'];
export type EncontroDaAgenda = components['schemas']['NetworkEventSummary'];

/**
 * TRES estados, e o terceiro e o que separa verdade de palpite.
 *
 * `vazio` e uma AFIRMACAO: a Rede nao tem encontro publico e gratuito nos
 * proximos dias. `indisponivel` e a ausencia de afirmacao: a agenda nao
 * respondeu, e ninguem sabe se tem ou nao. Juntar os dois num estado so faria
 * a pagina anunciar "nao ha encontro" cada vez que a API demorasse mais de
 * 2 s, que e o tempo limite de `chamar.ts`.
 */
export type BlocoDeCartoes<T> =
  | { bloco: 'cartoes'; cartoes: T[] }
  | { bloco: 'vazio' }
  | { bloco: 'indisponivel' };

/**
 * A maquina de estados, uma vez para qualquer bloco desta pagina.
 *
 * `extrair` recebe o corpo que a operacao devolveu e entrega os cartoes JA
 * prontos para a tela. Lista vazia depois do recorte e `vazio`, e nao
 * `cartoes` com zero itens: a pagina desenha texto diferente nos dois, e um
 * array vazio chegando ao `.map()` renderizaria um bloco com titulo e nada
 * embaixo.
 *
 * PARA A FRENTE DOS MELHOR AVALIADOS: e aqui que ela entra. Chame
 * `blocoDeCartoes(resposta, (p) => ...)` com o extrator do diretorio e a
 * pagina ja sabe desenhar os tres estados; nada deste arquivo muda.
 */
export function blocoDeCartoes<P, T>(r: Resultado<P>, extrair: (corpo: P) => T[]): BlocoDeCartoes<T> {
  if (r.tipo !== 'ok') return { bloco: 'indisponivel' };
  const cartoes = extrair(r.dados);
  return cartoes.length === 0 ? { bloco: 'vazio' } : { bloco: 'cartoes', cartoes };
}

/** Quantos encontros o bloco mostra. O pedido do cliente foi tres. */
export const QUANTOS_ENCONTROS = 3;

/**
 * O RECORTE DO PEDIDO, em parametros de `listNetworkEvents`.
 *
 * Lido no contrato em 28/11/2026, parametro por parametro:
 *
 * - `when=upcoming`: "a lista abre com o que ainda vai acontecer". E o default
 *   da operacao, e vai escrito do mesmo jeito -- parametro que o pedido do
 *   cliente nomeia nao fica por conta de um default que outra frente pode
 *   mudar.
 * - `admission=free`: "gratuito ou pago", enum `[free, paid]`. O cliente pediu
 *   so o gratuito.
 * - `visibility=public`: enum `[public, private]`, "sem padrao, de proposito".
 *   REDUNDANTE HOJE e escrito de proposito: ver a nota sobre redundancia no fim
 *   deste comentario.
 * - `limit=3`: o maximo da operacao e 20, e o pedido foi tres.
 * - `sort`: NAO VAI. "O default depende de `when`", e com `upcoming` ele ja e
 *   `proximos`, que e a ordem do pedido ("os 3 proximos"). `effective_sort`
 *   confirma na resposta. Medido na homologacao: `effective_sort: proximos`.
 * - `status`: NAO VAI, e esta ausencia foi medida antes de ser escolhida.
 *   `status=upcoming` parece o recorte do pedido e NAO E: a situacao e
 *   calculada no servidor, e o encontro que esta acontecendo AGORA sai como
 *   `happening`, nao como `upcoming`. Medido na homologacao em 28/11/2026, no
 *   recorte exato deste bloco: os TRES primeiros eram `happening`.
 *   `status=upcoming` teria esvaziado o bloco num dia em que a Rede tem 15
 *   encontros no recorte.
 *
 * ## `visibility=public` e redundante com `admission=free`, e vai assim mesmo
 *
 * O contrato diz, no proprio parametro `admission`: "exclui encontro privado:
 * a condicao de acesso dele e oculta, e aparecer no recorte 'pago' a
 * entregaria (ADR-0027 12.14)". Ou seja: pedir `admission` ja tira todo
 * encontro privado da resposta, e `visibility=public` nao remove mais nenhuma
 * linha.
 *
 * Ele fica por duas razoes, e nenhuma e "por garantia":
 *
 *   1. a exclusao que `admission` faz existe para proteger o valor oculto do
 *      privado (P19), e nao para atender a este pedido. Ela e efeito colateral
 *      de outra regra, e efeito colateral muda quando a regra dele muda;
 *      `visibility=public` e o unico parametro que diz, por si, o que o cliente
 *      pediu;
 *   2. `applied_filters` repete o recorte que de fato valeu. Com os dois, a
 *      resposta registra `{"admission":"free","visibility":"public"}` -- a
 *      intencao fica no corpo da resposta, e nao so neste comentario. Medido.
 */
export const RECORTE_DA_AGENDA = {
  when: 'upcoming',
  admission: 'free',
  visibility: 'public',
  limit: QUANTOS_ENCONTROS,
} as const;

/** O cartao da agenda, como a pagina o desenha. */
export interface CartaoDeEncontro {
  slug: string;
  href: string;
  titulo: string;
  /** Data por extenso e faixa de horario, no fuso do encontro. */
  quando: string;
  /** Nome do lugar, bairro, cidade e UF. Nunca logradouro, nunca coordenada. */
  lugar: string;
  entrada: string;
  /** Verdadeiro so para `happening`: o cartao diz que ja comecou. */
  acontecendoAgora: boolean;
  capa: string | null;
  alt: string;
}

/**
 * O encontro que o bloco PODE mostrar.
 *
 * A mesma regua de `telas-do-encontro.ts`: publico, e nem cancelado nem
 * encerrado. Aqui ela nao e zelo repetido, e sim coerencia de destino -- o
 * cartao leva para `/encontro/{slug}`, e aquela pagina responde 410 para
 * cancelado e para encerrado. Um cartao que convida para uma tela de
 * indisponivel e pior do que cartao nenhum.
 *
 * O `visibility` e redundante com o recorte da chamada e e ele que ESTREITA a
 * uniao do contrato (`NetworkEventSummary = NetworkEventPublic |
 * NetworkEventPrivateTeaser`) para o lado publico, sem `as`.
 *
 * `happening` PASSA. O cliente pediu "os eventos que vao acontecer nos
 * proximos dias", e o que comecou hoje e termina amanha e um deles; a pagina
 * do encontro tambem o mostra.
 */
function mostravel(encontro: EncontroDaAgenda): EncontroPublico | null {
  if (encontro.visibility !== 'public') return null;
  const publico: EncontroPublico = encontro;
  return publico.status === 'cancelled' || publico.status === 'ended' ? null : publico;
}

/**
 * Data e hora numa linha: `sábado, 28 de novembro · Das 11h às 22h`.
 *
 * Qualquer um dos dois pode faltar (`dataLonga` devolve nulo em fuso que o
 * Intl nao conhece, e `faixaDeHorario` em `starts_at` invalido), e a linha sai
 * com o que sobrou em vez de sair com um separador solto.
 */
function quandoDoEncontro(e: EncontroPublico): string {
  return [dataLonga(e.starts_at, e.time_zone), faixaDeHorario(e.starts_at, e.ends_at, e.time_zone)]
    .filter((p): p is string => p !== null && p !== '')
    .join(' · ');
}

/**
 * O `alt` da capa.
 *
 * Vazio quando o texto alternativo repete o titulo, que e o caso de todo
 * encontro da homologacao hoje: o titulo esta no `h3` ao lado, e repeti-lo no
 * `alt` faz o leitor de tela ouvir a mesma frase duas vezes. Imagem decorativa
 * ao lado do proprio nome e o que `alt=""` descreve.
 */
function altDaCapa(e: EncontroPublico): string {
  const texto = e.images[0]?.alt_text ?? '';
  return texto.trim() === e.title.trim() ? '' : texto;
}

/**
 * O extrator do bloco da agenda: recorta, limita e monta os cartoes.
 *
 * `fotoPermitida` entra por fora (`midia`) porque a origem da midia e de
 * ambiente e a CSP da pagina precisa dela declarada; o dominio nao le
 * `process.env`.
 */
export function cartoesDaAgenda(
  pagina: PaginaDaAgenda,
  capaPermitida: (url: string | null | undefined) => string | null,
): CartaoDeEncontro[] {
  return pagina.items
    .map(mostravel)
    .filter((e): e is EncontroPublico => e !== null)
    .slice(0, QUANTOS_ENCONTROS)
    .map((e) => ({
      slug: e.slug,
      // A rota do PROPRIO site (`src/pages/encontro/[slug].astro`), e nao o
      // `share_url` da API: aquele campo nao sai na agenda, so no detalhe, e
      // ele existe para quem compartilha link de fora. Link interno nao
      // precisa de endereco absoluto.
      href: `/encontro/${e.slug}`,
      titulo: e.title,
      quando: quandoDoEncontro(e),
      lugar: linhaDoLugar(e.place),
      entrada: textoDaEntrada(e.admission),
      acontecendoAgora: e.status === 'happening',
      capa: capaPermitida(e.cover_image_url),
      alt: altDaCapa(e),
    }));
}

/** O bloco inteiro, pronto para a pagina. */
export function blocoDaAgenda(
  r: Resultado<PaginaDaAgenda>,
  capaPermitida: (url: string | null | undefined) => string | null,
): BlocoDeCartoes<CartaoDeEncontro> {
  return blocoDeCartoes(r, (pagina) => cartoesDaAgenda(pagina, capaPermitida));
}
