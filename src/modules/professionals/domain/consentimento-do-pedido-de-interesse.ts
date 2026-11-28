/**
 * O consentimento do estabelecimento que PEDE para entrar no `Perto`, pelo
 * formulário público de `/para-profissionais` (pedido do cliente, 28/11/2026).
 *
 * ## Por que o texto mora aqui, e não um ponteiro para a versão de hoje
 *
 * O que a lei cobra não é a caixinha marcada na tela: é a demonstração de que
 * aquela pessoa, naquele dia, leu AQUELE texto. Texto muda; o que a pessoa leu
 * não. Por isso o registro guarda o texto, e este módulo é a única fonte dele.
 * O cliente manda a VERSÃO que exibiu, e o servidor grava o texto que ele mesmo
 * publica para aquela versão. Texto que o cliente mandasse não provaria nada,
 * porque o cliente é a parte interessada.
 *
 * A razão é a mesma, palavra por palavra, que o contrato já escreveu para o
 * consentimento do achador, e ela se aplica aqui pelo motivo idêntico: **quem
 * consente não tem conta.** Não há perfil onde reconsultar o que ele aceitou, e
 * esta linha é a única evidência que existe. Ponteiro passa a mentir sobre todo
 * consentimento antigo no dia em que o texto mudar, e mente em silêncio.
 *
 * E há um reforço que o caso do achador não tem: em 28/11/2026 o cliente decidiu
 * que o consentimento do profissional mora **só** na linha do pedido, como
 * histórico, e que a entrada aprovada continua nascendo `import` e `unclaimed`.
 * Isso torna a qualidade deste registro mais importante, e não menos, porque ele
 * é a única prova que vai existir.
 *
 * `TEXTOS` é **apenda, e nunca reescreve**, pelo mesmo motivo: a versão antiga
 * continua tendo de resolver para o texto que foi lido quando ela era a atual.
 *
 * ## Este módulo é a FONTE. A tela tem uma CÓPIA
 *
 * A cópia que o site exibe mora em
 * `web/src/conteudo/consentimento-do-pedido-de-interesse.json`, e ela é cópia por
 * necessidade e não por escolha: são dois contêineres, a imagem do site não
 * carrega `src/` e a imagem da API não carrega `web/`. Importar atravessado
 * funcionaria no worktree e quebraria na subida, que é a pior ordem possível para
 * descobrir.
 *
 * São dois literais em dois projetos, e por isso eles precisam de uma medição
 * entre si: se o site exibir um texto e o servidor gravar outro, o registro passa
 * a afirmar que a pessoa leu algo que ela NÃO leu, e deixa de ser prova para ser
 * prova falsa.
 *
 * ## O que este módulo NÃO faz
 *
 * Não decide se o pedido entra na fila, e não publica nada. A existência da linha
 * de `directory_interest_requests` é o pedido; a existência do consentimento
 * nela é o que autoriza a equipe a exibir o que o profissional mandou, se e
 * quando ela aprovar.
 */

/** A versão que a tela exibe hoje, e a que o site tem de carregar na cópia. */
export const VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO = '2026-11-28';

/** O teto de `consent_version` no contrato: rótulo de versão, não texto. */
const TAMANHO_MAXIMO_DA_VERSAO = 20;

/**
 * O texto que o profissional lê ao lado da caixa, por versão. **Apenda; não
 * reescreve linha nenhuma daqui.**
 *
 * O texto de `2026-11-28` é o que o cliente aprovou no protótipo naquele dia, sem
 * uma palavra alterada. Ele diz as quatro coisas que fazem este consentimento
 * existir: quem a pessoa declara ser, que ela tem o direito sobre as imagens que
 * mandou, o que exatamente o bichu pode exibir, e como pedir a saída depois. Sem
 * a última ele não seria livre, e sem as outras três não seria informado.
 */
const TEXTOS: ReadonlyMap<string, string> = new Map([
  [
    '2026-11-28',
    'Você confirma que trabalha neste estabelecimento ou é a pessoa que atende, ' +
      'que o logotipo e a foto que você mandou são seus ou você tem o direito de ' +
      'usar, e que o bichu pode mostrar o nome, as atividades, bairro, cidade, UF, ' +
      'telefone, site e as imagens no aplicativo e no site. Você pode pedir a saída ' +
      'depois, por oi@bichu.app.',
  ],
]);

/**
 * O texto publicado daquela versão, ou `undefined` se a versão não é nossa, e aí
 * não há consentimento a gravar, porque não se sabe o que a pessoa leu.
 */
export function textoDoConsentimentoDoPedido(versao: string): string | undefined {
  const limpa = versao.trim();
  if (limpa === '' || limpa.length > TAMANHO_MAXIMO_DA_VERSAO) return undefined;
  return TEXTOS.get(limpa);
}

/**
 * O consentimento **já resolvido**, como a gravação o recebe. Não há booleano
 * aqui: o que o corpo da requisição carrega é um ato (`accepted: true`, sem
 * `false` representável) mais a versão, e o que a linha guarda é instante, versão
 * e texto.
 */
export interface ConsentimentoDoPedidoResolvido {
  readonly versao: string;
  /** O texto que o SERVIDOR publica para aquela versão, resolvido aqui. */
  readonly texto: string;
}

/**
 * Resolve a versão declarada para o texto publicado, ou `undefined` quando a
 * versão não é conhecida. Quem chama transforma `undefined` em `400`: gravar
 * "consentiu" sem saber o que a pessoa leu é gravar nada.
 */
export function resolverConsentimentoDoPedido(
  versao: string,
): ConsentimentoDoPedidoResolvido | undefined {
  const texto = textoDoConsentimentoDoPedido(versao);
  if (texto === undefined) return undefined;
  return { versao: versao.trim(), texto };
}
