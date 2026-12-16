// O DESENHO de /redefinir-senha (15/12/2026): a pagina saiu do layout antigo
// (`Publica`) para o `Conta`, na linguagem do site novo. O que `conta.spec.ts`
// cobra continua la (status, textos, a senha que nunca volta no HTML). Aqui
// fica o que o desenho promete, estado por estado e em duas larguras:
//
//   - todo texto mora no cartao, e nenhum enfeite passa por cima de texto;
//   - nenhum enfeite fica meio escondido atras do cartao ou da ilustracao;
//   - nada estoura a largura da tela;
//   - as fontes do handoff carregam com a CSP fechada;
//   - a pagina e clara mesmo com o sistema em modo escuro;
//   - teclado: ordem de tabulacao e foco visivel;
//   - o erro de senha fraca fica amarrado ao campo;
//   - axe WCAG 2.1 AA (contraste incluido) nos estados que so um POST alcanca.
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { SENHAS, TOKENS, limparPedidos, semChamadaForaDoContrato } from './apoio.ts';

test.beforeEach(async ({ request }) => limparPedidos(request));
test.afterEach(async ({ request }) => semChamadaForaDoContrato(request));

const FORMULARIO = `/redefinir-senha?token=${TOKENS.senhaValido}`;

async function enviar(page: Page, senha: string) {
  await page.goto(FORMULARIO);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  // O `load` e o do documento final: depois de salvar ha um 303 no caminho, e
  // esperar a resposta do POST devolveria a pagina antes da tela de sucesso.
  await Promise.all([page.waitForEvent('load'), page.locator('.conta-cartao button[type="submit"]').click()]);
}

const ESTADOS: [string, (page: Page) => Promise<unknown>, string][] = [
  ['formulario', (page) => page.goto(FORMULARIO), 'Criar uma senha nova'],
  ['senha fraca', (page) => enviar(page, SENHAS.vazada), 'Criar uma senha nova'],
  ['nao sabemos se salvou', (page) => enviar(page, SENHAS.perdida), 'Não sabemos se a senha nova foi salva.'],
  ['senha salva', (page) => enviar(page, SENHAS.boa), 'Senha alterada.'],
  ['link expirado', (page) => page.goto(`/redefinir-senha?token=${TOKENS.senhaVencido}`), 'Este link expirou.'],
  ['sem token', (page) => page.goto('/redefinir-senha'), 'Este link expirou.'],
  ['nao conferiu', (page) => page.goto(`/redefinir-senha?token=${TOKENS.senhaLento}`), 'Não conseguimos conferir o seu link.'],
];

const LARGURAS = [
  { nome: 'celular', width: 375, height: 812 },
  { nome: 'computador', width: 1280, height: 800 },
];

type Achados = { foraDoCartao: string[]; cobertos: string[]; meioEscondidos: string[]; rolagem: number; janela: number };

/** Mede, no navegador, as tres promessas de geometria do desenho. */
function medir(page: Page): Promise<Achados> {
  return page.evaluate(() => {
    const cartao = document.querySelector('.conta-cartao');
    const nome = (e: Element) => `${e.tagName.toLowerCase()}.${e.getAttribute('class') ?? ''} "${(e.textContent ?? '').trim().slice(0, 24)}"`;
    const textos = [...document.querySelectorAll('main :is(h1, h2, p, label, input:not([type="hidden"]), button, a)')].filter((e) =>
      e.checkVisibility({ visibilityProperty: true }) && !e.closest('.sr-only, [aria-hidden="true"]'));

    // 1. Todo texto do miolo mora dentro do cartao.
    const foraDoCartao = textos.filter((e) => !cartao?.contains(e)).map(nome);

    // 2. No centro e nos quatro cantos de cada texto, quem esta por cima e o
    //    proprio texto ou algo do cartao. Nunca um enfeite.
    //
    //    Os enfeites sao `pointer-events: none`, e `elementFromPoint` PULA quem
    //    nao recebe toque: sem religar o toque aqui, um enfeite pintado por cima
    //    do titulo passaria sem ser visto e esta medicao nao mediria nada. (Pelo
    //    CSSOM, que a CSP da pagina nao barra.)
    for (const e of document.querySelectorAll<HTMLElement | SVGElement>('.conta-enfeites, .conta-enfeites *, .conta-arte, .conta-arte *')) {
      e.style.pointerEvents = 'auto';
    }
    const cobertos: string[] = [];
    for (const e of textos) {
      e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      const pontos = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]];
      for (const [x, y] of pontos) {
        const topo = document.elementFromPoint(x ?? 0, y ?? 0);
        if (topo && !cartao?.contains(topo)) cobertos.push(`${nome(e)} coberto por ${nome(topo)}`);
      }
    }

    // 3. Folha e patinha aparecem inteiras: nenhuma cruza o cartao nem a ilustracao.
    const obstaculos = [cartao, document.querySelector('.conta-arte')]
      .filter((e): e is Element => e !== null && e.checkVisibility())
      .map((e) => e.getBoundingClientRect());
    const meioEscondidos = [...document.querySelectorAll('.conta-folha, .conta-pata')]
      .filter((e) => e.checkVisibility())
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return obstaculos.some((o) => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top);
      })
      .map(nome);

    return { foraDoCartao, cobertos, meioEscondidos, rolagem: document.documentElement.scrollWidth, janela: window.innerWidth };
  });
}

