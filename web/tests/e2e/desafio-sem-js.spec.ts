// O DESAFIO ANTI-ROBO SEM JAVASCRIPT (ADR-0034 emenda 1). Sem script nao ha
// token, e o envio e recusado pela API como o de um robo: e o preco aceito do
// pedido do cliente. O que este arquivo impede e a recusa ser MUDA: a pagina
// tem de voltar preenchida e dizer o que fazer, com a saida por e-mail.
import { test, expect } from '@playwright/test';
import { COM_DESAFIO, limparPedidos, pedidos } from './apoio.ts';

test('sem JS, com chave: 403, o aviso diz o que fazer, e nada do que foi escrito se perde', async ({ page, request }) => {
  await limparPedidos(request);
  // O botao fica abaixo da dobra no celular, e o site rola com
  // `scroll-behavior: smooth`. Sem JavaScript, o Playwright nao ve a rolagem
  // suave assentar e o clique esperava o botao "ficar estavel" ate o tempo
  // limite (medido: 3 de 6 repeticoes, e 6 de 6 numa sonda). Movimento
  // reduzido e a preferencia que o proprio site respeita (`auto`).
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${COM_DESAFIO}/contato`);
  await page.getByRole('radio', { name: 'Encontrei um pet' }).check();
  await page.getByLabel('Seu nome').fill('Pessoa de Teste');
  await page.getByLabel('E-mail', { exact: true }).fill('pessoa@exemplo.invalid');
  await page.locator('textarea[name="mensagem"]').fill('Achei um cachorro caramelo na praça.');
  const [resposta] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/contato') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Enviar mensagem' }).click(),
  ]);
  expect(resposta.status()).toBe(403);
  const aviso = page.getByRole('alert');
  await expect(aviso).toContainText('Confira se o JavaScript está ligado');
  await expect(aviso).toContainText('oi@bichu.app');
  await expect(page.locator('textarea[name="mensagem"]')).toHaveValue('Achei um cachorro caramelo na praça.');
  await expect(page.getByLabel('Seu nome')).toHaveValue('Pessoa de Teste');
  await expect(page.getByRole('radio', { name: 'Encontrei um pet' })).toBeChecked();

  // A API recebeu o pedido SEM token, e recusou: nada foi gravado la.
  const envios = (await pedidos(request)).filter((p) => p.operacao === 'submitContactMessage');
  expect(envios).toHaveLength(1);
  expect(envios[0]?.cabecalhos['x-captcha-token'] ?? '').toBe('');
});
