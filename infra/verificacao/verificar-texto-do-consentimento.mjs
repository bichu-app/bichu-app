#!/usr/bin/env node
/* global console, process */
// A diretiva acima nao e decoracao: o ESLint deste repositorio nao declara os
// globais de Node para `**/*.mjs` fora de `src/`, entao `console` e `process`
// reprovam em `no-undef`. Mesma linha que os outros portoes em `.mjs` carregam.
/**
 * PORTAO DOS TEXTOS DE CONSENTIMENTO: o que a tela EXIBE tem de ser, byte a
 * byte, o que o servidor GRAVA.
 *
 * SAO DOIS CONSENTIMENTOS desde 28/11/2026, e o portao cobre os DOIS:
 *
 *   1. o do ACHADOR, de 03/11/2026, para o contato dele chegar ao tutor;
 *   2. o do PEDIDO DE INTERESSE do profissional, de 28/11/2026, para o bichu
 *      exibir nome, telefone, site e imagens de um estabelecimento que pediu
 *      para aparecer no `Perto`.
 *
 * **Eles tem fontes e copias SEPARADAS, e isso e deliberado:** um e o
 * consentimento de quem achou um pet, o outro e o de um estabelecimento, as
 * finalidades sao diferentes e os textos nao podem convergir por descuido. O que
 * eles compartilham e a MEDICAO, que e este arquivo.
 *
 * O portao cobre cada um com a mesma regra, e a razao de existir e a mesma nos
 * dois, escrita abaixo na voz do primeiro.
 *
 * POR QUE ESTE ARQUIVO EXISTE
 * ===========================
 *
 * Decisao do cliente de 03/11/2026: o contato de quem acha o pet chega ao tutor
 * sob consentimento. O que legitima isso nao e a caixinha marcada na tela -- e o
 * registro, e dele a peca que importa e `finder_contact_consents.consent_text`:
 * **o texto exato que a pessoa leu, naquele dia**.
 *
 * O servidor grava o texto que ELE publica
 * (`src/modules/found/domain/consentimento-de-contato.ts`), resolvendo-o a partir
 * da VERSAO que o cliente informa. Nunca o texto que o cliente mandar: o cliente
 * e a parte interessada, e texto dele nao provaria nada.
 *
 * Mas a tela e do SITE, e e ela que a pessoa le. Sao DOIS literais, em DOIS
 * projetos -- exatamente a forma do defeito que o portao da versao dos termos
 * mediu em 01/11/2026 (`verificar-versao-dos-termos.mjs`): dois valores mantidos
 * iguais por coincidencia, com nada medindo a igualdade. Ali o aceite apontava
 * para uma versao que nunca esteve no ar.
 *
 * Aqui a consequencia e pior, e nao igual: se o site exibir um texto e o servidor
 * gravar outro, o registro passa a afirmar que a pessoa leu algo que ela NAO leu.
 * Deixa de ser prova e passa a ser prova falsa -- e o que ele autoriza e entregar
 * dado pessoal de alguem sem conta a um terceiro.
 *
 * O CONSERTO nao e disciplina: e esta medicao. A FONTE e o servidor; a COPIA e
 * `web/src/conteudo/consentimento-do-achador.json`; e aqui elas sao comparadas.
 *
 * POR QUE O SITE NAO LE A FONTE DIRETO
 * =====================================
 *
 * Porque sao dois conteineres. A imagem do site nao carrega `src/`, e a imagem da
 * API nao carrega `web/`. Importar atravessado "funcionaria" no worktree e
 * quebraria na subida -- que e a pior ordem possivel para descobrir.
 *
 * COMO RODAR
 * ==========
 *
 *   npm run build   # o portao le o JS compilado da fonte, e nao o TypeScript
 *   node infra/verificacao/verificar-texto-do-consentimento.mjs
 *   node infra/verificacao/verificar-texto-do-consentimento.mjs --autoteste
 */
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

/**
 * As quatro afirmacoes que o texto do ACHADOR tem de carregar. Sem a ultima ele
 * nao e LIVRE; sem as outras nao e INFORMADO.
 */
const EXIGIDAS_DO_ACHADOR = [
  ['tutor', 'para QUEM os dados vao'],
  ['finalidade exclusiva', 'que a finalidade e UMA, e limitada'],
  ['nome, e-mail e telefone', 'O QUE sai'],
  ['opcional', 'que da para avisar SEM compartilhar, e e o que torna o consentimento livre'],
];

