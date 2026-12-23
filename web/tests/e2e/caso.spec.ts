// /p/{shareToken} contra o mock do contrato: a pagina publica do caso de pet
// perdido (18/12/2026), destino do `share_url` e do QR do cartaz. Cada estado,
// o status HTTP, a chamada que o site faz (sem conta) e o convite para o app.
import { test, expect } from '@playwright/test';
import { CASOS, limparPedidos, pedidos, semChamadaForaDoContrato, titulo } from './apoio.ts';

test.beforeEach(async ({ request }) => limparPedidos(request));
test.afterEach(async ({ request }) => semChamadaForaDoContrato(request));

const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=app.bichu';
const APP_STORE = 'https://apps.apple.com/br/app/bichu-app/id6849285782';

const estados: [string, string, number, RegExp][] = [
  ['caso aberto', CASOS.aberto, 200, /^Thor$/],
  ['sem foto nem regiao', CASOS.semFoto, 200, /^Thor$/],
  ['410 reencontrado', CASOS.reencontrado, 410, /já foi encontrado/],
  ['410 encerrado', CASOS.encerrado, 410, /não leva mais a um caso aberto/],
  ['400 token curto (mesma tela do encerrado)', CASOS.curto, 410, /não leva mais a um caso aberto/],
  ['429 muitas tentativas', CASOS.muitasTentativas, 429, /Espere um pouco/],
  ['erro de rede (tempo esgotado)', CASOS.lento, 503, /Não conseguimos abrir este caso/],
  ['500 internal', CASOS.foraDoAr, 503, /fora do ar/],
  ['type inesperado', CASOS.tipoInesperado, 403, /Algo não saiu como devia/],
];

for (const [nome, token, status, h1] of estados) {
  test(`/p/ ${nome}: ${status}`, async ({ page }) => {
    const resposta = await page.goto(`/p/${token}`);
    expect(resposta?.status()).toBe(status);
    expect(await titulo(page)).toMatch(h1);
  });
}

test('/p/ aberto: o caso inteiro, a regiao, o convite com as duas lojas e o aviso de recompensa', async ({ page }) => {
  await page.goto(`/p/${CASOS.aberto}`);
  await expect(page.getByText('Este pet está perdido')).toBeVisible();
  await expect(page.getByText(/O tutor está procurando Thor desde/)).toBeVisible();
  await expect(page.getByText('Cão, SRD, porte médio, caramelo.')).toBeVisible();
  await expect(page.getByText('Pinheiros, São Paulo')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'O que o tutor contou' })).toBeVisible();
  await expect(page.getByText('Saiu pelo portão aberto perto da praça. Usa coleira vermelha.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cuidados com Thor' })).toBeVisible();
  await expect(page.getByText('É medroso, não corra atrás.')).toBeVisible();
  await expect(page.getByText('Nunca pague recompensa por um pet. O Bichu não intermedeia pagamento.')).toBeVisible();

  const convite = page.locator('main .convite-app');
  await expect(convite.getByRole('heading', { name: 'Viu Thor?' })).toBeVisible();
  // 23/12/2026: os dois selos levam a loja (a App Store foi figura ate 22/12),
  // e o clique abre em nova aba (pedido do cliente).
  for (const [nome, href] of [['Disponível no Google Play', GOOGLE_PLAY], ['Baixar na App Store', APP_STORE]] as const) {
    const selo = convite.getByRole('link', { name: nome, exact: true });
    await expect(selo, nome).toHaveAttribute('href', href);
    await expect(selo, nome).toHaveAttribute('target', '_blank');
    await expect(selo, nome).toHaveAttribute('rel', 'noopener noreferrer');
  }
  // Nenhum formulario: avisar que viu exige conta, e a conta e do app.
  await expect(page.locator('form, input, textarea, button')).toHaveCount(0);
});

test('/p/ a chamada e a do contrato, sem conta, com o token como veio e o IP de quem abriu', async ({ page, request }) => {
  await page.goto(`/p/${CASOS.aberto}`);
  const chamadas = (await pedidos(request)).filter((p) => p.operacao === 'getPublicLostCase');
  expect(chamadas).toHaveLength(1);
  expect(chamadas[0]?.caminho).toBe(`/v1/public/lost-cases/${CASOS.aberto}`);
  // Sem `Authorization`: com ele presente e invalido a API responderia 401.
  expect(chamadas[0]?.cabecalhos.authorization).toBeUndefined();
  expect(chamadas[0]?.cabecalhos['x-forwarded-for']).toBeTruthy();
});

test('/p/ sem foto e sem regiao: a pagina diz isso, e nao inventa bairro', async ({ page }) => {
  await page.goto(`/p/${CASOS.semFoto}`);
  await expect(page.locator('img.pet__foto')).toHaveCount(0);
  await expect(page.getByText('Este pet não tem foto cadastrada. Confira os sinais abaixo.')).toBeVisible();
  await expect(page.getByText('Região não informada')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'O que o tutor contou' })).toHaveCount(0);
});

test('/p/ reencontrado agradece, e o encerrado nao diz que o pet voltou', async ({ page }) => {
  await page.goto(`/p/${CASOS.reencontrado}`);
  await expect(page.getByText('Obrigado por se preocupar.', { exact: false })).toBeVisible();
  await expect(page.locator('main .convite-app')).toHaveCount(1);

  await page.goto(`/p/${CASOS.encerrado}`);
  await expect(page.getByText(/já foi encontrado|está em casa/)).toHaveCount(0);
  await expect(page.getByText('Se você está com um animal agora, registre o achado pelo app do Bichu.')).toBeVisible();
  await expect(page.locator('main .convite-app').getByRole('link', { name: 'Disponível no Google Play', exact: true })).toHaveAttribute('href', GOOGLE_PLAY);
});

test('/p/ fora do ar: Retry-After e "Tentar de novo" para o mesmo endereco', async ({ page }) => {
  const resposta = await page.goto(`/p/${CASOS.foraDoAr}`);
  expect(resposta?.headers()['retry-after']).toBe('10');
  await expect(page.getByRole('link', { name: 'Tentar de novo' })).toHaveAttribute('href', `/p/${CASOS.foraDoAr}`);
});
