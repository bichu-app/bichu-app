#!/usr/bin/env node
// Gera os ICONES DO SITE: o SVG da aba e o pacote de fallback de `public/`.
//
// Desde 23/12/2026 o icone do site e o ICONE DO APLICATIVO: o simbolo completo
// em Marfim, com os dois brilhos em Manteiga, sobre o quadrado Carmim de cantos
// arredondados. E a construcao que a folha do cliente usa
// (`design/marca/referencia/03-icone-do-app.png`), que `design/marca/README.md`
// ja dava como "icone de loja, favicon", e a que o par. 10.2 do design system
// pede ("simbolo sobre `primary`"). O cliente aprovou em 23/12/2026.
//
// Antes era o `simbolo-reduzido.svg` em Carmim sobre transparente, e ele falhava
// duas vezes: sem os brilhos amarelos (a reducao da folha do cliente mantem os
// brilhos) e quase invisivel na aba escura (Carmim contra #35363A da 1,47:1).
// Com o quadrado de fundo a leitura nao depende mais da cor da aba.
//
// Sao tres arquivos, e NADA e redesenhado:
//
//   - `src/assets/marca/favicon.svg`, o principal, servido por
//     `<link rel="icon" type="image/svg+xml">`. Sai de `simbolo.svg` por troca de
//     atributo, como `design/marca/vetor/README.md` preve para a versao clara: o
//     grupo `tinta` passa para Marfim, o grupo `manteiga` fica como esta, e entra
//     o quadrado Carmim com o raio do `selo-reduzido.svg`. Proporcao e
//     deslocamento optico sao os de `design/marca/app/gerar-arte-do-app.py`;
//   - `public/favicon.ico`, com 16, 32 e 48 px dentro. E o que o navegador busca
//     sozinho na raiz quando nao le o `<link>` (favorito antigo, atalho do
//     Windows, Safari mais velho). Sai de `icone-app.png`, o icone do aplicativo
//     em 1024 px, com os mesmos cantos arredondados. O 16 voltou: com o quadrado
//     quem carrega a marca em 16 px e o fundo, e o desenho dentro dele le;
//   - `public/apple-touch-icon.png`, 180 px. E o atalho na tela de inicio do iOS,
//     que NAO aceita SVG nem transparencia (o iOS pinta de preto o transparente
//     e arredonda os cantos sozinho). Sai de `icone-app.png` sem mascara.
//
// Os arquivos gerados entram no git. Rode de novo quando a arte mudar:
//   node scripts/gerar-favicons.mjs

import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MARCA = resolve(WEB, 'src/assets/marca');
const DESTINO = resolve(WEB, 'public');
mkdirSync(DESTINO, { recursive: true });

const MEDIDAS_DO_ICO = [16, 32, 48];
const MEDIDA_DO_APPLE_TOUCH = 180;

/** Raio do canto, em fracao do lado: o do `selo-reduzido.svg` (244,80 sobre 1112,71). */
const RAIO_DO_CANTO = 244.8 / 1112.71;
/** Largura do simbolo dentro do quadrado, e o quanto ele sobe: os do gerador da arte do app. */
const PROPORCAO_NO_QUADRADO = 0.86;
const DESLOCAMENTO_OPTICO_Y = -0.01;

const CARMIM = '#9E0B3A';
const MARFIM = '#FFF7E8';

/**
 * Monta um `.ico` com um PNG por medida. O formato e um cabecalho de 6 bytes,
 * uma entrada de 16 bytes por imagem e os bytes de cada PNG em seguida. PNG
 * dentro de `.ico` e lido por todo navegador atual e pelo Windows desde o Vista.
 */
function montarIco(imagens) {
  const CABECALHO = 6;
  const ENTRADA = 16;
  const inicio = CABECALHO + ENTRADA * imagens.length;
  const diretorio = Buffer.alloc(inicio);
  diretorio.writeUInt16LE(0, 0); // reservado
  diretorio.writeUInt16LE(1, 2); // 1 = icone
  diretorio.writeUInt16LE(imagens.length, 4);

  let deslocamento = inicio;
  imagens.forEach(({ medida, png }, i) => {
    const p = CABECALHO + ENTRADA * i;
    diretorio.writeUInt8(medida >= 256 ? 0 : medida, p); // largura
    diretorio.writeUInt8(medida >= 256 ? 0 : medida, p + 1); // altura
    diretorio.writeUInt8(0, p + 2); // cores da paleta: 0 = nao indexado
    diretorio.writeUInt8(0, p + 3); // reservado
    diretorio.writeUInt16LE(1, p + 4); // planos
    diretorio.writeUInt16LE(32, p + 6); // bits por pixel
    diretorio.writeUInt32LE(png.length, p + 8);
    diretorio.writeUInt32LE(deslocamento, p + 12);
    deslocamento += png.length;
  });

  return Buffer.concat([diretorio, ...imagens.map((i) => i.png)]);
}

