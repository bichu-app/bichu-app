import type { ClienteDaApi, Esquemas } from '../api/cliente.ts';
import { DIMENSAO_MINIMA, type Proposito } from './piso-da-imagem.ts';
import { esperaPorExtensoOuNada, tipoDoProblema } from '../api/problema.ts';

/**
 * Envio de imagem de catalogo (ADR-0007, `createAdminCatalogImageIntent`): o
 * painel pede a politica, manda os bytes direto ao armazenamento e so depois a
 * escrita do item confirma o envio com o `upload_id`.
 */
export const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type TipoAceito = (typeof TIPOS_ACEITOS)[number];
/** 5 MiB, o `maximum` de `byte_size` no contrato. */
export const LIMITE_DE_BYTES = 5_242_880;
export const MAXIMO_DE_IMAGENS = 8;

/**
 * O teto COMO A TELA O ESCREVE ("5 MB"), derivado do limite em bytes: 5_242_880 /
 * 1_048_576 = 5.
 */
export const LIMITE_EM_MB = (LIMITE_DE_BYTES / 1_048_576).toLocaleString('pt-BR', {
  maximumFractionDigits: 1,
});

/**
 * A orientacao de tamanho, para ficar SEMPRE em tela e nao so no erro (pedido do
 * cliente de 18/10/2026: *"devemos sempre trazer essa informacao para o usuario na
 * pagina como orientacao"*).
 */
export const ORIENTACAO_DE_TAMANHO = `Envie uma imagem de até ${LIMITE_EM_MB} MB.`;

export type { Proposito } from './piso-da-imagem.ts';
export { DIMENSAO_MINIMA, LARGURA_MINIMA, PROPORCAO_DA_MOLDURA, alturaDoPiso } from './piso-da-imagem.ts';

/**
 * A recusa COMO O OPERADOR A LE, e ela nao fala "16:9": o cliente perdeu tempo
 * exatamente aqui. A frase antiga era *"A imagem precisa ter pelo menos 600 ×
 * 600 pixels. Esta tem 1028 × 578. Escolha outra imagem."* -- ela dava um
 * numero e um impasse, sem dizer por que a foto grande que ele escolheu virou
 * um recorte pequeno, nem o que fazer.
 *
 * Agora ela diz **o que fazer**: foto maior, e que o enquadramento corta (e o
 * zoom corta mais). Os numeros saem de [DIMENSAO_MINIMA], proposito a
 * proposito, e nunca escritos a mao.
 *
 * ## E ela nomeia a LARGURA, que e o que a pessoa escolhe
 *
 * Desde 03/11/2026 a frase diz *"pelo menos 600 pixels de largura e 338 de
 * altura"* em vez de *"600 × 338 pixels"*. A largura vem primeiro porque e ela
 * que a pessoa controla ao escolher a foto: com moldura forcada, a altura do
 * recorte sai da largura. Os DOIS numeros ficam porque a conferencia e dos
 * dois -- uma foto 700 x 300 e larga o bastante e **baixa** demais, e dizer so
 * a largura mentiria sobre por que ela foi recusada.
 */
function textoDaMinima(proposito: Proposito, dimensao?: { width: number; height: number }): string {
  const m = DIMENSAO_MINIMA[proposito];
  const base = `A imagem precisa ter pelo menos ${String(m.largura)} pixels de largura e ${String(m.altura)} de altura.`;
  const saida = 'Escolha uma foto maior: o enquadramento corta a imagem, e dar zoom corta mais ainda.';
  return dimensao ? `${base} Esta tem ${String(dimensao.width)} × ${String(dimensao.height)}. ${saida}` : `${base} ${saida}`;
}

/**
 * Largura e altura como o navegador as le do arquivo; `undefined` quando ele nao
 * sabe ler.
 */
export async function lerDimensao(arquivo: Blob): Promise<{ width: number; height: number } | undefined> {
  if (typeof globalThis.createImageBitmap !== 'function') return undefined;
  try {
    const bitmap = await globalThis.createImageBitmap(arquivo);
    const { width, height } = bitmap;
    bitmap.close();
    return { width, height };
  } catch {
    return undefined;
  }
}

function megabytes(bytes: number): string {
  return (bytes / 1_048_576).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
}

