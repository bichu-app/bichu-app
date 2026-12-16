#!/usr/bin/env node
// Gera as imagens que os E-MAILS do produto exibem (`web/public/email/`).
//
// E-mail nao aceita SVG, mascara de CSS, posicionamento absoluto nem fonte da
// web, e a imagem precisa de endereco absoluto e estavel. Por isso tudo o que
// na pagina de conta (`layouts/Conta.astro`, `estilos/conta.css`) e desenhado
// com CSS vira aqui arquivo pronto, e mora em `public/`, que o Astro copia como
// esta para `dist/client/`, e nao em `src/assets/`, cujo nome muda a cada build.
// O backend monta as URLs com o endereco publico do site
// (`src/shared/email/modelo-base.ts`, `IMAGENS_DO_EMAIL`), e o teste de la
// confere que cada arquivo tem o dobro da medida exibida.
//
// NADA e redesenhado. As origens sao a arte oficial que o site ja usa:
//   - o logotipo com o descritor e o simbolo reduzido (`src/assets/marca/`);
//   - a ilustracao da tutora no sofa (`src/assets/ilustracoes/bichu-casa.png`),
//     a mesma do `/contato` e do `Conta.astro`;
//   - a folha, a patinha, o brilho, a onda e as manchas, com os MESMOS tracados
//     e raios que o `Conta.astro` e o `conta.css` escrevem;
//   - a frase manuscrita na Caveat 700 do site (`@fontsource/caveat`).
// As cores saem de `design/tokens.json`.
//
// Fundo PROPRIO em tudo o que carrega tinta escura (logotipo, abertura, faixa,
// manuscrito): em modo escuro o cliente de e-mail troca o fundo da pagina, e o
// Carmim sobre escuro nao se le. O logotipo leva uma placa Marfim de cantos
// redondos e o emblema a propria mancha clara: nos dois so os cantos, onde nao
// ha tinta, sao transparentes.
//
// Os arquivos gerados entram no git. Rode de novo quando a arte ou as medidas
// mudarem:
//   node scripts/gerar-imagens-do-email.mjs

import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(readFileSync(resolve(WEB, '../design/tokens.json'), 'utf8'));
const cor = (caminho) => caminho.split('.').reduce((no, parte) => no[parte], tokens).$value;

const MARFIM = cor('web.site.cor.marfim');
const TERRA = cor('web.site.cor.terra');
const BRANCO = cor('neutral.0');
const TINTA = cor('neutral.900');
const MANTEIGA = cor('butter.400');
const MANTEIGA_100 = cor('butter.100');
const VERDE = cor('sage.300');
const VERDE_100 = cor('sage.100');
const GOIABA_100 = cor('guava.100');

const DESTINO = resolve(WEB, 'public/email');
mkdirSync(DESTINO, { recursive: true });

// Tudo e desenhado no dobro da medida exibida, para tela de alta densidade.
const E = 2;

/** `M..Z` de um retangulo com os oito raios de `border-radius: a b c d / e f g h` (em %). */
function mancha(x, y, l, a, horizontais, verticais) {
  const [tlx, trx, brx, blx] = horizontais.map((p) => (l * p) / 100);
  const [tly, try_, bry, bly] = verticais.map((p) => (a * p) / 100);
  return [
    `M${x + tlx} ${y}`,
    `H${x + l - trx}`,
    `A${trx} ${try_} 0 0 1 ${x + l} ${y + try_}`,
    `V${y + a - bry}`,
    `A${brx} ${bry} 0 0 1 ${x + l - brx} ${y + a}`,
    `H${x + blx}`,
    `A${blx} ${bly} 0 0 1 ${x} ${y + a - bly}`,
    `V${y + tly}`,
    `A${tlx} ${tly} 0 0 1 ${x + tlx} ${y}`,
    'Z',
  ].join('');
}
// `--r-mancha` e `--r-mancha-2` de `conta.css`.
const R_MANCHA = [[58, 42, 50, 50], [46, 54, 46, 54]];
const R_MANCHA_2 = [[44, 56, 48, 52], [52, 48, 52, 48]];

// Os tracados que o `Conta.astro` escreve em linha.
const FOLHA = 'M12 2C6 6 4 12 6 20C14 20 20 14 20 4C17 6 13 6 10 9Z';
const PATA =
  '<ellipse cx="12" cy="16" rx="5.5" ry="4.5"/><circle cx="5.5" cy="9" r="2.4"/><circle cx="12" cy="6" r="2.4"/><circle cx="18.5" cy="9" r="2.4"/>';
const BRILHO =
  '<path d="M14 30C18 20 24 12 32 6" fill="none" stroke-width="7" stroke-linecap="round"/><path d="M28 44C36 38 44 34 54 32" fill="none" stroke-width="7" stroke-linecap="round"/>';
