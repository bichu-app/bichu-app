// O DESAFIO ANTI-ROBO DOS DOIS FORMULARIOS PUBLICOS (cliente, 19/12/2026;
// ADR-0034 emenda 1), com JavaScript.
//
// O site de 4324 tem chave de site (de mentira); o de 4322, nao. O script do
// Google NUNCA e baixado: `page.route` o troca por um duble que responde como o
// `grecaptcha.enterprise` (ready + execute), ou o derruba, como um bloqueador.
// O mock da API faz o que a API faz com `X-Captcha-Token` (ver servidor-mock).
//
// O que cada caso impede:
//   1. o token colhido no navegador nao chegar a API, ou chegar o de outra acao;
//   2. o Google carregar para quem so le a pagina;
//   3. o script bloqueado mandar o formulario sem token, ou apagar o que a
//      pessoa escreveu;
//   4. a recusa do servidor (nota baixa) virar "fora do ar" ou formulario vazio;
//   5. a CSP admitir o Google fora das duas paginas, ou nao admitir nelas;
//   6. o site sem chave carregar o Google, ou deixar de mandar o token de
//      desenvolvimento que a API local aceita.
import { test, expect, type Page, type Route } from '@playwright/test';
import { COM_DESAFIO, DESAFIO, limparPedidos, pedidos, semChamadaForaDoContrato } from './apoio.ts';

const GOOGLE = /^https:\/\/(www\.google\.com|www\.gstatic\.com|recaptcha\.google\.com)\//;

/**
 * O duble do `enterprise.js`. O token carrega a ACAO pedida, para o teste
 * conferir que cada formulario pede a sua. `fixo` troca o token por um valor
 * (o que o mock reprova, por exemplo).
 */
function dubleDoGoogle(fixo?: string): string {
  const token = fixo === undefined ? '`token-do-duble-${o.action}-0123456789`' : JSON.stringify(fixo);
  return `window.grecaptcha = { enterprise: {
    ready: (fn) => setTimeout(fn, 0),
    execute: (chave, o) => Promise.resolve(${token}),
  } };`;
}

/** Liga o duble (ou o bloqueio) e devolve a lista de pedidos ao Google que o navegador fez. */
async function google(page: Page, modo: 'duble' | 'bloqueado' | { fixo: string }): Promise<string[]> {
  const vistos: string[] = [];
  await page.route(GOOGLE, async (rota: Route) => {
    vistos.push(rota.request().url());
    if (modo === 'bloqueado') return rota.abort('blockedbyclient');
    return rota.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: dubleDoGoogle(typeof modo === 'object' ? modo.fixo : undefined),
    });
  });
  return vistos;
}

async function preencherContato(page: Page) {
  await page.getByRole('radio', { name: 'Encontrei um pet' }).check();
  await page.getByLabel('Seu nome').fill('Pessoa de Teste');
  await page.getByLabel('E-mail', { exact: true }).fill('pessoa@exemplo.invalid');
  await page.locator('textarea[name="mensagem"]').fill('Achei um cachorro caramelo na praça, ele está comigo.');
}

async function preencherEstabelecimento(page: Page) {
  await page.getByLabel('Nome do estabelecimento').fill('Clínica de Teste');
  await page.getByLabel('Tipo de negócio').selectOption({ index: 1 });
  await page.getByLabel('Cidade').fill('São Paulo');
  await page.getByLabel('Estado (UF)').fill('SP');
  await page.getByLabel('Site ou @ do Instagram').fill('@clinica.de.teste');
  await page.getByLabel('E-mail de contato').fill('clinica@exemplo.invalid');
}

test.beforeEach(async ({ request }) => {
  await limparPedidos(request);
});

test('contato COM chave: o Google so carrega quando a pessoa comeca a preencher, e o token chega a API', async ({ page, request }) => {
  const vistos = await google(page, 'duble');
  await page.goto(`${COM_DESAFIO}/contato`);
  await page.waitForLoadState('networkidle');
  expect(vistos, 'o Google carregou para quem so leu a pagina').toEqual([]);

  await preencherContato(page);
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(page.getByRole('heading', { name: 'Mensagem recebida' })).toBeVisible();

  expect(vistos.some((u) => u.startsWith('https://www.google.com/recaptcha/enterprise.js?render=chave-de-site-de-mentira-do-e2e'))).toBe(true);
  const envios = (await pedidos(request)).filter((p) => p.operacao === 'submitContactMessage');
  expect(envios).toHaveLength(1);
  expect(envios[0]?.cabecalhos['x-captcha-token']).toBe('token-do-duble-site_contact-0123456789');
  // O token e do cabecalho, e nao do corpo: o corpo e fechado (`recusarCampoDesconhecido`).
  expect(Object.keys(envios[0]?.corpo as object).sort()).toEqual(['email', 'message', 'name', 'reason']);
  await semChamadaForaDoContrato(request);
});

