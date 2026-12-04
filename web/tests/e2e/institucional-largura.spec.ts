// NENHUMA SECAO MEIO VAZIA E NENHUMA GRADE COM CELULA ORFA, medido no DOM
// renderizado das oito paginas institucionais.
//
// O defeito que este arquivo impede de voltar (cliente, 03/12/2026: "olha como
// as paginas tem espacos em branco, como falta conteudo, como esta feio,
// desalinhado"). As sete capturas dele mostravam a mesma coisa de quatro
// jeitos: coluna de texto com a outra metade da largura em branco, tres
// cartoes numa grade de duas colunas, cartoes de alturas diferentes na mesma
// fileira e o texto legal colado a esquerda com 800 px vazios ao lado.
//
// O QUE SE MEDE, em cada `section` de `main`:
//
//  1. FAIXAS. Os filhos diretos da secao que se sobrepoem na vertical formam
//     uma faixa (texto de um lado e imagem do outro e UMA faixa; cabecalho em
//     cima e grade embaixo sao DUAS). Secao com um unico filho de conteudo e
//     medida pelos filhos dele.
//  2. COBERTURA. Em cada faixa, a uniao das caixas do que e pintado de verdade
//     (linha de texto, imagem, icone, maquete) precisa cobrir 85% da largura
//     interna da secao. FUNDO DE CARTAO NAO CONTA: cartao largo com texto so
//     na metade esquerda e o mesmo buraco, com moldura. Vao de ate 8% da
//     largura entre dois conteudos (a calha e o respiro dos cartoes) conta
//     como coberto. Nas pontas so fecha o respiro interno de UM cartao, ate
//     40 px de cada lado: sem isso, cartao de uma coluna no telefone (358 px
//     de largura, 24 px de respiro de cada lado) nasceria no limite dos 85%
//     por causa da moldura, e nao por falta de conteudo. Margem vazia maior
//     que isso nas pontas continua contando como buraco.
//     TEXTO QUE QUEBROU DE LINHA conta a medida do bloco dele: a franja a
//     direita de cada linha e de paragrafo, nao de layout. Texto de uma linha
//     so conta o que esta escrito.
//     ICONE PINTADO POR MASCARA e conteudo: elemento sem filho cujo
//     `mask-image` (dele ou do `::before`) nao e `none` conta pela caixa. Os
//     icones do site sao `span` vazios pintados assim, e sem esta regra a
//     sonda nao os veria.
//  3. FAIXA BAIXA FICA DE FORA: menos de 128 px de altura, que e um titulo de
//     ate duas linhas ou uma linha de botoes. O buraco que o cliente
//     fotografou tinha de 170 a 400 px de altura.
//  4. GRADE DE ITENS (tres ou mais filhos iguais, em grid ou flex com quebra):
//     toda linha tem a largura da mais larga, e os itens de uma mesma linha
//     tem a mesma altura.
//  5. TEXTO LEGAL (`.legal`) e a excecao declarada: no computador a coluna de
//     leitura nao enche a largura, de proposito, e o que se cobra e o PAR
//     indice + coluna estar CENTRALIZADO na pagina, com margens laterais
//     iguais. Centralizar so a coluna, com o indice a esquerda, deixava o
//     conjunto deslocado: 135 px de um lado e 400 do outro (medido em
//     03/12/2026 a 1440). Sem indice, o que se mede e a coluna sozinha.
//
// ENFEITE NAO E CONTEUDO: blob, onda e trilha de patinhas nao contam, e o
// texto so para leitor de tela tambem nao.
//
// AS ISCAS (ultimos casos) estragam a pagina de proposito e exigem que a sonda
// acuse. Sem elas, "zero achados" nao distingue pagina certa de sonda cega. A
// injecao de estilo precisa de `bypassCSP`, e cada isca CONFERE pelo estilo
// computado que a injecao pegou.
//
// O nome do arquivo comeca por `institucional` para os DOIS projetos o
// rodarem: `computador` (1440 px) e `celular` (390 px).
import { test, expect, type Page } from '@playwright/test';