const ONDA = 'M0 34C120 10 240 8 360 26C480 44 600 60 720 46C840 32 960 6 1080 12C1200 18 1320 46 1440 38V48H0Z';

const svg = (largura, altura, miolo) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}">${miolo}</svg>`);

/** Um desenho de `viewBox` quadrado posto em (x, y), com `lado` px e girado. */
const peca = (miolo, caixa, x, y, lado, giro, atributos) =>
  `<g transform="translate(${x} ${y}) rotate(${giro} ${lado / 2} ${lado / 2}) scale(${lado / caixa})" ${atributos}>${miolo}</g>`;

const relatorio = [];
async function gravar(nome, imagem) {
  const destino = resolve(DESTINO, nome);
  const info = await imagem.toFile(destino);
  relatorio.push(`${nome}: ${info.width}x${info.height} (exibida em ${info.width / E}x${info.height / E}), ${statSync(destino).size} bytes`);
}
const png = (imagem, cores) => imagem.png({ compressionLevel: 9, palette: true, colours: cores, effort: 10 });

// ------------------------------------------------------------------ logotipo
// O logotipo completo, com "a rede dos pets", como no cabecalho da pagina.
{
  const exibida = { largura: 200, altura: 88 };
  const folga = { horizontal: 6, vertical: 9 };
  const desenho = await sharp(resolve(WEB, 'src/assets/marca/logo-horizontal.svg'), { density: 600 })
    .resize((exibida.largura - 2 * folga.horizontal) * E, (exibida.altura - 2 * folga.vertical) * E, {
      fit: 'contain',
      background: MARFIM,
    })
    .toBuffer();
  await gravar(
    'bichu-logo.png',
    png(
      sharp(desenho)
        .extend({
          top: folga.vertical * E,
          bottom: folga.vertical * E,
          left: folga.horizontal * E,
          right: folga.horizontal * E,
          background: MARFIM,
        })
        .flatten({ background: MARFIM })
        // A placa Marfim tem os cantos redondos: no claro ela some no fundo do
        // e-mail, no escuro vira uma etiqueta em vez de um retangulo seco.
        .composite([
          {
            input: svg(
              exibida.largura * E,
              exibida.altura * E,
              `<rect width="${exibida.largura * E}" height="${exibida.altura * E}" rx="${16 * E}" fill="#000"/>`,
            ),
            blend: 'dest-in',
          },
        ]),
      64,
    ),
  );
}

// ------------------------------------------------------------------- abertura
// A arte do `Conta.astro`: a ilustracao numa moldura branca de cantos redondos,
// a mancha verde atras dela, o brilho em manteiga no canto, a mancha verde
// clara no alto e uma folha. Sobre o Marfim.
{
  const L = 600 * E;
  const A = 382 * E;
  const moldura = { x: 100, y: 72, l: 930, a: 620, raio: 28 * E };
  const fundo = svg(
    L,
    A,
    `<rect width="${L}" height="${A}" fill="${MARFIM}"/>` +
      // Inteira dentro da imagem: nada e cortado pela borda quando a tela e mais larga que o e-mail.
      `<path d="${mancha(14, 8, 430, 340, ...R_MANCHA)}" fill="${VERDE_100}"/>` +
      // `inset: 12% -7% -9% 12%` da `.conta-arte__mancha`.
      `<path d="${mancha(
        moldura.x + 0.12 * moldura.l,
        moldura.y + 0.12 * moldura.a,
        moldura.l * (1 - 0.12 + 0.07),
        moldura.a * (1 - 0.12 + 0.09),
        ...R_MANCHA,
      )}" fill="${VERDE}"/>` +
      // A sombra do cartao do site (`web.site.sombra.card`), no dobro.
      `<defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${15 * E}"/></filter></defs>` +
      `<rect x="${moldura.x}" y="${moldura.y + 10 * E}" width="${moldura.l}" height="${moldura.a}" rx="${moldura.raio}" fill="${TINTA}" opacity="0.10" filter="url(#s)"/>` +
      `<rect x="${moldura.x}" y="${moldura.y}" width="${moldura.l}" height="${moldura.a}" rx="${moldura.raio}" fill="${BRANCO}"/>` +
      peca(BRILHO, 60, moldura.x + moldura.l + 12, 4, 52 * E, 0, `stroke="${MANTEIGA}"`) +
      peca(`<path d="${FOLHA}"/>`, 24, 30, 600, 28 * E, -18, `fill="${VERDE}"`),
  );
  const recorte = svg(moldura.l, moldura.a, `<rect width="${moldura.l}" height="${moldura.a}" rx="${moldura.raio}"/>`);
  const ilustracao = await sharp(resolve(WEB, 'src/assets/ilustracoes/bichu-casa.png'))
    .resize(moldura.l, moldura.a, { fit: 'cover' })
    .flatten({ background: BRANCO })
    .composite([{ input: recorte, blend: 'dest-in' }])
    .png()
    .toBuffer();
  await gravar(
    'abertura-senha.jpg',
    sharp(fundo)
      .composite([{ input: ilustracao, left: moldura.x, top: moldura.y }])
      .flatten({ background: MARFIM })
      .jpeg({ quality: 80, mozjpeg: true, chromaSubsampling: '4:4:4' }),
  );
}

