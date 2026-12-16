#!/usr/bin/env node
// Gera o PACOTE DE FALLBACK do icone do site (`web/public/`).
//
// O icone principal continua sendo o SVG (`src/assets/marca/simbolo-reduzido.svg`,
// servido por `<link rel="icon" type="image/svg+xml">`), e ele nao muda. O que
// faltava era o que o SVG nao atende:
//
//   - `favicon.ico`, com 32 e 48 px dentro. E o que o navegador busca sozinho na
//     raiz quando nao le o `<link>` (barra de endereco, favorito antigo, atalho
//     da area de trabalho do Windows), e o que o Safari mais velho usa;
//   - `apple-touch-icon.png`, 180 px. E o icone do atalho na tela de inicio do
//     iOS, que NAO aceita SVG nem transparencia: o iOS pinta de preto o que for
//     transparente.
//
// NADA e redesenhado, como no gerador das imagens do e-mail:
//   - o `.ico` sai do `simbolo-reduzido.svg`, a variante que a marca declara
//     para 24 a 48 px (secao 3.10 do design system), com fundo transparente,
//     igual ao SVG que ele substitui;
//   - o `apple-touch-icon.png` sai do `icone-app.png`, que e o icone do
//     aplicativo em 1024 px, ja opaco e de sangria cheia.
//
// Os arquivos gerados entram no git. Rode de novo quando a arte mudar:
//   node scripts/gerar-favicons.mjs

import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DESTINO = resolve(WEB, 'public');
mkdirSync(DESTINO, { recursive: true });

/** As medidas que entram no `.ico`. 16 px fica de fora: ali nem a reduzida segura o desenho. */
const MEDIDAS_DO_ICO = [32, 48];
const MEDIDA_DO_APPLE_TOUCH = 180;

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

// ----------------------------------------------------------------- favicon.ico
{
  const origem = resolve(WEB, 'src/assets/marca/simbolo-reduzido.svg');
  const imagens = [];
  for (const medida of MEDIDAS_DO_ICO) {
    // `density` alta: o rasterizador do sharp le o SVG nessa resolucao antes de
    // encolher, e sem isso a curva fina do contorno sai serrilhada.
    const png = await sharp(origem, { density: 600 })
      .resize(medida, medida, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9, effort: 10 })
      .toBuffer();
    imagens.push({ medida, png });
  }
  const destino = resolve(DESTINO, 'favicon.ico');
  writeFileSync(destino, montarIco(imagens));
  relatorio.push(`favicon.ico: ${MEDIDAS_DO_ICO.join(' e ')} px, ${statSync(destino).size} bytes`);
}

// ---------------------------------------------------------- apple-touch-icon
{
  const origem = resolve(WEB, 'src/assets/marca/icone-app.png');
  const destino = resolve(DESTINO, 'apple-touch-icon.png');
  const info = await sharp(origem)
    .resize(MEDIDA_DO_APPLE_TOUCH, MEDIDA_DO_APPLE_TOUCH, { fit: 'cover' })
    // Sem canal alfa: o iOS pinta de preto o transparente do atalho.
    .flatten({ background: '#FFFFFF' })
    .png({ compressionLevel: 9, effort: 10 })
    .toFile(destino);
  relatorio.push(`apple-touch-icon.png: ${info.width}x${info.height}, ${statSync(destino).size} bytes`);
}

for (const linha of relatorio) console.log(linha);
