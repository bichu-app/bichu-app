// O toque unico sem JavaScript (ADR-0028, item 10.7; docs/04-seguranca.md D31):
// o aviso pela tag concluido com o script desligado no navegador.
import { test, expect } from '@playwright/test';
import { CODIGOS, SENHAS, TOKENS, limparPedidos, pedidos, semChamadaForaDoContrato } from './apoio.ts';

test.beforeEach(async ({ request }) => limparPedidos(request));
test.afterEach(async ({ request }) => semChamadaForaDoContrato(request));

test('sem JS: o JavaScript esta mesmo desligado', async ({ page }) => {
  await page.goto(`/t/${CODIGOS.perdido}`);
  // Com JS, o script de envio revela este botao; sem JS ele continua escondido.
  await page.goto(`/redefinir-senha?token=${TOKENS.senhaValido}`);
  await expect(page.getByRole('button', { name: 'Mostrar a senha' })).toBeHidden();
});

test('sem JS: avisar o tutor pela tag, um toque', async ({ page, request }) => {
  await page.goto(`/t/${CODIGOS.perdido}`);
  await page.getByRole('button', { name: 'Avisar o tutor' }).click();
  await expect(page.locator('h1')).toHaveText('Pronto. O tutor de Thor foi avisado.');
  const avisos = (await pedidos(request)).filter((p) => p.operacao === 'createFoundReportFromTag');
  expect(avisos).toHaveLength(1);
  expect(avisos[0]?.corpo).toEqual({});
});

test('sem JS: depois da falha, "Tentar de novo" reenvia com a MESMA Idempotency-Key', async ({ page, request }) => {
  await page.goto(`/t/${CODIGOS.avisoLento}`);
  await page.getByRole('button', { name: 'Avisar o tutor' }).click();
  await expect(page.locator('h1')).toHaveText('Não conseguimos avisar o tutor.');
  await expect(page.getByText(`/t/${CODIGOS.avisoLento}`)).toBeVisible();
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.locator('h1')).toHaveText('Não conseguimos avisar o tutor.');
  const chaves = (await pedidos(request)).filter((p) => p.operacao === 'createFoundReportFromTag').map((p) => p.cabecalhos['idempotency-key']);
  expect(chaves).toHaveLength(2);
  expect(chaves[0]).toBe(chaves[1]);
});

test('sem JS: procurar o codigo digitado', async ({ page }) => {
  await page.goto('/t');
  await page.getByLabel('Código da tag').fill(CODIGOS.perdido);
  await page.getByRole('button', { name: 'Procurar este código' }).click();
  await expect(page.locator('h1')).toHaveText('Thor');
});

test('sem JS: confirmar o e-mail e criar a senha nova', async ({ page }) => {
  await page.goto(`/verificar-email?token=${TOKENS.emailValido}`);
  await page.getByRole('button', { name: 'Confirmar meu e-mail' }).click();
  await expect(page.locator('h1')).toHaveText('E-mail confirmado.');
  // Sem JS a confirmacao tambem termina num GET, sem o token no endereco.
  expect(new URL(page.url()).search).toBe('?feito=1');
  expect((await page.reload())?.request().method()).toBe('GET');
  await expect(page.locator('h1')).toHaveText('E-mail confirmado.');
  await page.goto(`/redefinir-senha?token=${TOKENS.senhaValido}`);
  await page.getByLabel('Senha', { exact: true }).fill(SENHAS.boa);
  await page.getByRole('button', { name: 'Salvar a senha nova' }).click();
  await expect(page.locator('h1')).toHaveText('Senha alterada.');
  // Sem JS o sucesso tambem termina num GET, sem o token no endereco, e
  // recarregar mostra a mesma tela.
  expect(new URL(page.url()).search).toBe('?feito=1');
  expect((await page.reload())?.request().method()).toBe('GET');
  await expect(page.locator('h1')).toHaveText('Senha alterada.');
});

test('sem JS: o menu do celular abre (details)', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Menu', { exact: true }).click();
  await expect(page.locator('.nav-mobile__painel').getByRole('link', { name: 'Sobre' })).toBeVisible();
});

// A REGRA DO MOVIMENTO (28/11/2026): sem JavaScript, TODO o conteudo aparece.
// A entrada ao rolar esconde quem esta abaixo da dobra, e quem esconde e o
// script (`src/scripts/entrada.ts`); o CSS sozinho nao pode esconder nada.
// As animacoes do heroi sao de CSS e terminam sozinhas, entao o caso espera
// as que tem fim. As pecas de DENTRO das maquetes ficam de fora: la a
// opacidade zero e o desenho (a aba que nao e a da vez, o estado de antes do
// toque), e a maquete inteira e `role="img"`.
//
// CONTEUDO, AQUI, E TEXTO E IMAGEM COM ALTERNATIVA EM TEXTO. Imagem de
// `alt=""` e enfeite por definicao, e o CSS pode esconder enfeite no telefone
// com ou sem JavaScript: e o caso do desenho grande do heroi de `contato`, que
// so aparece a partir de 905 px. Este caso roda a 390 px e acusou exatamente
// esse desenho na primeira vez que ele existiu; por isso a imagem sem
// alternativa saiu do seletor, e so ela.
test('sem JS: todo o conteudo das paginas institucionais aparece', async ({ page }) => {
  for (const rota of ['/', '/sobre', '/recursos', '/estabelecimentos', '/contato']) {
    await page.goto(rota);
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
    const escondidos = await page.evaluate(() =>
      [...document.querySelectorAll('main :is(h1, h2, h3, h4, p, li, a, img:not([alt=""]), article)')]
        // `details` fechado e acordeao NATIVO: sem JS o conteudo e alcancavel por
        // clique no summary (este mesmo arquivo trata <details> como valido, no
        // menu do celular). A regra de 28/11 proibe esconder por SCRIPT, nao o
        // recolhimento nativo do FAQ de Recursos.
        .filter((e) => !e.closest('[role="img"], [aria-hidden="true"], .sr-only, details:not([open])'))
        .filter((e) => !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        .map((e) => `${e.tagName.toLowerCase()}.${e.className} "${(e.textContent ?? '').trim().slice(0, 30)}"`),
    );
    expect(escondidos, rota).toEqual([]);
    await expect(page.locator('.entra--espera, .entra--chegou'), rota).toHaveCount(0);
  }
});
