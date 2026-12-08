// O que o site institucional promete e o que ele nao pode prometer na v1.
import { test, expect } from '@playwright/test';

const PAGINAS = ['/', '/sobre', '/recursos', '/estabelecimentos', '/contato', '/termos', '/privacidade'];

// O que este caso garantia antes de 02/11/2026: que a promessa de plataforma
// estava VISIVEL, na forma da frase "Em breve na App Store e no Google Play.".
// O cliente trocou a frase pelos DOIS icones, sem "em breve" e sem link, e a
// cobertura continua: o que tem de estar visivel agora sao os dois selos.
test('nenhum link sem destino, e os dois icones das lojas presentes e nao clicaveis', async ({ page }) => {
  for (const rota of PAGINAS) {
    await page.goto(rota);
    await expect(page.locator('a[href="#"], a:not([href])'), rota).toHaveCount(0);
    await expect(page.locator('a[href*="apps.apple.com"], a[href*="play.google.com"]'), rota).toHaveCount(0);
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
  // Sem endereco de loja, um selo clicavel produz clique morto: nem <a> nem <button>.
  await expect(lojas.locator('a, button')).toHaveCount(0);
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
