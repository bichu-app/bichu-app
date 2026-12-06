// Gera as imagens PRONTAS do site: `src/assets/prontas/<familia>-<largura>.<formato>`.
//
//   npm run generate:imagens
//
// POR QUE EXISTE (04/12/2026). O `<Image>` do Astro so vira arquivo estatico em
// pagina pre-renderizada. Em rota do servidor (`prerender = false`, como a
// `/comunidade` e a `/encontro/`) ele aponta para `/_image`, que redimensiona
// com sharp NA HORA DO PEDIDO. Em homologacao isso derrubava o site: o
// conteiner tem 96 MiB, o sharp aloca fora do heap do Node, e UMA transformacao
// avif fazia o kernel matar o processo. Enquanto ele reiniciava, a borda
// devolvia 502 para tudo.
//
// A regra passou a ser: nenhuma imagem e gerada em tempo de execucao. Todo
// componente que pode aparecer em rota do servidor usa as imagens desta pasta
// (por `src/componentes/imagens-prontas.ts`), que entram no build como arquivo
// comum em `/_astro/`. O servidor responde 404 em `/_image`, e
// `tests/e2e/sem-imagem-em-tempo-de-execucao.spec.ts` reprova se o HTML de
// qualquer rota voltar a citar esse endereco.
//
// Os arquivos gerados sao VERSIONADOS: o que o site serve e o que foi revisado,
// e o build nao ganha um passo. Mudou uma foto de origem ou uma largura? Rode
// este script e comite a pasta.
//
// Os parametros repetem os que o `<Image>` usava (mesmo sharp, mesmas larguras
// e qualidades), para o peso entregue nao mudar. Largura maior que a do
// original cai para a do original, como o Astro faz.
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGEM = join(WEB, 'src/assets');
const SAIDA = join(ORIGEM, 'prontas');

const foto = (nome, arquivo) => ({ familia: `foto-${nome}`, fonte: `fotos/${arquivo}.webp`, larguras: [480, 800, 1200], formatos: ['webp'], qualidade: 72 });
const post = (n) => ({ familia: `post-${n}`, fonte: `fotos/quadrada-${n}.webp`, larguras: [200, 400], formatos: ['webp'], qualidade: 70 });
const ilustracao = (recorte, arquivo) => ({ familia: `ilustracao-${recorte}`, fonte: `ilustracoes/${arquivo}.png`, larguras: [480, 800, 1200], formatos: ['avif', 'webp'] });

const FAMILIAS = [
  // Foto.astro
  foto('encontro', 'encontro-na-praca'),
  foto('veterinaria', 'veterinaria'),
  foto('banho', 'banho-e-tosa'),
  foto('passeio', 'vizinhos-no-passeio'),
  foto('achado', 'achado-na-calcada'),
  foto('gato', 'gato-em-casa'),
  foto('senhora', 'quadrada-3'),
  foto('casal', 'quadrada-6'),
  // Instagram.astro
  ...[1, 2, 3, 4, 5, 6].map(post),
  // Ilustracao.astro
  ilustracao('tres-pessoas', 'ilustracao-tres-pessoas'),
  ilustracao('encontro', 'ilustracao-evento-no-bairro'),
  // Ilustracoes do handoff do cliente (05/12/2026): traco cheio, fundo
  // transparente, assentadas sobre uma mancha organica. Mesma familia/receita.
  ilustracao('piquenique', 'bichu-piquenique'),
  ilustracao('seguranca', 'bichu-encontro'),
  ilustracao('abraco', 'bichu-abraco'),
  ilustracao('calcada', 'bichu-calcada'),
  ilustracao('veterinaria-il', 'bichu-veterinaria'),
  ilustracao('ajuda', 'bichu-ajuda'),
  ilustracao('adocao', 'bichu-adocao'),
  ilustracao('adestramento', 'bichu-adestramento'),
  ilustracao('amigas-banco', 'bichu-amigas-banco'),
  ilustracao('entrega', 'bichu-entrega'),
  ilustracao('tres-amigas', 'bichu-tres-amigas'),
  ilustracao('cao-do-cartao', 'bichu-cao-do-cartao'),
  ilustracao('evento', 'bichu-evento'),
  ilustracao('atendente', 'bichu-atendente'),
  ilustracao('petshop', 'bichu-petshop'),
  ilustracao('casa', 'bichu-casa'),
  // A cena do parque do rodape e panoramica (1536x560) e aparece em largura
  // cheia: larguras maiores, e fundo transparente para assentar sobre o ceu.
  { familia: 'ilustracao-parque-rodape', fonte: 'ilustracoes/bichu-parque-rodape.png', larguras: [800, 1200, 1536], formatos: ['avif', 'webp'] },
  // Institucional.astro: a imagem da previa de link (og:image), 1200 x 630.
  { familia: 'previa', fonte: 'ilustracoes/ilustracao-tres-pessoas.png', larguras: [1200], altura: 630, formatos: ['jpeg'], qualidade: 80 },
];

// So o que este script escreve sai antes de gerar de novo: assim uma largura
// retirada da tabela nao deixa arquivo orfao entrando no `srcset`.
mkdirSync(SAIDA, { recursive: true });
for (const nome of readdirSync(SAIDA)) {
  if (/^[a-z0-9-]+-\d+\.(avif|webp|jpeg)$/.test(nome)) rmSync(join(SAIDA, nome));
}

let total = 0;
let arquivos = 0;
for (const { familia, fonte, larguras, altura, formatos, qualidade } of FAMILIAS) {
  const origem = join(ORIGEM, fonte);
  const { width: larguraOriginal, height: alturaOriginal } = await sharp(origem).metadata();
  const usadas = [...new Set(larguras.map((l) => Math.min(l, larguraOriginal)))];
  for (const largura of usadas) {
    for (const formato of formatos) {
      const destino = join(SAIDA, `${familia}-${largura}.${formato}`);
      await sharp(origem, { failOn: 'none' })
        .rotate()
        // Largura E altura, como o Astro pedia: a altura sai da proporcao do
        // original, arredondada. So com a largura o sharp arredonda diferente
        // e o resultado muda em fracao de ponto.
        .resize({ width: largura, height: altura ?? Math.round(largura / (larguraOriginal / alturaOriginal)), fit: altura ? 'cover' : undefined, withoutEnlargement: true })
        .toFormat(formato, qualidade === undefined ? {} : { quality: qualidade })
        .toFile(destino);
      const bytes = statSync(destino).size;
      total += bytes;
      arquivos += 1;
      console.log(`${(bytes / 1024).toFixed(1).padStart(7)} KB  ${familia}-${largura}.${formato}`);
    }
  }
}
console.log(`${arquivos} arquivos, ${(total / 1024).toFixed(1)} KB em src/assets/prontas/`);