/**
 * As quatro do PEDIDO DE INTERESSE. Elas sao OUTRAS porque o consentimento e
 * outro: aqui ninguem compartilha contato com um terceiro, e quem consente
 * autoriza a EXIBICAO publica do proprio negocio.
 *
 * Sem a primeira nao se sabe quem consentiu; sem a segunda nao ha direito sobre
 * a imagem enviada; sem a terceira nao se sabe o que vai aparecer; e sem a
 * quarta o consentimento nao e reversivel, e por isso nao e livre.
 */
const EXIGIDAS_DO_PEDIDO = [
  ['trabalha neste estabelecimento', 'QUEM a pessoa declara ser'],
  ['direito de usar', 'que o logotipo e a foto sao dela, ou que ela pode usa-los'],
  ['telefone, site e as imagens', 'O QUE exatamente pode ser exibido'],
  ['pedir a saída depois', 'como sair, e e isso que torna o consentimento reversivel'],
];

/**
 * Os consentimentos cobertos, com a fonte, a copia e o que o texto tem de dizer.
 *
 * **Lista e nao dois blocos copiados:** o dia em que existir um terceiro
 * consentimento, ele entra aqui e ganha a medicao inteira de graca. Dois blocos
 * copiados sao dois lugares que divergem.
 */
const CONSENTIMENTOS = [
  {
    nome: 'do achador',
    fonteCompilada: 'dist/modules/found/domain/consentimento-de-contato.js',
    fonteTs: 'src/modules/found/domain/consentimento-de-contato.ts',
    copiaDoSite: 'web/src/conteudo/consentimento-do-achador.json',
    exportDaVersao: 'VERSAO_ATUAL_DO_CONSENTIMENTO',
    exportDoTexto: 'textoDoConsentimento',
    exigidas: EXIGIDAS_DO_ACHADOR,
  },
  {
    nome: 'do pedido de interesse do profissional',
    fonteCompilada:
      'dist/modules/professionals/domain/consentimento-do-pedido-de-interesse.js',
    fonteTs: 'src/modules/professionals/domain/consentimento-do-pedido-de-interesse.ts',
    copiaDoSite: 'web/src/conteudo/consentimento-do-pedido-de-interesse.json',
    exportDaVersao: 'VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO',
    exportDoTexto: 'textoDoConsentimentoDoPedido',
    exigidas: EXIGIDAS_DO_PEDIDO,
  },
];

/**
 * Compara, e devolve a lista de desacordos. Separada de [main] para o autoteste
 * poder exercita-la com valores que ela nunca veria em disco.
 */
export function desacordos(fonte, copia, copiaDoSite = 'a copia do site') {
  const achados = [];

  if (typeof copia.versao !== 'string' || copia.versao.trim() === '') {
    achados.push(`${copiaDoSite} nao declara \`versao\`: sem ela a tela nao sabe o que mandar no corpo.`);
    return achados;
  }
  if (typeof copia.texto !== 'string' || copia.texto.trim() === '') {
    achados.push(`${copiaDoSite} nao declara \`texto\`: a tela exibiria caixinha sem texto, que nao e consentimento.`);
    return achados;
  }

  if (copia.versao !== fonte.versaoAtual) {
    achados.push(
      `a versao do site e \`${copia.versao}\` e a do servidor e \`${fonte.versaoAtual}\`. ` +
        'A tela mandaria uma versao que o servidor nao trata como atual.',
    );
  }

  const textoDaFonte = fonte.textoDe(copia.versao);
  if (textoDaFonte === undefined) {
    achados.push(
      `o servidor nao publica texto para a versao \`${copia.versao}\`, entao ele RECUSARIA ` +
        'com 400 todo consentimento que esta tela coletasse.',
    );
    return achados;
  }

  if (copia.texto !== textoDaFonte) {
    achados.push(
      'o texto que a TELA exibe nao e o que o SERVIDOR grava. O registro afirmaria que a ' +
        'pessoa leu o texto do servidor, e ela leu o do site.\n' +
        `  tela    : ${JSON.stringify(copia.texto)}\n` +
        `  servidor: ${JSON.stringify(textoDaFonte)}`,
    );
  }

  return achados;
}

/**
 * As afirmacoes que o texto tem de carregar para o consentimento existir, por
 * consentimento. Medir isto aqui e o que impede alguem "enxugar" o texto no dia
 * em que ele parecer comprido.
 *
 * As `exigidas` entram por ARGUMENTO desde 28/11/2026: os dois consentimentos
 * exigem coisas diferentes, e uma lista global faria o texto de um ser medido
 * contra o conteudo do outro, que e aprovar por acidente.
 */
export function faltasDeConteudo(texto, exigidas) {
  return exigidas.filter(([trecho]) => !texto.includes(trecho)).map(
    ([trecho, porque]) => `o texto nao diz \`${trecho}\`, e e ele que carrega: ${porque}`,
  );
}

