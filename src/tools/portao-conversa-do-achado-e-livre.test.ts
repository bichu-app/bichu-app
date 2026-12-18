import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { EXIGENCIA_DE_CANAL } from '../shared/autorizacao/matriz-de-capacidades.js';

/**
 * **O PORTAO DA CONVERSA QUE DEVOLVE O PET.**
 *
 * O cliente decidiu em 02/11/2026 que a conversa do achado e livre -- *"ele so
 * pode entrar em um pet perdido, e clicar em enviar mensagem ao tutor"* -- e que
 * a conversa GERAL entre pessoas exige verificacao.
 *
 * **Em 02/11/2026, medindo para ligar a segunda, descobriu-se que a primeira era a
 * unica que existia:** `conversations.found_report_id` e `NOT NULL UNIQUE` e
 * `abrirPorAviso` e o unico caminho de criacao, entao TODA conversa deste produto
 * e conversa de achado. A trava chegou a ser ligada e reprovou 7 casos de
 * integracao com `409 !== 200`, travando o tutor e o achador com conta na
 * conversa do pet achado. Ela foi retirada e a capacidade ficou declarada e nao
 * ligada -- ver `conversa_entre_pessoas` na matriz.
 *
 * **Este portao e o que impede a trava de voltar por engano.** Ele mede, em
 * codigo e nao em prosa, que a superficie do achador nao consulta a matriz, e que
 * a superficie geral so a consulta pela porta da conversa de CONEXAO, que existe
 * desde 18/12/2026 (`origin = connection`) e e a unica que a trava alcanca.
 *
 * Mora em `src/tools/` porque le arquivo, e `application/` nao conhece
 * `node:fs` -- a regra de camada do ESLint reprova, e reprovou a primeira versao
 * deste arquivo. O precedente e `portao-regua-do-canal-de-contato`.
 */
const SERVICO_GERAL = join('src', 'modules', 'messaging', 'application', 'conversation-service.ts');
const SERVICO_DO_ACHADOR = join('src', 'modules', 'messaging', 'application', 'conversa-do-achador.ts');
const EXIGENCIA_DA_CONEXAO = join(
  'src',
  'modules',
  'messaging',
  'application',
  'exigencia-da-conversa-de-conexao.ts',
);
const ROTAS_DO_ACHADOR = join(
  'src',
  'modules',
  'messaging',
  'adapters',
  'http',
  'finder-conversation-routes.ts',
);

/** A fonte **sem a prosa**: a medicao e sobre o que o compilador le. */
function apenasCodigo(caminho: string): string {
  return readFileSync(caminho, 'utf8')
    .split('\n')
    .filter((linha) => {
      const t = linha.trim();
      return !(t.startsWith('*') || t.startsWith('/*') || t.startsWith('//'));
    })
    .join('\n');
}

const NOMES_DA_MATRIZ = [
  'matriz-de-capacidades',
  'recusaDaCapacidade',
  'recusaPorExigenciaDeCanal',
  'recusaPorPrazoDoTelefone',
];

