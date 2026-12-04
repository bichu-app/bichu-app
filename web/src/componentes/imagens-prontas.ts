/**
 * AS IMAGENS PRONTAS: arquivo estático em `/_astro/`, nunca `/_image`.
 *
 * Componente que pode aparecer em rota do servidor (`prerender = false`) NÃO
 * usa `<Image>`, `<Picture>` nem `getImage`: nessas rotas o Astro aponta a
 * imagem para `/_image`, que redimensiona com sharp na hora do pedido, e foi
 * isso que derrubou a `/comunidade` em homologação (o contêiner tem 96 MiB).
 * O motivo inteiro está em `scripts/gerar-imagens-prontas.mjs`, que também é
 * quem decide as larguras: aqui o `srcset` sai dos arquivos que existem.
 *
 * Família sem arquivo lança erro, em vez de render uma imagem quebrada.
 */
import type { ImageMetadata } from 'astro';

export type Formato = 'avif' | 'webp' | 'jpeg';

const ARQUIVOS = import.meta.glob<ImageMetadata>('../assets/prontas/*.{avif,webp,jpeg}', { eager: true, import: 'default' });

const NOME = /\/([a-z0-9-]+)-(\d+)\.(avif|webp|jpeg)$/;

/** As variantes de uma família num formato, da menor para a maior. */
export function prontas(familia: string, formato: Formato): ImageMetadata[] {
  const achadas = Object.entries(ARQUIVOS)
    .filter(([caminho]) => {
      const partes = NOME.exec(caminho);
      return partes?.[1] === familia && partes[3] === formato;
    })
    .map(([, imagem]) => imagem)
    .sort((a, b) => a.width - b.width);
  if (achadas.length === 0) {
    throw new Error(`Imagem pronta ausente: ${familia} em ${formato}. Acrescente em scripts/gerar-imagens-prontas.mjs e rode "npm run generate:imagens".`);
  }
  return achadas;
}

export function srcset(familia: string, formato: Formato): string {
  return prontas(familia, formato)
    .map((imagem) => `${imagem.src} ${imagem.width}w`)
    .join(', ');
}

/** A maior variante: o `src` de reserva e a proporção de `width` e `height`. */
export function maior(familia: string, formato: Formato): ImageMetadata {
  return prontas(familia, formato).at(-1)!;
}