test.use({ bypassCSP: true, reducedMotion: 'reduce' });

const PAGINAS = ['/', '/comunidade', '/como-funciona', '/para-profissionais', '/sobre', '/contato', '/termos', '/privacidade'];

type Medida = { secoes: number; faixas: number; grades: number; achados: string[] };

async function medir(page: Page): Promise<Medida> {
  // Rola a pagina inteira antes: imagem `loading="lazy"` so ganha tamanho
  // depois de carregar. `behavior: 'instant'` porque o padrao do site e
  // rolagem suave, e com ela `scrollTo` em laco nunca chega.
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < altura; y += 600) await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForLoadState('networkidle');

  return page.evaluate(() => {
    const COBERTURA_MINIMA = 0.85;
    const VAO_QUE_FECHA = 0.08;
    const FAIXA_BAIXA = 128;
    const RESPIRO_DA_PONTA = 40;
    const FORA = '.blob, .divisor-onda, .trilha-patinhas, .sr-only';
    const FOLHA = 'img, svg, video, canvas, input, select, textarea, button, [role="img"]';

    type Caixa = { l: number; r: number; t: number; b: number };
    const nome = (e: Element) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${[...e.classList].map((c) => `.${c}`).join('')}`;
    const pintado = (e: Element) => !e.closest(FORA) && e.checkVisibility({ visibilityProperty: true });

    /** As caixas do que e pintado de verdade dentro de `raiz`. Folha nao se desce: o que ha dentro de uma maquete ja esta na caixa dela. */
    function folhas(raiz: Node, caixas: Caixa[] = []): Caixa[] {
      const por = (c: DOMRect) => {
        if (c.width > 1 && c.height > 1) caixas.push({ l: c.left, r: c.right, t: c.top + scrollY, b: c.bottom + scrollY });
      };
      if (raiz.nodeType === Node.TEXT_NODE) {
        if (!raiz.textContent?.trim()) return caixas;
        const trecho = document.createRange();
        trecho.selectNodeContents(raiz);
        const linhas = [...trecho.getClientRects()].filter((c) => c.width > 1 && c.height > 1);
        // TEXTO QUE QUEBROU DE LINHA OCUPOU A MEDIDA DO BLOCO DELE: a sobra a
        // direita da ultima palavra de cada linha e franja de paragrafo, e nao
        // buraco de layout. Entao texto de mais de uma linha conta a largura
        // de conteudo do bloco que o contem. Texto de UMA linha conta so o que
        // esta escrito, e bloco estreito continua estreito: coluna de 640 px
        // numa secao de 1344 segue reprovando.
        const topos = new Set(linhas.map((c) => Math.round(c.top)));
        let bloco = raiz.parentElement;
        while (bloco && getComputedStyle(bloco).display === 'inline') bloco = bloco.parentElement;
        if (topos.size > 1 && bloco) {
          const b = bloco.getBoundingClientRect();
          const e = getComputedStyle(bloco);
          caixas.push({
            l: b.left + parseFloat(e.paddingLeft) + parseFloat(e.borderLeftWidth),
            r: b.right - parseFloat(e.paddingRight) - parseFloat(e.borderRightWidth),
            t: Math.min(...linhas.map((c) => c.top)) + scrollY,
            b: Math.max(...linhas.map((c) => c.bottom)) + scrollY,
          });
        } else for (const c of linhas) por(c);
        return caixas;
      }
      if (!(raiz instanceof Element) || !pintado(raiz)) return caixas;
      // ICONE POR MASCARA E CONTEUDO PINTADO. Os icones do site sao `span`
      // vazios pintados por `mask-image` (no proprio elemento ou no `::before`
      // do selo): sem isto, a sonda nao veria desenho nenhum e acusaria como
      // vazio o lado do cartao em que o icone esta.
      const mascarado = raiz.childElementCount === 0 && !raiz.textContent?.trim()
        && (getComputedStyle(raiz).maskImage !== 'none' || getComputedStyle(raiz, '::before').maskImage !== 'none');
      if (raiz.matches(FOLHA) || mascarado) por(raiz.getBoundingClientRect());
      else for (const filho of raiz.childNodes) folhas(filho, caixas);
      return caixas;
    }

    const envoltoria = (cs: Caixa[]): Caixa => ({
      l: Math.min(...cs.map((c) => c.l)), r: Math.max(...cs.map((c) => c.r)),
      t: Math.min(...cs.map((c) => c.t)), b: Math.max(...cs.map((c) => c.b)),
    });

    /** Fracao de [esq, dir] coberta, fechando vaos de ate `vao` px entre conteudos. */
    function cobertura(cs: Caixa[], esq: number, dir: number, vao: number): number {
      const trechos = cs
        .map((c) => [Math.max(c.l, esq), Math.min(c.r, dir)] as [number, number])
        .filter(([a, b]) => b > a)
        .sort((a, b) => a[0] - b[0]);
      if (trechos.length === 0) return 0;
      // Respiro interno de um cartao nas duas pontas: ate RESPIRO_DA_PONTA.
      const primeiro = trechos[0]!;
      if (primeiro[0] - esq <= RESPIRO_DA_PONTA) primeiro[0] = esq;
      const ultimo = trechos.reduce((m, t) => (t[1] > m[1] ? t : m));
      if (dir - ultimo[1] <= RESPIRO_DA_PONTA) ultimo[1] = dir;
      let coberto = 0;
      let fim = -Infinity;
      let inicio = 0;
      for (const [a, b] of trechos) {
        if (a - fim > vao) {
          if (fim > -Infinity) coberto += fim - inicio;
          inicio = a;
          fim = b;
        } else fim = Math.max(fim, b);
      }
      if (fim > -Infinity) coberto += fim - inicio;
      return coberto / (dir - esq);
    }

    const achados: string[] = [];
    let faixasMedidas = 0;
    const secoes = [...document.querySelectorAll('main section')].filter((s) => !s.closest('[role="img"]'));

    for (const secao of secoes) {
      const cx = secao.getBoundingClientRect();
      const estilo = getComputedStyle(secao);
      const esq = cx.left + parseFloat(estilo.paddingLeft) + parseFloat(estilo.borderLeftWidth);
      const dir = cx.right - parseFloat(estilo.paddingRight) - parseFloat(estilo.borderRightWidth);
      const largura = dir - esq;

      if (secao.matches('.legal')) {
        // A EXCECAO DECLARADA: o par indice + coluna de leitura, centralizado.
        const coluna = secao.querySelector('.legal__texto');
        if (!coluna) {
          achados.push(`${nome(secao)}: sem .legal__texto, a excecao do texto legal nao tem o que medir`);
          continue;
        }
        if (innerWidth >= 905) {
          const c = coluna.getBoundingClientRect();
          const indice = secao.querySelector('.legal__indice');
          const caixaDoIndice = indice?.checkVisibility() ? indice.getBoundingClientRect() : null;
          const temIndice = caixaDoIndice !== null;
          const inicio = caixaDoIndice ? Math.min(caixaDoIndice.left, c.left) : c.left;
          const desvio = Math.abs((inicio + c.right) / 2 - innerWidth / 2);
          if (desvio > 16) achados.push(`${nome(secao)}: ${temIndice ? 'o par indice + coluna de leitura' : 'a coluna de leitura'} esta ${Math.round(desvio)} px fora do centro da pagina (${Math.round(inicio)} px a esquerda, ${Math.round(innerWidth - c.right)} px a direita)`);
          if (!indice || !temIndice) achados.push(`${nome(secao)}: sem indice lateral das secoes no computador`);
          else {
            if (getComputedStyle(indice).position !== 'sticky') achados.push(`${nome(secao)}: o indice lateral nao e fixo (sticky)`);
            if (indice.getBoundingClientRect().right > c.left) achados.push(`${nome(secao)}: o indice invade a coluna de leitura`);
            if (indice.querySelectorAll('a[href^="#"]').length < 3) achados.push(`${nome(secao)}: o indice lateral tem menos de tres secoes`);
          }
          faixasMedidas += 1;
          continue;
        }
      }

      // Quem sao as pecas da secao: os filhos diretos com conteudo pintado. Um
      // unico filho que e so embrulho (sem texto proprio) e trocado pelos dele.
      let pecas: { e: Element; cs: Caixa[] }[] = [];
      let raiz: Element = secao;
      for (;;) {
        pecas = [...raiz.children].map((e) => ({ e, cs: folhas(e) })).filter((p) => p.cs.length > 0);
        const unico = pecas.length === 1 ? pecas[0]!.e : null;
        const temTextoProprio = unico && [...unico.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
        if (!unico || unico.matches(FOLHA) || temTextoProprio || unico.children.length === 0) break;
        raiz = unico;
      }
      if (pecas.length === 0) {
        achados.push(`${nome(secao)}: secao sem conteudo pintado`);
        continue;
      }

      // Faixas: pecas que se sobrepoem na vertical.
      const ordenadas = pecas.map((p) => ({ ...p, env: envoltoria(p.cs) })).sort((a, b) => a.env.t - b.env.t);
      const faixas: (typeof ordenadas)[] = [];
      let base = -Infinity;
      for (const p of ordenadas) {
        if (p.env.t < base - 1) faixas[faixas.length - 1]!.push(p);
        else faixas.push([p]);
        base = p.env.t < base - 1 ? Math.max(base, p.env.b) : p.env.b;
      }

      for (const faixa of faixas) {
        const cs = faixa.flatMap((p) => p.cs);
        const env = envoltoria(cs);
        if (env.b - env.t < FAIXA_BAIXA) continue;
        faixasMedidas += 1;
        const fracao = cobertura(cs, esq, dir, largura * VAO_QUE_FECHA);
        if (fracao < COBERTURA_MINIMA) {
          achados.push(`${nome(secao)}: a faixa de ${faixa.map((p) => nome(p.e)).join(' + ')} cobre ${Math.round(fracao * 100)}% da largura (${Math.round(env.b - env.t)} px de altura)`);
        }
      }
    }

    // GRADES DE ITENS.
    let grades = 0;
    for (const grade of document.querySelectorAll('main *')) {
      if (grade.closest('[role="img"]') || !pintado(grade)) continue;
      const g = getComputedStyle(grade);
      const emGrade = g.display.includes('grid') || (g.display.includes('flex') && g.flexWrap !== 'nowrap');
      if (!emGrade) continue;
      const itens = [...grade.children].filter((e) => pintado(e) && e.getBoundingClientRect().width > 1);
      if (itens.length < 3) continue;
      const marca = (e: Element) => `${e.tagName}.${e.classList[0] ?? ''}`;
      if (new Set(itens.map(marca)).size !== 1) continue;
      const linhas = new Map<number, DOMRect[]>();
      for (const item of itens) {
        const c = item.getBoundingClientRect();
        const topo = [...linhas.keys()].find((t) => Math.abs(t - c.top) <= 2) ?? c.top;
        linhas.set(topo, [...(linhas.get(topo) ?? []), c]);
      }
      if (![...linhas.values()].some((l) => l.length > 1)) continue;
      grades += 1;
      const larguras = [...linhas.values()].map((l) => Math.max(...l.map((c) => c.right)) - Math.min(...l.map((c) => c.left)));
      const maior = Math.max(...larguras);
      larguras.forEach((l, i) => {
        if (l < maior - 2) achados.push(`${nome(grade)}: a linha ${i + 1} da grade tem ${Math.round(l)} px e a mais larga tem ${Math.round(maior)} px (celula orfa ou linha incompleta)`);
      });
      [...linhas.values()].forEach((l, i) => {
        const alturas = l.map((c) => c.height);
        if (Math.max(...alturas) - Math.min(...alturas) > 2) achados.push(`${nome(grade)}: os itens da linha ${i + 1} tem alturas diferentes (${alturas.map((a) => Math.round(a)).join(', ')} px)`);
      });
    }

    return { secoes: secoes.length, faixas: faixasMedidas, grades, achados };
  });
}

for (const rota of PAGINAS) {
  test(`nenhuma secao meio vazia e nenhuma grade com celula orfa: ${rota}`, async ({ page }) => {
    await page.goto(rota);
    const r = await medir(page);
    expect(r.secoes, 'a pagina nao tem secao nenhuma em main: o seletor da sonda envelheceu').toBeGreaterThan(0);
    expect(r.faixas, 'a sonda nao mediu faixa nenhuma').toBeGreaterThan(0);
    expect(r.achados).toEqual([]);
  });
}

test('a sonda mede grades de itens na home (controle positivo)', async ({ page }) => {
  await page.goto('/');
  const r = await medir(page);
  expect(r.grades, 'a home tem grades de itens e a sonda nao achou nenhuma').toBeGreaterThan(0);
});

test('ISCA: coluna estreitada de proposito e acusada como secao meio vazia', async ({ page }) => {
  await page.goto('/sobre');
  await page.addStyleTag({ content: 'main section:nth-of-type(2) > * { max-width: 40% !important; }' });
  const pegou = await page.evaluate(() => {
    const filho = document.querySelector('main section:nth-of-type(2) > :not(.blob)');
    return filho ? getComputedStyle(filho).maxWidth : '';
  });
  expect(pegou, 'a injecao da isca nao pegou').toBe('40%');
  const r = await medir(page);
  expect(r.achados.filter((a) => a.includes('% da largura')).length, 'a sonda deixou passar uma secao com 60% da largura vazia').toBeGreaterThan(0);
});

test('ISCA: grade com uma coluna a mais e acusada como celula orfa', async ({ page, viewport }) => {
  await page.goto('/');
  // Uma coluna a mais do que os itens fecham: 6 itens em 4 colunas no
  // computador, 6 itens em 4 colunas tambem no telefone.
  await page.addStyleTag({ content: '.pilares__lista { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }' });
  const colunas = await page.locator('.pilares__lista').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  expect(colunas, `a injecao da isca nao pegou (viewport ${viewport?.width})`).toBe(4);
  const r = await medir(page);
  expect(r.achados.filter((a) => a.includes('.pilares__lista') && a.includes('celula orfa')).length, 'a sonda deixou passar uma grade com linha incompleta').toBeGreaterThan(0);
});

test('ISCA: cartoes de alturas diferentes na mesma fileira sao acusados', async ({ page }) => {
  // Sempre a 1440: no telefone a grade tem uma coluna, e nao ha fileira para comparar.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.addStyleTag({ content: '.pilares__lista { align-items: start !important; } .pilares__lista > :first-child { padding-bottom: 200px !important; }' });
  const r = await medir(page);
  expect(r.achados.filter((a) => a.includes('.pilares__lista') && a.includes('alturas diferentes')).length, 'a sonda deixou passar cartoes desalinhados').toBeGreaterThan(0);
});

test('ISCA: texto legal encostado a esquerda e acusado como fora do centro', async ({ page }) => {
  // Sempre a 1440: no telefone a coluna enche a largura e nao ha par para centralizar.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/termos');
  await page.addStyleTag({ content: '.legal { justify-content: start !important; }' });
  const pegou = await page.locator('.legal').evaluate((e) => getComputedStyle(e).justifyContent);
  expect(pegou, 'a injecao da isca nao pegou').toBe('start');
  const r = await medir(page);
  expect(r.achados.filter((a) => a.includes('.legal') && a.includes('fora do centro')).length, 'a sonda deixou passar o texto legal deslocado').toBeGreaterThan(0);
});