function lerFonte(consentimento) {
  if (!existsSync(consentimento.fonteCompilada)) {
    console.error(
      `REPROVA: ${consentimento.fonteCompilada} nao existe, entao este portao nao tem contra o que comparar.\n` +
        '  Rode `npm run build` antes. Nao conseguir conferir nao e aprovacao.',
    );
    process.exit(2);
  }
  return import(pathToFileURL(resolve(consentimento.fonteCompilada)).href);
}

/**
 * Confere UM consentimento, e devolve a lista de problemas dele.
 *
 * Nao sai do processo no meio: os dois sao conferidos e os problemas dos dois
 * aparecem juntos. Reprovar no primeiro esconderia o segundo, e quem conserta o
 * primeiro descobriria o outro so na volta seguinte.
 */
async function conferir(consentimento) {
  const modulo = await lerFonte(consentimento);
  const fonte = {
    versaoAtual: modulo[consentimento.exportDaVersao],
    textoDe: modulo[consentimento.exportDoTexto],
  };

  if (typeof fonte.versaoAtual !== 'string' || typeof fonte.textoDe !== 'function') {
    console.error(
      `REPROVA: ${consentimento.fonteTs} deixou de exportar \`${consentimento.exportDaVersao}\` ou ` +
        `\`${consentimento.exportDoTexto}\`. O portao nao consegue mais ler a fonte.`,
    );
    process.exit(2);
  }

  if (!existsSync(consentimento.copiaDoSite)) {
    console.error(
      `REPROVA: ${consentimento.copiaDoSite} nao existe, entao a tela nao tem texto para exibir.`,
    );
    process.exit(2);
  }

  const copia = JSON.parse(readFileSync(consentimento.copiaDoSite, 'utf8'));
  const problemas = [...desacordos(fonte, copia, consentimento.copiaDoSite)];

  const texto = fonte.textoDe(fonte.versaoAtual);
  if (typeof texto === 'string') {
    problemas.push(...faltasDeConteudo(texto, consentimento.exigidas));
  }

  return { problemas, versao: fonte.versaoAtual, texto };
}

async function main() {
  const resultados = [];
  let houveProblema = false;

  for (const consentimento of CONSENTIMENTOS) {
    const resultado = await conferir(consentimento);
    resultados.push({ consentimento, ...resultado });
    if (resultado.problemas.length > 0) houveProblema = true;
  }

  if (houveProblema) {
    console.error('REPROVA: texto de consentimento que nao bate.\n');
    for (const { consentimento, problemas } of resultados) {
      if (problemas.length === 0) continue;
      console.error(`  consentimento ${consentimento.nome}:`);
      for (const p of problemas) console.error(`    - ${p}`);
      console.error(
        `    A FONTE e o servidor. Edite ${consentimento.fonteTs} e traga a copia de ` +
          `${consentimento.copiaDoSite} junto, e nunca o contrario, porque e o servidor que ` +
          'GRAVA o texto no registro.\n',
      );
    }
    process.exit(1);
  }

  /**
   * **OS DOIS TEXTOS TEM DE SER DIFERENTES**, e esta conferencia nao e zelo: se
   * alguem copiasse o texto do achador para a copia do profissional e tambem
   * para a fonte dele, os dois casos acima passariam, e o registro afirmaria que
   * um estabelecimento consentiu em compartilhar o contato com o tutor de um pet.
   * Textos iguais em consentimentos de finalidades diferentes e defeito, nao
   * economia.
   */
  const textos = resultados.map((r) => r.texto);
  if (new Set(textos).size !== textos.length) {
    console.error(
      'REPROVA: dois consentimentos publicam o MESMO texto. As finalidades sao diferentes, ' +
        'e um texto so afirmaria que a pessoa consentiu com algo que ela nao leu.',
    );
    process.exit(1);
  }

  for (const { consentimento, versao, texto } of resultados) {
    console.log(
      `APROVADO (${consentimento.nome}): a tela exibe e o servidor grava o MESMO texto da ` +
        `versao \`${versao}\` (${texto.length} caracteres), e ele carrega as ` +
        `${String(consentimento.exigidas.length)} afirmacoes exigidas.`,
    );
  }
}

/**
 * As iscas. Sem elas, um portao que aprovasse tudo passaria -- e o
 * `verificar-versao-dos-termos` existe justamente porque "nada media a
 * igualdade".
 */