void describe('a conversa do achado e livre, e nenhuma das duas superficies e gateada', () => {
  void it('ISCA DA ISCA: a varredura le os tres arquivos e acha o que eles declaram', () => {
    assert.ok(apenasCodigo(SERVICO_GERAL).includes('abrirPorAviso'));
    assert.ok(apenasCodigo(SERVICO_DO_ACHADOR).includes('class ConversaDoAchadorService'));
    assert.ok(apenasCodigo(ROTAS_DO_ACHADOR).includes('finder_token'));
  });

  void it('a capacidade da conversa do achado e `nenhuma`', () => {
    assert.equal(
      EXIGENCIA_DE_CANAL.conversa_do_achado,
      'nenhuma',
      'a conversa do achado passou a exigir verificacao. Ela e LIVRE DO INICIO AO FIM ' +
        '(cliente, 02/11/2026): ler, responder, bloquear e denunciar sao quatro operacoes, e ' +
        'travar qualquer uma que nao seja a primeira mata a conversa que devolve o pet.',
    );
  });

  void it('o caso de uso do ACHADOR nao consulta a matriz, em ponto nenhum', () => {
    const codigo = apenasCodigo(SERVICO_DO_ACHADOR);
    for (const nome of NOMES_DA_MATRIZ) {
      assert.ok(
        !codigo.includes(nome),
        `a conversa do ACHADOR passou a consultar a matriz (\`${nome}\`). A superficie e por ` +
          '`finder_token` e alcanca quem NAO TEM CONTA: nao ha `UserId` de onde ler evidencia, ' +
          'e travar ali mata a conversa que devolve o pet. Se a decisao mudou, mude a ' +
          'decisao -- e nao o `import`.',
      );
    }
  });

  /**
   * **A TRAVA FOI LIGADA EM 18/12/2026, E SO PARA A CONVERSA DE CONEXAO.**
   *
   * Ate ali `conversa_entre_pessoas` estava declarada e nao ligada, porque nao
   * existia conversa entre pessoas: toda conversa vinha de um aviso de achado, e
   * ligar a trava reprovou 7 casos de integracao travando o tutor na conversa do
   * proprio pet. A migracao `20261218000001` criou `origin = connection`, e com ela
   * a conversa que a trava deveria cobrir.
   *
   * **O que este caso mede agora:** o servico geral NAO importa a matriz. Ele chega
   * nela por UMA porta, `exigencia-da-conversa-de-conexao.ts`, e o caso seguinte
   * mede que essa porta devolve `null` para a origem do achado ANTES de consultar a
   * matriz, e que ela so fala de `conversa_entre_pessoas`.
   */
  void it('o servico GERAL nao importa a matriz: chega nela so pela porta da conexao', () => {
    const codigo = apenasCodigo(SERVICO_GERAL);
    for (const nome of NOMES_DA_MATRIZ) {
      assert.ok(
        !codigo.includes(nome),
        `\`conversation-service.ts\` passou a consultar a matriz direto (\`${nome}\`).\n` +
          'A conversa do ACHADO e livre do inicio ao fim (cliente, 02/11/2026), e a trava de ' +
          '`conversa_entre_pessoas` so vale para a conversa de CONEXAO. A unica porta e ' +
          '`exigencia-da-conversa-de-conexao.ts`, que recorta a origem antes de perguntar a ' +
          'matriz: uma chamada direta aqui pode esquecer o recorte e travar o pet achado.',
      );
    }
    assert.ok(
      codigo.includes('recusaDaConversaDeConexao'),
      'o servico deixou de passar pela porta da conexao: a trava de 02/11/2026 voltou a ' +
        'estar desligada para a conversa entre conexoes, que agora existe',
    );
  });

  void it('a porta da conexao recorta a origem ANTES de perguntar a matriz', () => {
    const codigo = apenasCodigo(EXIGENCIA_DA_CONEXAO);
    const recorte = codigo.indexOf("if (origem !== 'connection') return null;");
    const pergunta = codigo.indexOf('recusaDaCapacidade(');
    assert.ok(recorte >= 0, 'a porta perdeu o recorte por origem: a conversa do achado seria travada');
    assert.ok(
      pergunta > recorte,
      'a matriz e consultada antes do recorte por origem: a conversa do achado passaria por ela',
    );
    assert.ok(codigo.includes("'conversa_entre_pessoas'"));
    assert.ok(
      !codigo.includes("'conversa_do_achado'"),
      'a porta da CONEXAO passou a falar da capacidade do ACHADO',
    );
  });

  void it('as quatro operacoes do achador seguem de pe, e o teto delas e por token', () => {
    const rotas = readFileSync(ROTAS_DO_ACHADOR, 'utf8');
    for (const operacao of ['getFinderConversation', 'postFinderMessage']) {
      assert.ok(
        rotas.includes(operacao),
        `\`${operacao}\` saiu da superficie do achador. LER e RESPONDER nao podem sair: a ` +
          'conversa do achado e livre DO INICIO AO FIM, e sem a resposta ela morre no ' +
          'primeiro turno.',
      );
    }
    for (const operacao of ['blockFinderConversation', 'reportFinderConversation']) {
      assert.ok(
        rotas.includes(operacao),
        `\`${operacao}\` saiu da superficie do achador.\n` +
          'ELA ESTA DECIDIDA PARA SAIR pelo cliente (02/11/2026: "o achador nao deve bloquear ' +
          'e nem denunciar... ele e praticamente um usuario anonimo"), MAS a retirada reprova ' +
          'o portao de compatibilidade com `api-path-removed-without-deprecation` em nivel ' +
          'ERR. Se voce a fez por essa decisao, tire esta assercao junto -- e leia ' +
          '`conversa_do_achado` na matriz primeiro, porque a saida pode ser a rota RECUSAR em ' +
          'vez de deixar de existir.',
      );
    }
    assert.ok(
      rotas.includes('finder_token'),
      'a superficie do achador deixou de contar por `finder_token`. Ela e desenhada para quem ' +
        'NAO TEM CONTA, e e isso que torna impossivel exigir verificacao ali.',
    );
  });
});
