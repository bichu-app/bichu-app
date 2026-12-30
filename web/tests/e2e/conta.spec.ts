// /verificar-email e /redefinir-senha contra o mock do contrato.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { SENHAS, TOKENS, limparPedidos, pedidos, semChamadaForaDoContrato, titulo } from './apoio.ts';

test.beforeEach(async ({ request }) => limparPedidos(request));
test.afterEach(async ({ request }) => semChamadaForaDoContrato(request));

test('verificar e-mail: o GET nao chama a API (GET nunca executa)', async ({ page, request }) => {
  const r = await page.goto(`/verificar-email?token=${TOKENS.emailValido}`);
  expect(r?.status()).toBe(200);
  expect(await titulo(page)).toBe('Confirme seu e-mail');
  expect(await pedidos(request)).toHaveLength(0);
});

// O status e o da resposta ao POST. Confirmou: 303 para a tela de sucesso, que
// e um GET (recarregar nao reenvia o token ja gasto), como na senha.
const email: [string, string, number, string][] = [
  ['confirmado', TOKENS.emailValido, 303, 'E-mail confirmado.'],
  ['410 vencido', TOKENS.emailVencido, 410, 'Este link expirou.'],
  ['400 token curto', 'curto', 400, 'Este link expirou.'],
  ['429', TOKENS.emailLimite, 429, 'Espere um pouco antes de tentar de novo.'],
  ['erro de rede', TOKENS.emailLento, 503, 'Não conseguimos confirmar agora.'],
];
for (const [nome, token, status, h1] of email) {
  test(`verificar e-mail ${nome}`, async ({ page }) => {
    await page.goto(`/verificar-email?token=${token}`);
    const [resposta] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === new URL(page.url()).pathname),
      page.getByRole('button', { name: 'Confirmar meu e-mail' }).click(),
    ]);
    expect(resposta.status()).toBe(status);
    await expect(page.locator('h1')).toHaveText(h1);
  });
}

test('redefinir senha: sem token, com token vencido e com falha ao conferir', async ({ page }) => {
  expect((await page.goto('/redefinir-senha'))?.status()).toBe(400);
  expect(await titulo(page)).toBe('Este link expirou.');
  expect((await page.goto(`/redefinir-senha?token=${TOKENS.senhaVencido}`))?.status()).toBe(410);
  expect(await titulo(page)).toBe('Este link expirou.');
  // Pedir de novo invalida o link anterior: quem abriu o e-mail mais antigo
  // cai aqui e precisa saber qual vale (Trello, medido em 15/12/2026).
  await expect(page.locator('.estado__texto')).toContainText(
    'Se você pediu mais de uma vez, use o link do e-mail mais recente: os anteriores deixam de valer.',
  );
  expect((await page.goto(`/redefinir-senha?token=${TOKENS.senhaLento}`))?.status()).toBe(503);
  expect(await titulo(page)).toBe('Não conseguimos conferir o seu link.');
});

// O status e o da resposta ao POST. Salvou: 303 para a tela de sucesso, que e
// um GET (recarregar nao reenvia a senha). A API que demora 3 s SALVA, e a
// pagina espera: o limite de salvar a senha e proprio, maior que o das leituras.
const senhas: [string, string, number, string | RegExp][] = [
  ['alterada', SENHAS.boa, 303, 'Senha alterada.'],
  ['alterada com a API demorando 3 s', SENHAS.lenta, 303, 'Senha alterada.'],
  ['422 vazada', SENHAS.vazada, 422, 'Essa senha já apareceu em vazamentos de outros sites. Escolha outra.'],
  ['422 parecida', SENHAS.parecida, 422, 'Esta senha se parece com o seu e-mail ou o seu nome. Escolha outra.'],
  ['resposta perdida', SENHAS.perdida, 503, 'Não sabemos se a senha nova foi salva.'],
];
for (const [nome, senha, status, texto] of senhas) {
  test(`redefinir senha ${nome}`, async ({ page }) => {
    await page.goto(`/redefinir-senha?token=${TOKENS.senhaValido}`);
    await page.getByLabel('Senha', { exact: true }).fill(senha);
    const [resposta] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === new URL(page.url()).pathname),
      page.getByRole('button', { name: 'Salvar a senha nova' }).click(),
    ]);
    expect(resposta.status()).toBe(status);
    await expect(page.getByText(texto)).toBeVisible();
    // A senha digitada nunca volta no HTML da resposta.
    expect(await page.content()).not.toContain(senha);
  });
}

