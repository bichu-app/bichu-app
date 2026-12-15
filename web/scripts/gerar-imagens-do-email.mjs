#!/usr/bin/env node
// Gera as imagens que os E-MAILS do produto exibem (`web/public/email/`).
//
// E-mail nao aceita SVG nem caminho com hash: a imagem precisa ser PNG, num
// endereco absoluto e estavel. Por isso ela mora em `public/`, que o Astro
// copia como esta para `dist/client/`, e nao em `src/assets/`, cujo nome muda
// a cada build. O backend monta a URL com o endereco publico do site
// (`src/shared/email/modelo-base.ts`, `MARCA_DO_EMAIL`).
//
// A origem e o vetor oficial da marca que o cabecalho do site ja usa. Nada e
// redesenhado: o vetor e rasterizado no dobro da medida exibida e assentado
// sobre o Marfim OPACO de `design/tokens.json`. Fundo opaco de proposito: em
// modo escuro o cliente de e-mail troca o fundo da pagina e o Carmim sobre
// escuro nao se le.
//
// O PNG gerado entra no git. Rode de novo quando o vetor ou a medida mudarem:
//   node scripts/gerar-imagens-do-email.mjs

import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(readFileSync(resolve(WEB, '../design/tokens.json'), 'utf8'));
const MARFIM = tokens.web.site.cor.marfim.$value;

// Medida EXIBIDA (a de `MARCA_DO_EMAIL` no backend) e a folga em volta do
// desenho. O arquivo sai com o dobro, para tela de alta densidade.
const EXIBIDA = { largura: 168, altura: 72 };
const FOLGA = { horizontal: 6, vertical: 8 };
const ESCALA = 2;

const origem = resolve(WEB, 'src/assets/marca/lockup-sem-descritor.svg');
const destino = resolve(WEB, 'public/email/bichu-logo.png');
mkdirSync(dirname(destino), { recursive: true });

const larguraDoDesenho = (EXIBIDA.largura - 2 * FOLGA.horizontal) * ESCALA;
const alturaDoDesenho = (EXIBIDA.altura - 2 * FOLGA.vertical) * ESCALA;

const desenho = await sharp(origem, { density: 600 })
  .resize(larguraDoDesenho, alturaDoDesenho, { fit: 'contain', background: MARFIM })
  .toBuffer();

const info = await sharp(desenho)
  .extend({
    top: FOLGA.vertical * ESCALA,
    bottom: FOLGA.vertical * ESCALA,
    left: FOLGA.horizontal * ESCALA,
    right: FOLGA.horizontal * ESCALA,
    background: MARFIM,
  })
  .flatten({ background: MARFIM })
  .png({ compressionLevel: 9, palette: true, colours: 64 })
  .toFile(destino);

console.log(`${destino}: ${info.width}x${info.height}, ${info.size} bytes`);
