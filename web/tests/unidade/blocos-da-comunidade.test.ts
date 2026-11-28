// O bloco dos 3 proximos encontros da pagina de comunidade, sem navegador.
//
// O que estes casos existem para impedir, e nenhum deles e hipotetico:
//
//   1. a pagina anunciar "ainda nao ha encontro" quando o que aconteceu foi a
//      API nao responder. A agenda cair e um fato sobre a agenda; nao ha
//      encontro e um fato sobre a Rede, e so o segundo pode ser escrito na
//      tela;
//   2. o recorte do pedido do cliente mudar sem ninguem ver. `status=upcoming`
//      parece o recorte certo, e ele ESVAZIARIA o bloco: medido na homologacao
//      em 28/11/2026, os tres primeiros encontros do recorte saiam
//      `happening`;
//   3. o cartao levar para uma tela de indisponivel. `/encontro/{slug}`
//      responde 410 para cancelado e para encerrado, e um cartao que convida
//      para aquela tela e pior do que cartao nenhum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultadoDeProblema, type Resultado } from '../../src/dominio/resultado.ts';
import { fotoPermitida, origemDaMidia } from '../../src/dominio/midia.ts';
import type { EncontroPublico } from '../../src/dominio/telas-do-encontro.ts';
import {
  blocoDaAgenda,
  blocoDeCartoes,
  cartoesDaAgenda,
  QUANTOS_ENCONTROS,
  RECORTE_DA_AGENDA,
  type EncontroDaAgenda,
  type PaginaDaAgenda,
} from '../../src/dominio/blocos-da-comunidade.ts';
import { COMUNIDADE } from '../../src/conteudo/comunidade.ts';
import { HOSTS, tipoDeProblema as tipo, url } from './hosts.ts';

const MIDIA = origemDaMidia(url(HOSTS.midia));
const capaPermitida = (u: string | null | undefined) => fotoPermitida(u, MIDIA);

const LUGAR = {
  place_name: 'Praça Benedito Calixto',
  neighborhood: 'Pinheiros',
  city: 'São Paulo',
  state: 'SP',
};

function encontro(ajustes: Partial<EncontroPublico> = {}): EncontroPublico {
  return {
    slug: 'passeio-matinal',
    title: 'Passeio matinal na Benedito Calixto',
    summary: 'Cães de todos os portes, sombra e água fresca.',
    place: LUGAR,
    starts_at: '2026-12-05T12:00:00Z',
    ends_at: '2026-12-05T14:00:00Z',
    time_zone: 'America/Sao_Paulo',
    status: 'upcoming',
    visibility: 'public',
    cover_image_url: null,
    cover_banner_url: null,
    images: [],
    admission: { kind: 'free', price: null },
    accepted_sizes: ['P', 'M', 'G', 'GG'],
    dog_age: 'any',
    vaccination_required: false,
    fenced_off_leash_area: false,
    amenities: [],
    bring_items: [],
    notes: null,
    ticket_url: null,
    instagram_handle: null,
    instagram_url: null,
    ...ajustes,
  };
}

function pagina(items: EncontroDaAgenda[]): PaginaDaAgenda {
  return {
    items,
    page: 1,
    limit: QUANTOS_ENCONTROS,
    total: items.length,
    effective_sort: 'proximos',
    effective_when: 'upcoming',
    applied_filters: { admission: 'free', visibility: 'public' },
  };
}

const ok = (p: PaginaDaAgenda): Resultado<PaginaDaAgenda> => ({ tipo: 'ok', status: 200, dados: p });
const problema = (status: number, slug: string): Resultado<PaginaDaAgenda> =>
  resultadoDeProblema(status, { type: tipo(slug), title: slug, status }, null);

test('o recorte da chamada e o do pedido do cliente, e `status` NAO vai nele', () => {
  // Os quatro parametros, e nenhum a mais. Chave nova aqui e mudanca de
  // recorte, e tem de passar por este caso antes de chegar na pagina.
  assert.deepEqual(RECORTE_DA_AGENDA, {
    when: 'upcoming',
    admission: 'free',
    visibility: 'public',
    limit: 3,
  });
  assert.equal(QUANTOS_ENCONTROS, 3);
  // `sort` fica fora porque o default de `upcoming` ja e `proximos`, e `status`
  // fica fora porque recortaria `happening` para fora da agenda.
  assert.ok(!('sort' in RECORTE_DA_AGENDA));
  assert.ok(!('status' in RECORTE_DA_AGENDA));
});