for (const largura of LARGURAS) {
  for (const [estado, abrir, h1] of ESTADOS) {
    test(`desenho da senha, ${estado}, ${largura.nome}: texto no cartao, enfeite fora do texto, nada estoura`, async ({ page }) => {
      await page.setViewportSize({ width: largura.width, height: largura.height });
      await abrir(page);
      await expect(page.locator('.conta-cartao h1')).toHaveText(h1);
      const m = await medir(page);
      expect(m.foraDoCartao, 'texto fora do cartao').toEqual([]);
      expect(m.cobertos, 'enfeite por cima de texto').toEqual([]);
      expect(m.meioEscondidos, 'enfeite meio escondido').toEqual([]);
      expect(m.rolagem, 'rolagem horizontal').toBeLessThanOrEqual(m.janela);
      // A ilustracao e enfeite: so entra quando ha coluna para ela.
      await expect(page.locator('.conta-arte')).toBeVisible({ visible: largura.width >= 905 });
    });
  }
}

test('desenho da senha: as fontes do handoff carregam e a CSP nao acusa nada', async ({ page }) => {
  const console_: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') console_.push(m.text()); });
  await page.goto(FORMULARIO);
  await page.evaluate(() => document.fonts.ready);
  const carregadas = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', '')));
  expect(carregadas).toContain('Plus Jakarta Sans');
  expect(carregadas).toContain('Inter');
  expect(console_.filter((t) => /Content Security Policy|violates/i.test(t))).toEqual([]);
  const familia = await page.locator('.conta-cartao h1').evaluate((e) => getComputedStyle(e).fontFamily);
  expect(familia).toMatch(/^"?Plus Jakarta Sans/);
});

test('desenho da senha: clara mesmo com o sistema em modo escuro', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(FORMULARIO);
  expect(await page.locator('meta[name="color-scheme"]').count()).toBe(0);
  const fundos = await page.evaluate(() => ({
    cartao: getComputedStyle(document.querySelector('.conta-cartao') as Element).backgroundColor,
    faixa: getComputedStyle(document.querySelector('.conta') as Element).backgroundColor,
  }));
  expect(fundos).toEqual({ cartao: 'rgb(255, 255, 255)', faixa: 'rgb(255, 247, 232)' });
});

test('desenho da senha: ordem de tabulacao e foco visivel em cada parada', async ({ page }) => {
  await page.goto(FORMULARIO);
  const paradas = ['Pular para o conteúdo', 'Bichu, página inicial', 'Senha', 'Mostrar a senha', 'Salvar a senha nova', 'Termos de uso', 'Privacidade'];
  for (const esperado of paradas) {
    await page.keyboard.press('Tab');
    const foco = page.locator(':focus');
    const rotulo = await foco.evaluate((e) =>
      e.getAttribute('aria-label') ?? (e instanceof HTMLInputElement ? (e.labels?.[0]?.textContent ?? '') : (e.textContent ?? '')));
    expect(rotulo.trim()).toBe(esperado);
    expect(await foco.evaluate((e) => getComputedStyle(e).outlineStyle), `foco em ${esperado}`).toBe('solid');
  }
});

test('desenho da senha: o erro de senha fraca fica amarrado ao campo, e o foco volta para ele', async ({ page }) => {
  await enviar(page, SENHAS.vazada);
  const campo = page.getByLabel('Senha', { exact: true });
  await expect(campo).toHaveAttribute('aria-invalid', 'true');
  await expect(campo).toHaveAttribute('aria-describedby', 'senha-erro senha-regra');
  await expect(campo).toHaveAttribute('autocomplete', 'new-password');
  await expect(campo).toBeFocused();
  await expect(page.locator('#senha-erro')).toHaveText('Essa senha já apareceu em vazamentos de outros sites. Escolha outra.');
  await expect(page.locator('#senha-regra')).toHaveText('Pelo menos 10 caracteres.');
});

// `acessibilidade.spec.ts` passa o axe no formulario e no link expirado, que um
// GET alcanca. Estes quatro so aparecem depois de um POST ou de uma falha.
const SO_POR_POST: [string, (page: Page) => Promise<unknown>][] = [
  ['senha fraca', (page) => enviar(page, SENHAS.vazada)],
  ['nao sabemos se salvou', (page) => enviar(page, SENHAS.perdida)],
  ['senha salva', (page) => enviar(page, SENHAS.boa)],
  ['nao conferiu', (page) => page.goto(`/redefinir-senha?token=${TOKENS.senhaLento}`)],
];
for (const [estado, abrir] of SO_POR_POST) {
  test(`axe WCAG 2.1 AA na senha, ${estado}`, async ({ page }) => {
    await abrir(page);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
}
