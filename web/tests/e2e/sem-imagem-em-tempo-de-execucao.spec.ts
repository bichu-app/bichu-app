// NENHUMA IMAGEM DO SITE E GERADA EM TEMPO DE EXECUCAO (04/12/2026).
//
// O `<Image>` do Astro, em rota do servidor, aponta para `/_image`, que
// redimensiona com sharp na hora do pedido. Em homologacao isso derrubou o
// site: o conteiner tem 96 MiB e uma unica transformacao avif fazia o kernel
// matar o processo, com 502 para tudo enquanto ele reiniciava. A `/comunidade`
// saia com 44 enderecos `/_image` no HTML e nenhum portao olhava para isso.
//
// Tres coisas ficam cobradas aqui:
//   1. o HTML de TODA rota do site (a mesma tabela do orcamento, que reprova
//      pagina de `src/pages` fora dela) nao cita `/_image`;
//   2. toda imagem da propria origem citada nesses HTMLs existe: responde 200
//      com tipo de imagem. E o que pega arquivo pronto que nao entrou no build;
//   3. o servidor responde 404 em `/_image`, inclusive para um pedido que o
//      Astro atenderia. Sem o gatilho, nao ha como a queda voltar por fora.
//
// Imagem nova em rota do servidor: `scripts/gerar-imagens-prontas.mjs`.
import { test, expect, type APIRequestContext } from '@playwright/test';
import { ROTAS_POR_PAGINA, paginasSemRota } from '../rotas-do-site.mjs';

type Item = string | [metodo: string, url: string, corpo?: string];
const ROTAS = Object.values(ROTAS_POR_PAGINA as Record<string, Item[]>).flat();

/** Os trechos do HTML que pedem imagem ao ponto de transformacao do Astro. */
function pedidosDeImagemNaHora(html: string): string[] {
  return html.match(/[^"'\s(,]*\/_image\b[^"'\s),]*/g) ?? [];
}

/** Toda URL de imagem da propria origem em `src`, `srcset` e `og:image`. */
function imagensDaOrigem(html: string): string[] {
  const achadas = new Set<string>();
  const limpar = (url: string) => url.replaceAll('&amp;', '&').replaceAll('&#38;', '&').replace('https://bichu.app', '');
  for (const m of html.matchAll(/<(?:img|source)\b[^>]*>/g)) {
    const src = /\ssrc="([^"]+)"/.exec(m[0])?.[1];
    if (src) achadas.add(limpar(src));
    for (const candidato of (/\ssrcset="([^"]+)"/.exec(m[0])?.[1] ?? '').split(',')) {
      const url = candidato.trim().split(/\s+/)[0];
      if (url) achadas.add(limpar(url));
    }
  }
  const og = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1];
  if (og) achadas.add(limpar(og));
  return [...achadas].filter((url) => url.startsWith('/'));
}

async function pedir(request: APIRequestContext, item: Item) {
  const [metodo, url, corpo] = Array.isArray(item) ? item : ['GET', item];
  const resposta = await request.fetch(url, {
    method: metodo,
    maxRedirects: 0,
    headers: metodo === 'POST' ? { 'content-type': 'application/x-www-form-urlencoded', origin: 'http://127.0.0.1:4322' } : {},
    data: metodo === 'POST' ? (corpo ?? `chave=${crypto.randomUUID()}`) : undefined,
  });
  return { rotulo: `${metodo} ${url}`, html: await resposta.text() };
}

test('toda pagina de src/pages esta na tabela de rotas', () => {
  expect(paginasSemRota(), 'pagina sem rota em tests/rotas-do-site.mjs: este portao e o do orcamento deixariam de olhar para ela').toEqual([]);
});

test('nenhuma rota do site cita /_image no HTML', async ({ request }) => {
  expect(ROTAS.length, 'a tabela de rotas veio vazia: o caso nao mediria nada').toBeGreaterThan(30);
  const acusadas: string[] = [];
  for (const item of ROTAS) {
    const { rotulo, html } = await pedir(request, item);
    const pedidos = pedidosDeImagemNaHora(html);
    if (pedidos.length) acusadas.push(`${rotulo}: ${pedidos.length}, a primeira e ${pedidos[0]}`);
  }
  expect(acusadas, 'imagem apontando para /_image: use as imagens prontas (scripts/gerar-imagens-prontas.mjs)').toEqual([]);
});

test('toda imagem da origem citada no HTML existe e e imagem', async ({ request }) => {
  const imagens = new Set<string>();
  for (const item of ROTAS) {
    const { html } = await pedir(request, item);
    for (const url of imagensDaOrigem(html)) imagens.add(url);
  }
  // A `/comunidade` sozinha cita mais de 30 arquivos: menos que isso e o
  // extrator que parou de enxergar, e nao um site sem imagem.
  expect(imagens.size, 'o extrator de imagens achou menos do que a /comunidade tem').toBeGreaterThan(30);
  const quebradas: string[] = [];
  for (const url of imagens) {
    const r = await request.get(url);
    if (r.status() !== 200 || !(r.headers()['content-type'] ?? '').startsWith('image/')) {
      quebradas.push(`${url}: ${r.status()} ${r.headers()['content-type'] ?? 'sem tipo'}`);
    }
  }
  expect(quebradas).toEqual([]);
});

test('o servidor responde 404 em /_image, em qualquer grafia', async ({ request }) => {
  // Um arquivo que existe, com parametros que o Astro aceitaria. MEDIDO sem a
  // guarda do `servidor.mjs`: `/_image` e `/%5Fimage` respondem 200 com um
  // avif (o Astro decodifica o caminho antes de casar a rota), e as grafias
  // com barra no fim ja davam 404. A codificada e a que uma guarda ingenua,
  // de comparar texto, deixaria passar.
  const { html } = await pedir(request, '/comunidade');
  const arquivo = imagensDaOrigem(html).find((url) => /^\/_astro\/[^?]+\.(png|webp)$/.test(url));
  expect(arquivo, 'a /comunidade nao citou nenhum png ou webp de /_astro/').toBeDefined();
  expect((await request.get(arquivo ?? '')).status(), `${arquivo} tem de existir, ou o caso nao prova nada`).toBe(200);
  const consulta = `?href=${encodeURIComponent(arquivo ?? '')}&w=200&f=avif`;
  for (const caminho of ['/_image', '/_image/', '/%5Fimage', '/%5fimage/']) {
    const r = await request.get(`${caminho}${consulta}`, { maxRedirects: 0 });
    expect(r.status(), `${caminho}${consulta}`).toBe(404);
    expect(r.headers()['content-type'] ?? '', `${caminho}${consulta}`).not.toContain('image/');
  }
});

test('ISCA: o detector acusa a marcacao que derrubava a homologacao', () => {
  const antiga =
    '<meta property="og:image" content="https://bichu.app/_image?href=%2F_astro%2Filustracao.png&amp;w=1200&amp;f=jpeg">' +
    '<source srcset="/_image?href=%2F_astro%2Fa.png&amp;w=480&amp;f=avif 480w, /_image?href=%2F_astro%2Fa.png&amp;w=800&amp;f=avif 800w" type="image/avif">' +
    '<img src="/_image?href=%2F_astro%2Fa.png&amp;w=870&amp;f=png" alt="">';
  expect(pedidosDeImagemNaHora(antiga)).toHaveLength(4);
  // E nao acusa o que e arquivo pronto, nem palavra parecida no texto.
  expect(pedidosDeImagemNaHora('<img src="/_astro/foto-encontro-800.Dx1.webp" alt=""><p>cover_image e images</p>')).toEqual([]);
});
