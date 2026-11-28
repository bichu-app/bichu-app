// NENHUM ENFEITE POR CIMA DE CONTEUDO, provado pelo DOM renderizado.
//
// O defeito que este arquivo impede de voltar (cliente, 28/11/2026: "tem
// elemento sobrepondo o conteudo da pagina na parte do em pets, perdido e
// achado a 5km"): o `.blob--1` da secao de vantagens pintava POR CIMA de um
// cartao. Leitura de CSS nao pega isso; quem pega e perguntar ao navegador,
// com `document.elementFromPoint`, quem esta pintado no centro de cada linha
// de texto, de cada imagem e de cada cartao.
//
// DUAS ARMADILHAS, as duas ja pisadas ao escrever isto:
//
//  1. `.blob` tem `pointer-events: none`, e `elementFromPoint` PULA quem tem
//     isso. A sonda injeta `pointer-events: auto` em tudo antes de medir.
//  2. A CSP do site BLOQUEIA `<style>` injetado, e a injecao falha calada: a
//     sonda fica cega e aprova qualquer coisa. Por isso o contexto roda com
//     `bypassCSP`, e a sonda CONFERE pelo estilo computado que os enfeites
//     ficaram visiveis para ela; se nao ficaram, o caso reprova.
//
// A ISCA (ultimo caso) poe um blob por cima de proposito e exige que a sonda
// acuse. Sem ela, "zero achados" nao distingue pagina certa de sonda cega.
//
// O nome do arquivo comeca por `institucional` para os DOIS projetos o
// rodarem: `celular` (390 px) e `computador` (1440 px), que so casa
// `acessibilidade|institucional`.
import { test, expect, type Page } from '@playwright/test';

test.use({ bypassCSP: true, reducedMotion: 'reduce' });

const PAGINAS = ['/', '/comunidade', '/como-funciona', '/para-profissionais', '/sobre', '/contato'];

type Sonda = { enfeites: number; cegos: number; medidos: number; achados: string[] };

async function sondar(page: Page): Promise<Sonda> {
  // Rola a pagina inteira antes: imagem `loading="lazy"` so ganha tamanho
  // depois de carregar, e a medida tem de ser a da pagina pronta.
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < altura; y += 600) await page.evaluate((v) => window.scrollTo(0, v), y);
  return page.evaluate(() => {
    const ENFEITE = '.blob, .divisor-onda, .trilha-patinhas, .selo-manuscrito, .selo-frase';
    const CARTAO = 'img, li, article, .m-cartao, .demo, .vantagem, .celular, .palco, .botao';
    const estilo = document.createElement('style');
    estilo.textContent = '*, *::before, *::after { pointer-events: auto !important; }';
    document.head.append(estilo);
    const enfeites = [...document.querySelectorAll(ENFEITE)];
    const cegos = enfeites.filter((e) => getComputedStyle(e).pointerEvents !== 'auto').length;

    const alvos = new Set<Element>();
    for (const raiz of document.querySelectorAll('header, main, footer')) {
      const andar = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
      while (andar.nextNode()) {
        const no = andar.currentNode;
        if (no.textContent?.trim() && no.parentElement) alvos.add(no.parentElement);
      }
      for (const e of raiz.querySelectorAll(CARTAO)) alvos.add(e);
    }

    const nome = (e: Element) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}`;
    const achados = new Set<string>();
    let medidos = 0;
    for (const alvo of alvos) {
      if (alvo.closest(ENFEITE) || alvo.closest('.sr-only, .pular-para-conteudo')) continue;
      // Dentro de <details> fechado (o menu do celular) nada e pintado, mas o
      // elemento ainda devolve caixa: `checkVisibility` e quem sabe disso.
      if (!alvo.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true })) continue;
      alvo.scrollIntoView({ block: 'center', inline: 'nearest' });
      const caixas = [...alvo.getClientRects()].filter((c) => c.width > 1 && c.height > 1);
      if (caixas.length === 0) continue;
      medidos += 1;
      const pontos = caixas.map((c) => [c.left + c.width / 2, c.top + c.height / 2] as const);
      if (alvo.matches(CARTAO)) {
        const g = alvo.getBoundingClientRect();
        for (const [fx, fy] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]] as const) pontos.push([g.left + g.width * fx, g.top + g.height * fy]);
      }
      for (const [x, y] of pontos) {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const cima = document.elementFromPoint(x, y);
        if (!cima) continue;
        const enfeite = cima.closest(ENFEITE);
        // A onda de uma secao e pseudo-elemento, e responde pelo nome da secao
        // dona: secao que NAO contem o alvo, por cima dele, e onda de vizinha.
        const secaoAlheia = cima.matches('section, .hero, .secao') && !cima.contains(alvo);
        if (enfeite || secaoAlheia) {
          achados.add(`${nome(alvo)} "${(alvo.textContent ?? '').trim().slice(0, 40)}" coberto por ${nome(enfeite ?? cima)}`);
          break;
        }
      }
    }
    estilo.remove();
    return { enfeites: enfeites.length, cegos, medidos, achados: [...achados] };
  });
}

for (const rota of PAGINAS) {
  test(`nenhum enfeite por cima de texto, imagem ou cartao: ${rota}`, async ({ page }) => {
    await page.goto(rota);
    const r = await sondar(page);
    expect(r.enfeites, 'a pagina nao tem enfeite nenhum: o seletor da sonda envelheceu').toBeGreaterThan(0);
    expect(r.cegos, 'enfeite que a sonda nao enxerga (pointer-events: none)').toBe(0);
    expect(r.medidos, 'a sonda nao mediu quase nada').toBeGreaterThan(20);
    expect(r.achados).toEqual([]);
  });
}

test('ISCA: um blob posto por cima de proposito e acusado', async ({ page }) => {
  await page.goto('/');
  // O blob de vantagens esticado sobre a secao inteira e trazido para a frente:
  // e o defeito de 28/11/2026, exagerado para nao depender de onde ele cai.
  await page.addStyleTag({ content: '.vantagens .blob { z-index: 5 !important; inset: 0 !important; width: auto !important; height: auto !important; max-width: none !important; max-height: none !important; }' });
  const r = await sondar(page);
  expect(r.cegos).toBe(0);
  expect(r.achados.filter((a) => a.includes('coberto por span.blob.blob--1')).length, 'a sonda deixou passar um blob por cima do conteudo').toBeGreaterThan(0);
});