const SUCESSO = '/redefinir-senha?feito=1';
const salvamentos = async (request: APIRequestContext) => (await pedidos(request)).filter((p) => p.operacao === 'confirmPasswordReset');

async function salvar(page: Page, senha: string) {
  await page.goto(`/redefinir-senha?token=${TOKENS.senhaValido}`);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Salvar a senha nova' }).click()]);
}

test('redefinir senha: depois de salvar, recarregar nao reenvia a senha e o token sai do endereco', async ({ page, request }) => {
  await salvar(page, SENHAS.boa);
  const endereco = new URL(page.url());
  expect(endereco.pathname + endereco.search).toBe(SUCESSO);
  expect(page.url()).not.toContain(TOKENS.senhaValido);
  await expect(page.locator('h1')).toHaveText('Senha alterada.');
  expect(await salvamentos(request)).toHaveLength(1);
  // Ate aqui a API ouviu duas chamadas: conferir o link e salvar.
  expect((await pedidos(request)).map((p) => p.operacao)).toEqual(['checkPasswordResetToken', 'confirmPasswordReset']);

  const recarga = await page.reload();
  expect(recarga?.request().method()).toBe('GET');
  expect(recarga?.status()).toBe(200);
  await expect(page.locator('h1')).toHaveText('Senha alterada.');
  // A recarga nao fala com a API: nem salva de novo, nem confere token.
  expect(await pedidos(request)).toHaveLength(2);
});

test('redefinir senha: a tela de sucesso nao chama a API, nao tem formulario e nao e guardada', async ({ page, request }) => {
  const r = await page.goto(SUCESSO);
  expect(r?.status()).toBe(200);
  expect(r?.headers()['cache-control']).toBe('no-store');
  await expect(page.locator('h1')).toHaveText('Senha alterada.');
  await expect(page.locator('form, input, button')).toHaveCount(0);
  expect(await pedidos(request)).toHaveLength(0);
  // `feito` so vale sem token: com token, a pagina confere o link como sempre.
  await page.goto(`${SUCESSO}&token=${TOKENS.senhaVencido}`);
  await expect(page.locator('h1')).toHaveText('Este link expirou.');
  // E so o valor exato abre a tela de sucesso.
  expect((await page.goto('/redefinir-senha?feito=sim'))?.status()).toBe(400);
  await expect(page.locator('h1')).toHaveText('Este link expirou.');
});

test('redefinir senha: sem resposta da API, a pagina nao afirma que a senha nao mudou nem oferece reenviar', async ({ page, request }) => {
  await salvar(page, SENHAS.perdida);
  await expect(page.locator('h1')).toHaveText('Não sabemos se a senha nova foi salva.');
  await expect(page.getByText('Tente entrar no app com a senha nova. Se não der, peça um link novo no app do Bichu, em Esqueci minha senha.')).toBeVisible();
  await expect(page.getByText(/não foi alterada/i)).toHaveCount(0);
  // Reenviar o mesmo link depois de uma resposta perdida e o que levava ao
  // "este link expirou" com a senha ja trocada: a tela nao oferece esse caminho.
  await expect(page.locator('form, input, button')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Tentar de novo' })).toHaveCount(0);
  // O pedido CHEGOU a API (o mock registrou): e por isso que a pagina nao sabe.
  expect(await salvamentos(request)).toHaveLength(1);
  expect(await page.content()).not.toContain(SENHAS.perdida);
});

test('redefinir senha: o campo tem rotulo, regra associada e o botao de mostrar (com JS)', async ({ page }) => {
  await page.goto(`/redefinir-senha?token=${TOKENS.senhaValido}`);
  const campo = page.getByLabel('Senha', { exact: true });
  await expect(campo).toHaveAttribute('autocomplete', 'new-password');
  await expect(campo).toHaveAttribute('aria-describedby', 'senha-regra');
  const mostrar = page.getByRole('button', { name: 'Mostrar a senha' });
  await mostrar.click();
  await expect(campo).toHaveAttribute('type', 'text');
  await expect(mostrar).toHaveAttribute('aria-pressed', 'true');
});