test('tres encontros publicos e gratuitos viram tres cartoes, com o link da pagina do encontro', () => {
  const bloco = blocoDaAgenda(
    ok(
      pagina([
        encontro({ slug: 'a', title: 'Primeiro' }),
        encontro({ slug: 'b', title: 'Segundo' }),
        encontro({ slug: 'c', title: 'Terceiro' }),
      ]),
    ),
    capaPermitida,
  );
  assert.equal(bloco.bloco, 'cartoes');
  if (bloco.bloco !== 'cartoes') return;
  assert.deepEqual(
    bloco.cartoes.map((c) => c.href),
    ['/encontro/a', '/encontro/b', '/encontro/c'],
  );
  const primeiro = bloco.cartoes[0];
  assert.equal(primeiro?.titulo, 'Primeiro');
  assert.equal(primeiro?.lugar, 'Praça Benedito Calixto, Pinheiros, São Paulo - SP');
  assert.equal(primeiro?.entrada, 'Gratuito');
  assert.equal(primeiro?.acontecendoAgora, false);
  assert.equal(primeiro?.quando, 'sábado, 5 de dezembro · Das 9h às 11h');
});

test('a agenda vazia e um estado proprio, e nao uma lista de zero cartoes', () => {
  assert.deepEqual(blocoDaAgenda(ok(pagina([])), capaPermitida), { bloco: 'vazio' });
});

test('API fora do ar ou lenta NAO vira "nao ha encontro"', () => {
  for (const r of [
    { tipo: 'falha', motivo: 'tempo' } as const,
    { tipo: 'falha', motivo: 'rede' } as const,
    problema(500, 'internal'),
    problema(429, 'rate-limited'),
    problema(400, 'validation-failed'),
  ]) {
    const bloco = blocoDaAgenda(r, capaPermitida);
    assert.deepEqual(bloco, { bloco: 'indisponivel' }, `${r.tipo} devia ser indisponivel`);
    assert.notEqual(bloco.bloco, 'vazio');
  }
});

test('cancelado e encerrado ficam fora; `happening` entra e se anuncia', () => {
  const cartoes = cartoesDaAgenda(
    pagina([
      encontro({ slug: 'cancelado', status: 'cancelled' }),
      encontro({ slug: 'encerrado', status: 'ended' }),
      encontro({ slug: 'acontecendo', status: 'happening' }),
      encontro({ slug: 'futuro', status: 'upcoming' }),
    ]),
    capaPermitida,
  );
  assert.deepEqual(
    cartoes.map((c) => c.slug),
    ['acontecendo', 'futuro'],
  );
  assert.equal(cartoes[0]?.acontecendoAgora, true);
  assert.equal(cartoes[1]?.acontecendoAgora, false);
});

test('o teaser do privado nao desenha cartao, mesmo se a API o devolver', () => {
  // O recorte da chamada ja o exclui (`admission` exclui privado por contrato,
  // e `visibility=public` diz o mesmo de propósito). Isto cobre o dia em que
  // uma das duas exclusoes mudar: o bloco continua sem desenhar o privado, e o
  // teaser nao tem lugar, nem horario, nem entrada para desenhar.
  const teaser: EncontroDaAgenda = {
    slug: 'privado-qualquer',
    title: 'Encontro fechado',
    local_date: '2026-12-05',
    visibility: 'private',
    status: 'upcoming',
  };
  assert.deepEqual(cartoesDaAgenda(pagina([teaser]), capaPermitida), []);
  assert.deepEqual(blocoDaAgenda(ok(pagina([teaser])), capaPermitida), { bloco: 'vazio' });
});

test('mais de tres na resposta: o bloco mostra tres', () => {
  const muitos = ['a', 'b', 'c', 'd', 'e'].map((slug) => encontro({ slug }));
  const cartoes = cartoesDaAgenda(pagina(muitos), capaPermitida);
  assert.equal(cartoes.length, QUANTOS_ENCONTROS);
  assert.deepEqual(
    cartoes.map((c) => c.slug),
    ['a', 'b', 'c'],
  );
});

