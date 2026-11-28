// A agenda da pagina de comunidade: os 3 proximos encontros publicos e
// gratuitos (pedido do cliente de 28/11/2026).
//
// Estes casos cobrem o que o `node:test` nao alcanca: o HTML que sai do
// servidor com a agenda do mock do contrato, o link que de fato navega para a
// pagina do encontro, e a chamada que o site fez (o mock registra toda
// chamada, e caminho fora do contrato entra como erro).
//
// O ESTADO VAZIO NAO ESTA AQUI, e a ausencia e medida: a chave do cenario do
// mock e o parametro de CAMINHO da operacao, e `listNetworkEvents` nao tem
// nenhum, entao a mesma resposta sai para toda chamada e uma execucao so nao
// consegue ver os dois estados. O vazio e coberto em
// `tests/unidade/blocos-da-comunidade.test.ts`.
import { test, expect } from '@playwright/test';
import { pedidos, limparPedidos, semChamadaForaDoContrato } from './apoio.ts';

const AGENDA = '#proximos-encontros';

test('os tres proximos encontros saem em cartao, e cada um leva para a pagina do encontro', async ({ page }) => {
  await page.goto('/comunidade');
  const bloco = page.locator(AGENDA);
  await expect(bloco.getByRole('heading', { level: 2 })).toHaveText('Os próximos encontros');

  const cartoes = bloco.locator('.cartao-evento');
  await expect(cartoes).toHaveCount(3);
  await expect(cartoes.getByRole('heading', { level: 3 })).toHaveText([
    'Natal Encantado no Paço',
    'Passeio matinal na Benedito Calixto',
    'Feira de adoção no Ipiranga',
  ]);

  // Entrada gratuita em todos: e o recorte que o cliente pediu.
  for (let i = 0; i < 3; i++) await expect(cartoes.nth(i)).toContainText('Gratuito');

  // O lugar sai em rotulo de texto: nome do lugar, bairro, cidade e UF. Sem
  // logradouro e sem mapa (ADR-0010 item 2).
  await expect(cartoes.nth(0)).toContainText('Estacionamento do Paço Municipal, Centro, Santo André - SP');

  const destinos = await bloco.locator('.cartao-evento a').evaluateAll((as) =>
    as.map((a) => (a as HTMLAnchorElement).getAttribute('href')),
  );
  expect(destinos).toEqual([
    '/encontro/natal-encantado-no-paco',
    '/encontro/passeio-na-benedito-calixto',
    '/encontro/feira-de-adocao-no-ipiranga',
  ]);
});

test('o encontro que ja comecou se anuncia, e a data nao fica sozinha mentindo', async ({ page }) => {
  await page.goto('/comunidade');
  const primeiro = page.locator(`${AGENDA} .cartao-evento`).first();
  // `status` e calculado no servidor; o site nunca o recalcula.
  await expect(primeiro).toContainText('Acontecendo agora');
  // O terceiro nao tem `ends_at` no contrato: a linha nao inventa fim.
  await expect(page.locator(`${AGENDA} .cartao-evento`).nth(2)).toContainText('A partir das');
  // E quem tem fim mostra a faixa.
  await expect(page.locator(`${AGENDA} .cartao-evento`).nth(1)).toContainText('Das 9h às 11h');
});

test('a capa so sai quando o encontro tem imagem, e vem da origem da midia', async ({ page }) => {
  await page.goto('/comunidade');
  const cartoes = page.locator(`${AGENDA} .cartao-evento`);
  // Os dois primeiros tem capa; o terceiro nao tem imagem nenhuma no contrato.
  await expect(cartoes.nth(0).locator('img')).toHaveCount(1);
  await expect(cartoes.nth(2).locator('img')).toHaveCount(0);
  const fontes = await cartoes.locator('img').evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).getAttribute('src') ?? ''));
  expect(fontes).toHaveLength(2);
  for (const src of fontes) expect(src).toContain('img.dominio-a-definir.com.br');
  // `alt` que repetiria o titulo sai vazio; o que descreve a foto fica.
  const alternativos = await cartoes.locator('img').evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).getAttribute('alt')));
  expect(alternativos).toEqual(['', 'Cachorros na praça, debaixo das árvores.']);
});

test('o cartao leva de fato a pagina publica do encontro', async ({ page }) => {
  await page.goto('/comunidade');
  await page.locator(`${AGENDA} .cartao-evento`).nth(1).getByRole('link').click();
  await expect(page).toHaveURL(/\/encontro\/passeio-na-benedito-calixto$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Passeio matinal na Benedito Calixto');
});

test('a pagina pede a agenda uma vez, pela operacao do contrato', async ({ page, request }) => {
  await limparPedidos(request);
  await page.goto('/comunidade');
  const chamadas = (await pedidos(request)).filter((p) => p.operacao === 'listNetworkEvents');
  expect(chamadas).toHaveLength(1);
  expect(chamadas[0]?.metodo).toBe('GET');
  await semChamadaForaDoContrato(request);
});

test('a agenda nao derruba o resto da pagina institucional', async ({ page }) => {
  await page.goto('/comunidade');
  // O que ja estava na pagina antes da agenda continua inteiro.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Os pets do bairro e as pessoas que cuidam deles.');
  await expect(page.locator('#mural')).toBeVisible();
  await expect(page.locator('#profissionais')).toBeVisible();
  await expect(page.locator('footer')).toBeVisible();
  // E ela continua com o cache do institucional, nao com `no-store`.
  const r = await page.request.get('/comunidade');
  expect(r.headers()['cache-control']).toBe('public, max-age=0, must-revalidate');
});
