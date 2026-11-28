/**
 * O PISO DA IMAGEM, num ponto so -- a moldura, a largura decidida e a dimensao
 * minima que sai das duas.
 *
 * ## Por que este arquivo existe
 *
 * Em 02/11/2026 o cliente travou publicando uma recomendacao de
 * estabelecimento: a moldura de `directory_photo` e 16:9 e o piso era
 * 600 x 600, que e QUADRADO. Uma faixa 16:9 so alcanca 600 de ALTURA com 1067
 * de largura, entao a foto dele (1028 x 578) era recusada por uma regra que o
 * proprio recorte do produto nao conseguia cumprir. O 600 era o numero da
 * LOGO, que e quadrada, e vazou para a foto em 18/10/2026.
 *
 * Em 03/11/2026 ele travou de novo, agora na capa do encontro -- *"estou
 * testando na capa do evento e nao esta funcionando, ta dando o mesmo erro
 * antigo"* --, e disse o que esperava: *"as vezes a foto ja tem 600px de
 * largura e e muito grande na altura, ai precisa manter os 600px que e o
 * minimo, mas realizar o crop na altura"*.
 *
 * E fixou a regra que decide este desenho: *"sempre que estivermos falando de
 * upload de imagem, isso deve ser tratado no mesmo lugar, e as correcoes devem
 * ser realizadas em todos os lugares por ser o mesmo codigo"*.
 *
 * Por isso a dimensao minima **nao e uma tabela de pares escritos a mao**: a
 * altura e DERIVADA da proporcao da moldura. Par escrito a mao pode discordar
 * da moldura outra vez, e foi exatamente assim que o defeito nasceu -- ele
 * atravessou typecheck, eslint e a suite inteira.
 *
 * O arquivo e separado de `envio-de-imagem.ts` por uma razao mecanica:
 * `recorte-de-imagem.ts` importa VALORES de `envio-de-imagem.ts`, entao o
 * piso nao pode morar la e ler a moldura de la sem fechar um ciclo em tempo de
 * execucao. Aqui o unico import e de TIPO, que desaparece na compilacao.
 */
import type { Esquemas } from '../api/cliente.ts';

export type Proposito = Esquemas['AdminCatalogImageIntentInput']['purpose'];

/**
 * A proporcao da moldura por proposito, e ela NAO e escolha de tela: sai da
 * geometria das derivadas em `src/modules/media/domain/derivadas.ts`. O
 * servidor deriva a dele da MAIOR derivada com altura (`proporcaoDaMoldura`), e
 * este espelho e cobrado contra a largura decidida pelo portao da classe em
 * `test/recorte-de-imagem.test.ts`.
 */
export const PROPORCAO_DA_MOLDURA: Record<Proposito, number | null> = {
  store_item: null,
  network_event: 16 / 9,
  directory_logo: 1,
  directory_photo: 16 / 9,
  directory_gallery: 16 / 9,
};

/**
 * A moldura da imagem NAQUELA POSICAO da galeria, e `null` e moldura livre.
 *
 * ## Por que a moldura deixou de ser so do proposito (cliente, 05/11/2026)
 *
 * *"as imagens do evento que subimos, a capa esta correta, fazendo o crop, mas
 * deve subir tambem a foto no formato original e quando clicar para expandir
 * deve mostrar a imagem inteira, hoje as fotos estao sendo cropadas, e a unica
 * cropada tem que ser a da capa."*
 *
 * No encontro a capa **E a posicao 0** da mesma lista, com o mesmo proposito
 * (`network_event`): nao existe campo de capa nem proposito que a distinga. Uma
 * moldura por proposito, portanto, nao consegue dizer "a primeira corta e as
 * outras nao" -- e e exatamente isso que ele pediu.
 *
 * A regra nao e um caso especial escrito a mao: ela segue a derivada que
 * **aquela posicao consome**, que e o mesmo principio de [PROPORCAO_DA_MOLDURA].
 * Em `DERIVADAS_DO_ENCONTRO` a posicao 0 sai na `banner` (1280 x 720, com
 * altura, logo CORTA) e as posicoes 1+ saem na `card` e na `thumb`, que desde
 * 05/11/2026 **nao tem altura** -- `fit: 'inside'`, o servidor nao corta.
 * Recortar no navegador o que o servidor ia entregar inteiro era o defeito.
 *
 * **So o encontro tem galeria com capa embutida.** `store_item` ja e livre em
 * toda posicao, e `directory_gallery` segue 16:9 em todas porque a derivada dela
 * continua cortando -- ela foi SEPARADA da do encontro em 05/11 justamente para
 * nao herdar uma decisao que o cliente tomou sobre o encontro.
 *
 * **Limite conhecido:** reordenar depois do envio nao reprocessa a imagem. Quem
 * promove a foto 3 a capa fica com uma capa que o servidor fecha em 16:9 por
 * `sharp.strategy.attention`, e nao pelo enquadramento de ninguem. O painel
 * oferece `Reenquadrar` para desfazer isso; gravar a regiao exigiria o schema
 * `ImageCrop`, que SAIU do contrato em 31/10/2026 por decisao do cliente.
 */