function autoteste() {
  const fonte = {
    versaoAtual: '2026-11-03',
    textoDe: (v) => (v === '2026-11-03' ? 'o texto de verdade' : undefined),
  };
  const falhas = [];
  const exigir = (rotulo, achados, deveriaReprovar) => {
    const reprovou = achados.length > 0;
    if (reprovou !== deveriaReprovar) {
      falhas.push(`${rotulo}: esperava ${deveriaReprovar ? 'REPROVA' : 'passe'}, veio o contrario`);
    }
  };

  exigir('copia igual', desacordos(fonte, { versao: '2026-11-03', texto: 'o texto de verdade' }), false);
  exigir('texto diferente', desacordos(fonte, { versao: '2026-11-03', texto: 'outro texto' }), true);
  exigir(
    'diferenca de UM caractere',
    desacordos(fonte, { versao: '2026-11-03', texto: 'o texto de verdade ' }),
    true,
  );
  exigir('versao desconhecida', desacordos(fonte, { versao: '1999-01-01', texto: 'o texto de verdade' }), true);
  exigir('sem versao', desacordos(fonte, { texto: 'o texto de verdade' }), true);
  exigir('sem texto', desacordos(fonte, { versao: '2026-11-03' }), true);
  exigir('texto vazio', desacordos(fonte, { versao: '2026-11-03', texto: '   ' }), true);

  // E a conferencia de CONTEUDO enxerga nos dois sentidos, para CADA lista.
  const completo =
    'Aceito compartilhar com o tutor deste pet os dados de contato que eu preenchi aqui ' +
    '(nome, e-mail e telefone), com a finalidade exclusiva de ele entrar em contato comigo. ' +
    'Compartilhar é opcional.';
  exigir('texto completo do achador', faltasDeConteudo(completo, EXIGIDAS_DO_ACHADOR), false);
  exigir(
    'texto do achador sem `opcional`',
    faltasDeConteudo(completo.replace(' Compartilhar é opcional.', ''), EXIGIDAS_DO_ACHADOR),
    true,
  );
  exigir(
    'texto do achador sem `finalidade exclusiva`',
    faltasDeConteudo(completo.replace('finalidade exclusiva', 'intencao'), EXIGIDAS_DO_ACHADOR),
    true,
  );

  const doPedido =
    'Você confirma que trabalha neste estabelecimento ou é a pessoa que atende, que o ' +
    'logotipo e a foto que você mandou são seus ou você tem o direito de usar, e que o bichu ' +
    'pode mostrar o nome, as atividades, bairro, cidade, UF, telefone, site e as imagens no ' +
    'aplicativo e no site. Você pode pedir a saída depois, por oi@bichu.app.';
  exigir('texto completo do pedido', faltasDeConteudo(doPedido, EXIGIDAS_DO_PEDIDO), false);
  exigir(
    'texto do pedido sem `pedir a saída depois`',
    faltasDeConteudo(
      doPedido.replace('Você pode pedir a saída depois, por oi@bichu.app.', ''),
      EXIGIDAS_DO_PEDIDO,
    ),
    true,
  );
  exigir(
    'texto do pedido sem `direito de usar`',
    faltasDeConteudo(doPedido.replace('o direito de usar', 'permissao'), EXIGIDAS_DO_PEDIDO),
    true,
  );

  /**
   * A ISCA QUE PEGA A TROCA DE LISTA. Medir o texto do pedido contra a lista do
   * achador tem de REPROVAR: foi para isso que as `exigidas` passaram a entrar
   * por argumento, e uma lista global aprovaria um texto pelo conteudo do outro.
   */
  exigir('texto do pedido medido pela lista do achador', faltasDeConteudo(doPedido, EXIGIDAS_DO_ACHADOR), true);
  exigir('texto do achador medido pela lista do pedido', faltasDeConteudo(completo, EXIGIDAS_DO_PEDIDO), true);

  // E AS DUAS LISTAS SAO DIFERENTES: iguais, a isca acima passaria por acidente.
  const trechosDoAchador = EXIGIDAS_DO_ACHADOR.map(([t]) => t).join('|');
  const trechosDoPedido = EXIGIDAS_DO_PEDIDO.map(([t]) => t).join('|');
  if (trechosDoAchador === trechosDoPedido) {
    falhas.push('as duas listas de conteudo exigido sao iguais: a troca de lista deixaria de ser medida');
  }

  if (falhas.length > 0) {
    console.error('REPROVA no autoteste: o portao nao mede o que diz medir.\n');
    for (const f of falhas) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(
    'autoteste: 16 iscas, o portao enxerga diferenca de um caractere, falta de conteudo e ' +
      'texto medido contra a lista do OUTRO consentimento.',
  );
}

if (process.argv.includes('--autoteste')) autoteste();
else await main();