// -------------------------------------------------------------------- emblema
// O simbolo do cao e gato sobre a mancha manteiga, como no alto do cartao da
// pagina (`.conta-emblema`: 96 x 88, simbolo de 60).
{
  const L = 96 * E;
  const A = 88 * E;
  const lado = 60 * E;
  const simbolo = await sharp(resolve(WEB, 'src/assets/marca/simbolo-reduzido.svg'), { density: 1200 })
    .resize(lado, lado, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();
  await gravar(
    'emblema.png',
    png(
      sharp(svg(L, A, `<path d="${mancha(0, 0, L, A, ...R_MANCHA)}" fill="${MANTEIGA_100}"/>`)).composite([
        { input: simbolo, left: (L - lado) / 2, top: (A - lado) / 2 },
      ]),
      64,
    ),
  );
}

// ---------------------------------------------------------------------- faixa
// O fim da faixa Marfim da pagina: as tres patinhas, a mancha goiaba e a onda
// do rodape na cor terra. Fica entre o cartao e o rodape, sem texto nenhum.
{
  const L = 600 * E;
  const A = 64 * E;
  const onda = 32 * E;
  await gravar(
    'faixa-do-rodape.png',
    png(
      sharp(
        svg(
          L,
          A,
          `<rect width="${L}" height="${A}" fill="${MARFIM}"/>` +
            `<path d="${mancha(L - 470, 10, 440, 300, ...R_MANCHA_2)}" fill="${GOIABA_100}"/>` +
            peca(PATA, 24, 96, 16, 20 * E, 70, `fill="${MANTEIGA}" opacity="0.75"`) +
            peca(PATA, 24, 168, 4, 20 * E, 60, `fill="${MANTEIGA}" opacity="0.55"`) +
            peca(PATA, 24, 240, 14, 20 * E, 75, `fill="${MANTEIGA}" opacity="0.4"`) +
            `<g transform="translate(0 ${A - onda}) scale(${L / 1440} ${onda / 48})"><path d="${ONDA}" fill="${TERRA}"/></g>`,
        ),
      ),
      64,
    ),
  );
}

// ----------------------------------------------------------------- manuscrito
// "feito por gente que ama pet" na Caveat 700 do site: fonte de caligrafia nao
// carrega em cliente de e-mail, entao a frase vai como imagem (com `alt`).
{
  // Lida do texto do site, e nao reescrita aqui: e a MESMA frase do rodape.
  const frase = /assinatura: '([^']+)'/.exec(readFileSync(resolve(WEB, 'src/conteudo/site.ts'), 'utf8'))?.[1];
  if (!frase) throw new Error('nao achei RODAPE.assinatura em src/conteudo/site.ts');
  // O tracado sai do MESMO arquivo de fonte que o site serve, glifo a glifo,
  // com o avanco que a fonte declara. `fontkitten` vem com o Astro (e ele quem
  // le as fontes no build); o libvips desta maquina nao carrega woff.
  const { create } = await import('fontkitten');
  const fonte = create(readFileSync(resolve(WEB, 'node_modules/@fontsource/caveat/files/caveat-latin-700-normal.woff2')));
  const L = 260 * E;
  const A = 40 * E;
  const escala = (26 * E) / fonte.unitsPerEm; // `.conta-rodape__assinatura`: 26 px
  let avanco = 0;
  let glifos = '';
  for (const letra of frase) {
    const glifo = fonte.glyphForCodePoint(letra.codePointAt(0));
    glifos += `<path transform="translate(${avanco} 0)" d="${glifo.path.toSVG()}"/>`;
    avanco += glifo.advanceWidth;
  }
  const largura = avanco * escala;
  if (largura > L - 8 * E) throw new Error(`a frase manuscrita mede ${largura}px e nao cabe em ${L}px`);
  const linhaDeBase = (A + (fonte.ascent + fonte.descent) * escala) / 2;
  await gravar(
    'feito-por-gente-que-ama-pet.png',
    png(
      sharp(
        svg(
          L,
          A,
          `<rect width="${L}" height="${A}" fill="${TERRA}"/>` +
            `<g transform="translate(${(L - largura) / 2} ${linhaDeBase}) scale(${escala} ${-escala})" fill="${MANTEIGA}">${glifos}</g>`,
        ),
      ),
      32,
    ),
  );
}

console.log(relatorio.join('\n'));