export function proporcaoDaMolduraNaPosicao(proposito: Proposito, posicao: number): number | null {
  if (proposito === 'network_event' && posicao > 0) return null;
  return PROPORCAO_DA_MOLDURA[proposito];
}

/**
 * A LARGURA minima decidida de cada proposito -- o unico numero escrito a mao,
 * e o espelho de `LARGURA_MINIMA` em
 * `src/modules/media/ports/imagem-de-catalogo.ts`.
 *
 * ## A foto do local CAIU DE 1280 PARA 600 EM 28/11/2026
 *
 * Decisao do cliente, verbatim: *"baixa o piso da capa pra 600x338"*, tomada
 * junto com o formulario publico de pedido de interesse do profissional.
 *
 * **O motivo e COERENCIA, e nao mecanismo.** A capa que o estabelecimento envia
 * pelo formulario publico e conferida contra o piso de
 * `directory_interest_photo`, que e 600, e a aprovacao adota aquele ponteiro sem
 * reconferir dimensao: pelo mecanismo, 1280 aqui continuaria funcionando. O que
 * nao funcionaria e este painel recusar uma capa de 700 px na mesma entrada em
 * que exibe, ao lado, uma capa adotada de 600 px que ele mesmo aprovou.
 *
 * `directory_gallery` **fica em 1280**: a galeria nao recebe imagem de
 * formulario publico, entao nao ha a segunda regua que criaria a incoerencia.
 *
 * A premissa que escolheu o 1280 em 02/11/2026 ("no piso nada e ampliado") era
 * falsa de qualquer forma: o servidor usa `withoutEnlargement: true` nas duas
 * formas do `resize` e nunca amplia.
 */
export const LARGURA_MINIMA: Record<Proposito, number> = {
  store_item: 800,
  network_event: 600,
  directory_logo: 256,
  directory_photo: 600,
  directory_gallery: 1280,
};

/** A altura do piso: a que a moldura impoe a essa largura. */
export function alturaDoPiso(largura: number, proporcao: number | null): number {
  return proporcao === null ? largura : Math.round(largura / proporcao);
}

/**
 * A dimensao minima, **derivada**: nenhum par e escrito a mao.
 *
 * O piso derivado e PONTO FIXO, e isso foi medido e nao suposto: uma imagem
 * 600 x 338 recortada em 16:9 sai 600 x 338 -- o arredondamento cai no empate
 * exato (337,5), e `Math.round` o resolve para cima.
 */
export const DIMENSAO_MINIMA: Record<Proposito, { largura: number; altura: number }> = Object.fromEntries(
  (Object.keys(LARGURA_MINIMA) as Proposito[]).map((proposito) => {
    const largura = LARGURA_MINIMA[proposito];
    return [proposito, { largura, altura: alturaDoPiso(largura, PROPORCAO_DA_MOLDURA[proposito]) }];
  }),
) as Record<Proposito, { largura: number; altura: number }>;