const relatorio = [];

// ----------------------------------------------------------------- favicon.svg
{
  const simbolo = readFileSync(resolve(MARCA, 'simbolo.svg'), 'utf8');
  const caixa = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(simbolo);
  const tinta = /<g id="tinta"[\s\S]*?<\/g>/.exec(simbolo)?.[0];
  const manteiga = /<g id="manteiga"[\s\S]*?<\/g>/.exec(simbolo)?.[0];
  // Recusa em vez de adivinhar: simbolo com outra forma exige revisao humana.
  if (!caixa || !tinta || !manteiga || !tinta.includes(`fill="${CARMIM}"`)) {
    throw new Error('simbolo.svg nao tem a forma esperada (viewBox 0 0 L A, grupos tinta em Carmim e manteiga)');
  }
  const [largura, altura] = [Number(caixa[1]), Number(caixa[2])];
  const lado = largura / PROPORCAO_NO_QUADRADO;
  const x = largura / 2 - lado / 2;
  const y = altura / 2 - DESLOCAMENTO_OPTICO_Y * lado - lado / 2;
  const f = (n) => n.toFixed(2);
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(x)} ${f(y)} ${f(lado)} ${f(lado)}" width="32" height="32" role="img" aria-label="Bichu">
  <title>Bichu</title>
  <desc>Icone do site: o icone do app (referencia/03-icone-do-app.png) em vetor. Gerado por web/scripts/gerar-favicons.mjs a partir de simbolo.svg: grupo tinta em Marfim, grupo manteiga intacto, sobre o quadrado Carmim com o raio do selo-reduzido.svg. Nenhuma curva acrescentada ou movida.</desc>
  <rect x="${f(x)}" y="${f(y)}" width="${f(lado)}" height="${f(lado)}" rx="${f(RAIO_DO_CANTO * lado)}" ry="${f(RAIO_DO_CANTO * lado)}" fill="${CARMIM}"/>
  ${tinta.replace(`fill="${CARMIM}"`, `fill="${MARFIM}"`)}
  ${manteiga}
</svg>
`;
  const destino = resolve(MARCA, 'favicon.svg');
  writeFileSync(destino, svg);
  relatorio.push(`src/assets/marca/favicon.svg: ${statSync(destino).size} bytes`);
}

// ----------------------------------------------------------------- favicon.ico
const iconeDoApp = resolve(MARCA, 'icone-app.png');
{
  const imagens = [];
  for (const medida of MEDIDAS_DO_ICO) {
    const raio = RAIO_DO_CANTO * medida;
    const mascara = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${medida}" height="${medida}"><rect width="${medida}" height="${medida}" rx="${raio}" ry="${raio}"/></svg>`,
    );
    const reduzido = await sharp(iconeDoApp).resize(medida, medida, { kernel: 'lanczos3' }).ensureAlpha().png().toBuffer();
    const png = await sharp(reduzido)
      .composite([{ input: mascara, blend: 'dest-in' }])
      .png({ compressionLevel: 9, effort: 10 })
      .toBuffer();
    imagens.push({ medida, png });
  }
  const destino = resolve(DESTINO, 'favicon.ico');
  writeFileSync(destino, montarIco(imagens));
  relatorio.push(`favicon.ico: ${MEDIDAS_DO_ICO.join(', ')} px, ${statSync(destino).size} bytes`);
}

// ---------------------------------------------------------- apple-touch-icon
{
  const destino = resolve(DESTINO, 'apple-touch-icon.png');
  const info = await sharp(iconeDoApp)
    .resize(MEDIDA_DO_APPLE_TOUCH, MEDIDA_DO_APPLE_TOUCH, { fit: 'cover' })
    // Sem canal alfa: o iOS pinta de preto o transparente do atalho.
    .flatten({ background: '#FFFFFF' })
    .png({ compressionLevel: 9, effort: 10 })
    .toFile(destino);
  relatorio.push(`apple-touch-icon.png: ${info.width}x${info.height}, ${statSync(destino).size} bytes`);
}

for (const linha of relatorio) console.log(linha);
