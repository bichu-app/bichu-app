import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const DO_WORKER = 'src/bin/worker.ts';
const DA_API = 'src/bin/api.ts';

function ler(caminho: string): string {
  try {
    return readFileSync(caminho, 'utf8');
  } catch {
    throw new Error(
      `não foi possível ler ${caminho} a partir de ${process.cwd()}. ` +
        'Este teste confere a fiação por texto e precisa rodar da raiz do ' +
        'repositório; um teste que não acha o arquivo precisa REPROVAR, e não ' +
        'passar por vacuidade.',
    );
  }
}

void describe('fiação do push em src/bin/worker.ts', () => {
  void it('o worker monta o remetente de push, e monta pela escolha', () => {
    assert.match(
      ler(DO_WORKER),
      /criarPushSender\(\s*config\.push\s*\)/,
      'o worker não monta mais o remetente de push. Sem esta linha, a porta ' +
        '`PushSender`, os dois adaptadores e a porteira de `conteudo-do-push.ts` ' +
        'viram código morto — a mesma família de `invalidarTodasAsSessoes` e da rota ' +
        'do webhook de entrega.',
    );
  });

  void it('o transporte escolhido sai no log de subida', () => {
    assert.match(
      ler(DO_WORKER),
      /push\.transporte/,
      'o worker não anuncia mais por onde manda push na subida',
    );
  });

  void it('nenhum processo monta o adaptador do FCM por fora da escolha', () => {
    for (const caminho of [DO_WORKER, DA_API]) {
      assert.doesNotMatch(
        ler(caminho),
        /criarPushSenderFcm/,
        `${caminho} monta o adaptador do FCM direto, por fora de \`criarPushSender\`: ` +
          'o transporte deixa de ser escolha de configuração e passa a ser fato, em ' +
          'todo ambiente que rodar este processo.',
      );
    }
  });
});

void describe('fiação do push de mensagem nova (cliente, 23/12/2026)', () => {
  void it('o worker trata `conversation.message_notify` e entrega pelo adaptador de push', () => {
    const worker = ler(DO_WORKER);
    assert.match(
      worker,
      /trabalho\.kind === TRABALHO_DO_AVISO_DE_MENSAGEM/,
      'o worker não trata mais o trabalho do push de mensagem nova: ele cai em ' +
        '"tipo sem tratador" e falha, e nenhuma mensagem avisa ninguém.',
    );
    assert.match(
      worker,
      /criarAvisoDeMensagemPorPush\(\{[\s\S]*?push,/,
      'o worker não monta a entrega do push de mensagem com o remetente escolhido',
    );
  });

  void it('a API entrega a MESMA fila aos dois envios: com conta e do achador por token', () => {
    const api = ler(DA_API);
    assert.match(api, /criarFilaDoAvisoDeMensagem\(criarJobQueue\(db, ids\)\)/);
    const montagens = api.match(
      /new (?:ConversationService|ConversaDoAchadorService)\(\{[\s\S]*?\n {2}\}\);/g,
    );
    assert.equal(montagens?.length, 2, 'a API não monta mais os dois serviços de conversa');
    for (const montagem of montagens ?? []) {
      assert.match(
        montagem,
        /avisoDeMensagem,/,
        'um dos serviços de envio não recebe a fila do push: aquele lado da conversa nunca avisa',
      );
    }
  });
});