/** O que da para conferir antes do envio (UX 29.4). */
export function conferirArquivo(arquivo: { type: string; size: number }): string | undefined {
  if (!(TIPOS_ACEITOS as readonly string[]).includes(arquivo.type)) return 'Use JPG, PNG ou WebP.';
  if (arquivo.size > LIMITE_DE_BYTES) return `Esta imagem tem ${megabytes(arquivo.size)} MB. O limite é ${LIMITE_EM_MB} MB.`;
  return undefined;
}

/** Confere a dimensao no navegador quando ele sabe ler a imagem. */
export async function conferirDimensao(arquivo: Blob, proposito: Proposito): Promise<string | undefined> {
  const d = await lerDimensao(arquivo);
  if (!d) return undefined;
  const minimo = DIMENSAO_MINIMA[proposito];
  return d.width < minimo.largura || d.height < minimo.altura ? textoDaMinima(proposito, d) : undefined;
}

export class FalhaDeEnvio extends Error {
  constructor(public readonly mensagem: string) {
    super(mensagem);
  }
}

/**
 * O 429 do pedido de politica, COMO O OPERADOR O LE.
 *
 * ## Por que esta frase existe (cliente, 16/12/2026)
 *
 * *"esta dando erro na hora de subir produto"*, e o erro era **429**: o teto de
 * `createAdminCatalogImageIntent` recusou o pedido da politica. Ate aqui o
 * painel caia no *"A imagem nao foi enviada."* generico, que e **falso duas
 * vezes** -- nada de errado com a imagem, e tentar outra foto nao resolve. Quem
 * leu aquilo trocou de arquivo, gastou outra unidade do balde e levou 429 de
 * novo.
 *
 * O prazo sai do `Retry-After` e **so dele**. Sem cabecalho a frase nao cita
 * numero: inventar "tente em 1 minuto" num teto de uma hora e mandar a pessoa
 * de volta para o mesmo erro.
 */
export function mensagemDoTeto(retryAfter: string | null | undefined): string {
  const espera = esperaPorExtensoOuNada(retryAfter);
  const quando = espera === undefined ? 'Tente de novo mais tarde.' : `Tente de novo em ${espera}.`;
  return `O limite de envios de imagem por hora foi atingido. ${quando}`;
}

/**
 * Manda os bytes pelo metodo da politica, com progresso (fetch nao informa
 * progresso de envio).
 */
export function enviarBytes(
  politica: Esquemas['UploadIntent'],
  arquivo: Blob,
  aoProgredir: (porcentagem: number) => void,
): Promise<void> {
  return new Promise((resolver, rejeitar) => {
    const xhr = new XMLHttpRequest();
    const metodo = politica.method ?? 'POST';
    xhr.open(metodo, politica.url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) aoProgredir(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolver() : rejeitar(new FalhaDeEnvio('A imagem não foi enviada.')));
    xhr.onerror = () => rejeitar(new FalhaDeEnvio('A imagem não foi enviada.'));
    if (metodo === 'PUT') {
      for (const [nome, valor] of Object.entries(politica.headers ?? {})) {
        if (nome.toLowerCase() !== 'content-length') xhr.setRequestHeader(nome, valor);
      }
      xhr.send(arquivo);
    } else {
      const formulario = new FormData();
      for (const [nome, valor] of Object.entries(politica.fields ?? {})) formulario.append(nome, valor);
      formulario.append('file', arquivo);
      xhr.send(formulario);
    }
  });
}

/** Politica + bytes. Devolve o `upload_id` que a escrita do item confirma. */
export async function enviarImagem(
  api: ClienteDaApi,
  arquivo: File,
  proposito: Proposito,
  aoProgredir: (porcentagem: number) => void,
): Promise<string> {
  const dimensao = await lerDimensao(arquivo);
  const { data, error, response } = await api.POST('/admin/media/catalog-image-intents', {
    body: { purpose: proposito, content_type: arquivo.type as TipoAceito, byte_size: arquivo.size, ...(dimensao ?? {}) },
  });
  if (!data) {
    if (response.status === 415) throw new FalhaDeEnvio('Use JPG, PNG ou WebP.');
    if (response.status === 422 && tipoDoProblema(error) === 'image-too-small') throw new FalhaDeEnvio(textoDaMinima(proposito, dimensao));
    if (response.status === 429 || tipoDoProblema(error) === 'rate-limited') {
      throw new FalhaDeEnvio(mensagemDoTeto(response.headers.get('Retry-After')));
    }
    throw new FalhaDeEnvio('A imagem não foi enviada.');
  }
  await enviarBytes(data, arquivo, aoProgredir);
  return data.upload_id;
}