test('estabelecimentos COM chave: o token pedido e o da acao deste formulario', async ({ page, request }) => {
  await google(page, 'duble');
  await page.goto(`${COM_DESAFIO}/estabelecimentos#cadastro`);
  await preencherEstabelecimento(page);
  await page.getByRole('button', { name: 'Enviar cadastro' }).click();
  await expect(page.locator('.form-enviado')).toBeVisible();

  const envios = (await pedidos(request)).filter((p) => p.operacao === 'submitEstablishmentInterest');
  expect(envios).toHaveLength(1);
  expect(envios[0]?.cabecalhos['x-captcha-token']).toBe('token-do-duble-site_establishment_interest-0123456789');
});

test('script do Google BLOQUEADO: nada sai, a pessoa le por que, e o que escreveu continua ali', async ({ page, request }) => {
  await google(page, 'bloqueado');
  await page.goto(`${COM_DESAFIO}/contato`);
  await preencherContato(page);
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();

  const aviso = page.getByRole('alert');
  await expect(aviso).toContainText('Não conseguimos carregar a verificação anti-robô do Google');
  await expect(aviso).toContainText('oi@bichu.app');
  await expect(page.locator('textarea[name="mensagem"]')).toHaveValue('Achei um cachorro caramelo na praça, ele está comigo.');
  await expect(page.getByLabel('Seu nome')).toHaveValue('Pessoa de Teste');
  await expect(page.getByRole('button', { name: 'Enviar mensagem' })).not.toHaveAttribute('aria-busy', 'true');
  expect((await pedidos(request)).filter((p) => p.operacao === 'submitContactMessage')).toEqual([]);
});

test('o servidor recusa o token (nota baixa): 403, o aviso diz o que fazer, e o formulario volta preenchido', async ({ page, request }) => {
  await google(page, { fixo: DESAFIO.recusado });
  await page.goto(`${COM_DESAFIO}/contato`);
  await preencherContato(page);
  const [resposta] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/contato') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Enviar mensagem' }).click(),
  ]);
  expect(resposta.status()).toBe(403);
  await expect(page.getByRole('alert')).toContainText('Não conseguimos confirmar que foi uma pessoa que enviou');
  await expect(page.locator('textarea[name="mensagem"]')).toHaveValue('Achei um cachorro caramelo na praça, ele está comigo.');
  await expect(page.getByLabel('E-mail', { exact: true })).toHaveValue('pessoa@exemplo.invalid');
  const envios = (await pedidos(request)).filter((p) => p.operacao === 'submitContactMessage');
  expect(envios.map((p) => p.cabecalhos['x-captcha-token'])).toEqual([DESAFIO.recusado]);
});

test('aviso do Google ao pe do botao, com os dois links, nas DUAS paginas com chave', async ({ page }) => {
  await google(page, 'duble');
  for (const rota of ['/contato', '/estabelecimentos']) {
    await page.goto(`${COM_DESAFIO}${rota}`);
    const nota = page.locator('form p.form__nota', { hasText: 'Este site é protegido pelo reCAPTCHA' });
    await expect(nota, rota).toBeVisible();
    await expect(nota.getByRole('link', { name: 'Política de Privacidade' }), rota).toHaveAttribute('href', /^https:\/\/policies\.google\.com\/privacy/);
    await expect(nota.getByRole('link', { name: 'Termos de Serviço' }), rota).toHaveAttribute('href', /^https:\/\/policies\.google\.com\/terms/);
  }
});

test('CSP: o Google entra SO nas duas paginas de formulario, e so com chave', async ({ request }) => {
  const csp = async (url: string) => (await request.get(url)).headers()['content-security-policy'] ?? '';
  for (const rota of ['/contato', '/estabelecimentos']) {
    const comChave = await csp(`${COM_DESAFIO}${rota}`);
    expect(comChave, rota).toMatch(/script-src[^;]*'self'[^;]*https:\/\/www\.google\.com\/recaptcha\//);
    expect(comChave, rota).toMatch(/script-src[^;]*https:\/\/www\.gstatic\.com\/recaptcha\//);
    expect(comChave, rota).toMatch(/frame-src https:\/\/www\.google\.com\/recaptcha\/ https:\/\/recaptcha\.google\.com\/recaptcha\//);
    expect(comChave, rota).toContain("frame-ancestors 'none'");
    expect(comChave, rota).not.toContain('unsafe-inline');
    expect(await csp(rota), `${rota} sem chave`).not.toContain('google');
  }
  // Pagina do servidor que nao e formulario, no MESMO site com chave.
  expect(await csp(`${COM_DESAFIO}/t/codigo-que-nao-existe`)).not.toContain('google');
});

test('SEM chave: nada do Google, nenhum aviso sobre ele, e o token de desenvolvimento vai a API', async ({ page, request }) => {
  const vistos = await google(page, 'duble');
  await page.goto('/contato');
  await expect(page.locator('form[data-desafio-chave]')).toHaveCount(0);
  await expect(page.getByText('Este site é protegido pelo reCAPTCHA')).toHaveCount(0);
  await preencherContato(page);
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(page.getByRole('heading', { name: 'Mensagem recebida' })).toBeVisible();
  expect(vistos).toEqual([]);
  const envios = (await pedidos(request)).filter((p) => p.operacao === 'submitContactMessage');
  expect(envios.map((p) => p.cabecalhos['x-captcha-token'])).toEqual(['desenvolvimento-sem-chave-de-captcha']);
});