test('a capa so entra se vier da origem da midia, e o `alt` nao repete o titulo', () => {
  const nossa = url(HOSTS.midia, '/events/card/benedito.jpeg');
  const alheia = url(HOSTS.outro, '/events/card/benedito.jpeg');
  const [comAlt, semAlt, deFora, semCapa] = cartoesDaAgenda(
    pagina([
      encontro({
        slug: 'com-alt',
        cover_image_url: nossa,
        images: [{ url: nossa, alt_text: 'Cachorros na praça, debaixo das árvores.' }],
      }),
      encontro({
        slug: 'sem-alt',
        title: 'Natal Encantado no Paço',
        cover_image_url: nossa,
        images: [{ url: nossa, alt_text: 'Natal Encantado no Paço' }],
      }),
      encontro({ slug: 'de-fora', cover_image_url: alheia, images: [{ url: alheia, alt_text: 'Qualquer coisa.' }] }),
    ]),
    capaPermitida,
  );
  assert.equal(comAlt?.capa, nossa);
  assert.equal(comAlt?.alt, 'Cachorros na praça, debaixo das árvores.');
  // `alt` que repete o titulo faz o leitor de tela ouvir a frase duas vezes.
  assert.equal(semAlt?.capa, nossa);
  assert.equal(semAlt?.alt, '');
  // Origem fora da CSP: imagem quebrada e pior que cartao sem imagem.
  assert.equal(deFora?.capa, null);
  assert.equal(semCapa, undefined);
});

test('sem `ends_at` a linha nao inventa fim, e fuso desconhecido nao apaga o cartao', () => {
  const [semFim, semFuso] = cartoesDaAgenda(
    pagina([
      encontro({ slug: 'sem-fim', ends_at: null }),
      encontro({ slug: 'sem-fuso', time_zone: 'Mundo/Nenhum' }),
    ]),
    capaPermitida,
  );
  assert.equal(semFim?.quando, 'sábado, 5 de dezembro · A partir das 9h');
  // Data e horario caem juntos num fuso que o Intl nao conhece; o cartao
  // continua de pe, com titulo, lugar e link.
  assert.equal(semFuso?.quando, '');
  assert.equal(semFuso?.titulo, 'Passeio matinal na Benedito Calixto');
  assert.equal(semFuso?.href, '/encontro/sem-fuso');
});

test('a maquina de estados serve qualquer bloco desta pagina, e nao so a agenda', () => {
  // E este o contrato que a frente dos melhor avaliados vai usar: o extrator
  // muda, os tres estados nao.
  const extrair = (p: { nomes: string[] }) => p.nomes;
  assert.deepEqual(blocoDeCartoes({ tipo: 'ok', status: 200, dados: { nomes: ['Clínica'] } }, extrair), {
    bloco: 'cartoes',
    cartoes: ['Clínica'],
  });
  assert.deepEqual(blocoDeCartoes({ tipo: 'ok', status: 200, dados: { nomes: [] } }, extrair), { bloco: 'vazio' });
  assert.deepEqual(blocoDeCartoes({ tipo: 'falha', motivo: 'rede' }, extrair), { bloco: 'indisponivel' });
});

test('os tres textos do bloco existem, e o vazio nao fala como defeito', () => {
  const t = COMUNIDADE.proximosEncontros;
  // CONTROLE POSITIVO: sem ele, uma chave renomeada deixaria as asserções
  // abaixo passando sobre `undefined`.
  for (const [nome, texto] of Object.entries(t)) {
    assert.equal(typeof texto, 'string', `${nome} precisa ser texto`);
    assert.ok(texto.length > 0, `${nome} esta vazio`);
  }
  // O estado vazio e o que o cliente vai ver num dia sem encontro no recorte,
  // e ele tem de convidar em vez de parecer tela quebrada.
  assert.match(t.vazio, /Ainda não há encontro público e gratuito/);
  assert.doesNotMatch(t.vazio, /erro|falh|desculp|problema|indisponív/i);
  // O "nao carregou" e o oposto: ele NAO pode afirmar que nao ha encontro.
  assert.doesNotMatch(t.indisponivel, /não há|nenhum/i);
  // O cliente proibiu travessao no texto do site em 28/11/2026. Os dois sinais
  // vao por codigo de ponto, e nao em literal: a mesma regra vale para este
  // arquivo, e um travessao escrito aqui para ser proibido seria um travessao.
  const TRAVESSAO = /[\u2014\u2013]/;
  assert.match(String.fromCodePoint(0x2014), TRAVESSAO, "REPROVA (controle): o detector nao detecta.");
  for (const texto of Object.values(t)) assert.doesNotMatch(texto, TRAVESSAO);
});
