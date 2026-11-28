// AS REGRAS DURAS DO MOVIMENTO (28/11/2026), cada uma com o seu caso:
//
//  1. com JavaScript, quem esta abaixo da dobra espera escondido e APARECE ao
//     rolar; quem ja esta na tela nunca e escondido;
//  2. com `prefers-reduced-motion: reduce`, nada e escondido e nada anima;
//  3. as maquetes sao decoracao com alternativa em texto: `role="img"` com
//     nome acessivel, e sem link nem botao dentro.
//  4. texto nunca fica meio transparente: o contraste passa em QUALQUER
//     instante das animacoes, e nao so no instante em que o `axe` calha de
//     olhar.
//
// A regra "sem JavaScript todo conteudo aparece" mora em `sem-js.spec.ts`,
// que e o unico projeto com o script desligado.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PAGINAS = ['/', '/comunidade', '/como-funciona', '/para-profissionais', '/sobre', '/contato'];

test('com JS: o que esta abaixo da dobra espera, e aparece ao rolar', async ({ page }) => {
  await page.goto('/');
  // Controle positivo: o script rodou e escondeu ALGUEM. Sem isto, "nada
  // escondido no fim" passaria tambem com o script quebrado.
  await expect.poll(() => page.locator('.entra--espera').count()).toBeGreaterThan(0);
  // O heroi esta na tela e nunca espera.
  await expect(page.locator('.hero .entra--espera')).toHaveCount(0);
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= altura; y += 500) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(40);
  }
  await expect(page.locator('.entra--espera')).toHaveCount(0);
  expect(await page.locator('.entra--chegou').count()).toBeGreaterThan(0);
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('nada e escondido e nada anima', async ({ page }) => {
    for (const rota of PAGINAS) {
      await page.goto(rota);
      await page.waitForLoadState('load');
      await expect(page.locator('.entra--espera'), rota).toHaveCount(0);
      const rodando = await page.evaluate(() => document.getAnimations().length);
      expect(rodando, `${rota}: animacao rodando com movimento reduzido`).toBe(0);
    }
  });
  test('as maquetes ficam paradas no estado final e legivel', async ({ page }) => {
    await page.goto('/');
    // A aba Eventos e a que fica, e as outras duas nao aparecem.
    const paineis = await page.locator('.celular__lista').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity));
    expect(paineis).toEqual(['1', '0', '0']);
    // O fim de cada historia: publicacao curtida, pedido enviado, aviso dado.
    for (const seletor of ['.publicacao--1 .contagem .troca--depois', '.pedido__enviado', '.achado__pronto', '.resultado', '.busca__termo .letra']) {
      const opacidades = await page.locator(seletor).evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity));
      expect(opacidades.length, seletor).toBeGreaterThan(0);
      expect(new Set(opacidades), seletor).toEqual(new Set(['1']));
    }
  });
});

test('as maquetes sao figura com descricao, sem link nem botao dentro', async ({ page }) => {
  await page.goto('/');
  const maquetes = page.locator('.celular, .palco');
  await expect(maquetes).toHaveCount(5);
  for (const m of await maquetes.all()) {
    await expect(m).toHaveAttribute('role', 'img');
    expect(((await m.getAttribute('aria-label')) ?? '').length).toBeGreaterThan(40);
    await expect(m.locator('a, button, input, [tabindex]')).toHaveCount(0);
  }
  // E o rotulo que o cliente mandou tirar nao volta.
  await expect(page.getByText('Exemplo ilustrativo')).toHaveCount(0);
});

// O CONTRASTE NAO PODE DEPENDER DO INSTANTE. O caso de `acessibilidade.spec.ts`
// roda o `axe` uma vez, logo depois da carga, e a pagina tem animacao: na
// primeira subida desta frente ele passou na maquina de quem escreveu e
// REPROVOU na esteira, em `color-contrast` no manuscrito do heroi, porque la o
// `axe` olhou no meio de um fade. Um portao que depende da velocidade da
// maquina nao e portao.
//
// Este caso tira a sorte da conta: pausa TODAS as animacoes da pagina e as poe
// no mesmo instante, de 50 ms ate o fim do ciclo mais longo (12 s), e roda o
// contraste em cada um. Os primeiros instantes sao mais juntos porque a
// entrada do heroi dura pouco mais de um segundo.
//
// CONTROLE POSITIVO, medido em 28/11/2026: contra a construcao de ANTES do
// conserto (texto do heroi e das maquetes entrando com fade) este caso
// reprovou; os instantes e os elementos estao no corpo do PR.
test('o contraste passa em qualquer instante das animacoes', async ({ page }) => {
  test.setTimeout(120_000);
  const instantes = [50, 150, 300, 450, 600, 800, 1000, 1300];
  for (let t = 1600; t <= 12_000; t += 400) instantes.push(t);
  for (const rota of ['/', '/sobre']) {
    await page.goto(rota);
    await page.waitForLoadState('load');
    const reprovados: string[] = [];
    for (const t of instantes) {
      const quantas = await page.evaluate((ms) => {
        const todas = document.getAnimations();
        for (const a of todas) {
          a.pause();
          a.currentTime = ms;
        }
        return todas.length;
      }, t);
      expect(quantas, `${rota}: nenhuma animacao na pagina, o caso nao mede nada`).toBeGreaterThan(0);
      const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      for (const v of r.violations) for (const n of v.nodes) reprovados.push(`${t} ms: ${n.target.join(' ')}`);
    }
    expect(reprovados, rota).toEqual([]);
  }
});
