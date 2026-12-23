// O que o site institucional promete e o que ele nao pode prometer na v1.
import { test, expect } from '@playwright/test';

const PAGINAS = ['/', '/sobre', '/recursos', '/estabelecimentos', '/contato', '/termos', '/privacidade'];

// O que este caso garantia antes de 02/11/2026: que a promessa de plataforma
// estava VISIVEL, na forma da frase "Em breve na App Store e no Google Play.".
// O cliente trocou a frase pelos DOIS icones, sem "em breve" e sem link, e a
// cobertura continua: o que tem de estar visivel agora sao os dois selos.
//
// 18/12/2026: o app Android esta publicado, e o selo do Google Play passou a
// levar a pagina dele na loja. REAPONTAMENTO, E NAO AFROUXAMENTO: o caso
// continua proibindo link morto e link para a App Store (nao ha app la), e
// passou a exigir o endereco EXATO da loja no selo do Google Play, em toda
// pagina, e que a App Store continuasse figura, sem <a> nem <button>.
//
// 23/12/2026: o app saiu na App Store, e o selo dela passou a levar a pagina
// do app la. REAPONTAMENTO, E NAO AFROUXAMENTO: o caso continua proibindo link
// morto, e agora exige o endereco EXATO de cada loja nos dois selos, em toda
// pagina, e que o clique abra em nova aba (pedido do cliente, 23/12/2026).
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=app.bichu';
const APP_STORE = 'https://apps.apple.com/br/app/bichu-app/id6849285782';

test('nenhum link sem destino, os dois icones das lojas presentes, e os dois levando a loja em nova aba', async ({ page }) => {
  for (const rota of PAGINAS) {
    await page.goto(rota);
    await expect(page.locator('a[href="#"], a:not([href])'), rota).toHaveCount(0);
    // Todo link para cada loja e o da pagina do app, e nenhum outro, em nova aba.
    for (const [host, esperado] of [['play.google.com', GOOGLE_PLAY], ['apps.apple.com', APP_STORE]] as const) {
      const loja = page.locator(`a[href*="${host}"]`);
      expect(await loja.count(), `${rota} ${host}`).toBeGreaterThan(0);
      const atributos = await loja.evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')]));
      for (const a of atributos) expect(a, `${rota} ${host}`).toEqual([esperado, '_blank', 'noopener noreferrer']);
    }
    // O CTA 'Baixar o app' do cabecalho existe em toda pagina; no telefone ele
    // vive dentro do menu <details> fechado (fora da arvore de acessibilidade),
    // por isso a presenca se confere pelo DOM (toBeAttached), nao por getByRole.
    // No telefone a afordancia de baixar tambem aparece visivel no heroi, nos
    // dois selos das lojas.
    await expect(page.locator('header a[href*="#baixar"]').first(), rota).toBeAttached();
  }
  await page.goto('/');
  const lojas = page.getByRole('list', { name: 'Lojas de aplicativos' }).first();
  await expect(lojas).toBeVisible();
  // REAPONTAMENTO, E NAO AFROUXAMENTO (28/11/2026): o selo deixou de ser o nome
  // por extenso numa pilula e passou a ser a arte oficial de cada loja, num
  // `<img>`. O que este caso cobra continua igual, as duas lojas visiveis e
  // nomeadas, e ficou mais estrito: agora exige a frase inteira que o selo
  // traz, como nome acessivel, e que a imagem tenha carregado de verdade
  // (`naturalWidth`), porque `<img>` quebrado tambem e "visivel" para o
  // Playwright.
  for (const nome of ['Baixar na App Store', 'Disponível no Google Play']) {
    const selo = lojas.getByRole('img', { name: nome, exact: true });
    await expect(selo, nome).toBeVisible();
    expect(await selo.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), `${nome}: a arte nao carregou`).toBe(true);
  }
  // Cada selo e um link so, nomeado pela frase do selo, para a sua loja, e a
  // lista tem exatamente dois links e nenhum botao (23/12/2026: ate 22/12 a App
  // Store era figura e a lista tinha um link so).
  await expect(lojas.getByRole('link', { name: 'Disponível no Google Play', exact: true })).toHaveAttribute('href', GOOGLE_PLAY);
  await expect(lojas.getByRole('link', { name: 'Baixar na App Store', exact: true })).toHaveAttribute('href', APP_STORE);
  await expect(lojas.locator('a')).toHaveCount(2);
  await expect(lojas.locator('button')).toHaveCount(0);
  // E a frase que saiu nao volta por descuido.
  await expect(page.getByText('Em breve na App Store e no Google Play.')).toHaveCount(0);
});

test('decisoes do cliente: sem Grupos, sem pontos, rodape com Instagram e e-mail', async ({ page }) => {
  for (const rota of PAGINAS.slice(0, 6)) {
    await page.goto(rota);
    const texto = (await page.locator('main').textContent()) ?? '';
    expect(texto, rota).not.toMatch(/\bGrupos?\b/);
    expect(texto, rota).not.toMatch(/\bpontos\b/i);
    // CONVERSA ENTRE TUTORES EXISTE (decisao do cliente, 06/12/2026): agora ha o
    // adicionar/conectar usuarios, e tutores conversam pela plataforma, alem da
    // conversa de quem encontra o pet e aciona o tutor. O site anuncia isso na
    // secao Mensagens (no app o rotulo da barra segue AuAu por causa do DPI).
    // Reverte a regra de 28/11 que proibia o convite a conversa entre pessoas.
    const rodape = page.locator('footer');
    await expect(rodape.getByRole('link', { name: /Instagram do Bichu/ })).toHaveAttribute('href', 'https://www.instagram.com/bichu.app/');
    await expect(rodape.getByRole('link', { name: /oi@bichu\.app/ })).toHaveAttribute('href', 'mailto:oi@bichu.app');
    await expect(rodape).toContainText('© 2026 Bichu. Nunca pague recompensa por um pet. O Bichu não intermedeia pagamento.');
  }
});

test('navegacao: link da pagina atual com aria-current', async ({ page }) => {
  await page.goto('/sobre');
  await expect(page.locator('a[aria-current="page"]').first()).toHaveText('Sobre');
});

test('hierarquia de titulos sem pular nivel', async ({ page }) => {
  for (const rota of PAGINAS) {
    await page.goto(rota);
    const niveis = await page.locator('h1, h2, h3, h4').evaluateAll((els) => els.map((e) => Number(e.tagName[1])));
    expect(niveis[0], rota).toBe(1);
    expect(niveis.filter((n) => n === 1), rota).toHaveLength(1);
    for (let i = 1; i < niveis.length; i++) expect(niveis[i]! - niveis[i - 1]!, `${rota}: h${niveis[i - 1]} -> h${niveis[i]}`).toBeLessThanOrEqual(1);
  }
});
