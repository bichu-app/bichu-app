/**
 * TODA RODADA DO EXPURGO FICA REGISTRADA (decisão do cliente de 19/12/2026).
 *
 * Até aqui o resultado só existia na linha `privacy.account_purge` do log do
 * worker, que só saía quando havia candidata. O cliente decide ligar o expurgo
 * lendo a simulação, e passou a ler no painel.
 *
 * | mexa em | reprova |
 * |---|---|
 * | não chamar `execucoes.registrar` | todos os casos de registro |
 * | registrar só quando há candidata | `a rodada sem conta também registra` |
 * | gravar o modo errado | `simulação registra...` e `ligado registra...` |
 * | deixar a falha do registro derrubar a rodada | `a falha do registro não desfaz a rodada` |
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Instant, UserId } from '../../../shared/types/brands.js';
import type { AuditEvent } from '../../audit/ports/audit-log.js';
import type {
  ExecucaoDoExpurgo,
  ExpurgoDeContaRepository,
  ObjetoDoExpurgo,
  PassoDoExpurgo,
  RegistroDeExecucoesDoExpurgo,
} from '../ports/expurgo-de-conta.js';
import { expurgarContasExcluidas, type ModoDoExpurgo } from './expurgar-contas-excluidas.js';

const AGORA = Date.parse('2026-12-19T12:00:00.000Z') as Instant;
const CONTA_A = '018f3a2b-0000-7000-8000-00000000000a' as UserId;
const CONTA_B = '018f3a2b-0000-7000-8000-00000000000b' as UserId;

/** O plano de mentira, na ordem em que ele "executa". */
const PASSOS: readonly PassoDoExpurgo[] = [
  { passo: 'pets.owner_user_id:apagar', linhas: 2 },
  { passo: 'user_devices.user_id:apagar', linhas: 1 },
  { passo: 'users:lapide', linhas: 1 },
];

function expurgoDeMentira(candidatas: readonly UserId[]): ExpurgoDeContaRepository & { executadas: UserId[] } {
  const executadas: UserId[] = [];
  return {
    executadas,
    candidatas: () => Promise.resolve(candidatas),
    objetos: (): Promise<readonly ObjetoDoExpurgo[]> =>
      Promise.resolve([
        { classe: 'privado', chave: 'a/original' },
        { classe: 'publico', chave: 'a/thumb' },
      ]),
    simular: () => Promise.resolve(PASSOS),
    executar: (conta) => {
      executadas.push(conta);
      return Promise.resolve(PASSOS);
    },
  };
}

function registroEmMemoria(): RegistroDeExecucoesDoExpurgo & { rodadas: ExecucaoDoExpurgo[] } {
  const rodadas: ExecucaoDoExpurgo[] = [];
  return {
    rodadas,
    registrar: (e) => {
      rodadas.push(e);
      return Promise.resolve();
    },
    ultima: () => Promise.resolve(rodadas.at(-1) ?? null),
  };
}

function rodar(
  modo: ModoDoExpurgo,
  opcoes: {
    candidatas?: readonly UserId[];
    execucoes?: RegistroDeExecucoesDoExpurgo;
    falhasDoRegistro?: unknown[];
  } = {},
) {
  const apagados: ObjetoDoExpurgo[] = [];
  const trilha: AuditEvent[] = [];
  const expurgo = expurgoDeMentira(opcoes.candidatas ?? [CONTA_A, CONTA_B]);
  const execucoes = opcoes.execucoes ?? registroEmMemoria();
  const promessa = expurgarContasExcluidas({
    modo,
    expurgo,
    apagarObjeto: (o) => {
      apagados.push(o);
      return Promise.resolve();
    },
    trilha: {
      record: (e) => {
        trilha.push(e);
        return Promise.resolve();
      },
    },
    clock: { now: () => AGORA },
    registrarFalha: (conta, erro) => {
      throw new Error(`falhou na conta ${conta}: ${String(erro)}`);
    },
    execucoes,
    registrarFalhaDoRegistro: (erro) => {
      opcoes.falhasDoRegistro?.push(erro);
    },
  });
  return { promessa, apagados, trilha, expurgo, execucoes };
}

void describe('a rodada do expurgo fica registrada para o painel (19/12/2026)', () => {
  void it('simulação registra a rodada como simulação, com o que FARIA, sem apagar nada', async () => {
    const execucoes = registroEmMemoria();
    const { promessa, apagados, trilha, expurgo } = rodar('simulacao', { execucoes });
    await promessa;

    assert.deepEqual(apagados, [], 'a simulação apagou arquivo');
    assert.deepEqual(trilha, [], 'a simulação gravou na trilha');
    assert.deepEqual(expurgo.executadas, [], 'a simulação executou o plano');
    assert.equal(execucoes.rodadas.length, 1, 'REPROVA: a simulação não ficou registrada; o painel não tem o que mostrar');
    assert.deepEqual(execucoes.rodadas[0], {
      modo: 'simulacao',
      inicio: AGORA,
      fim: AGORA,
      examinadas: 2,
      expurgadas: 2,
      falhas: 0,
      objetos: 4,
      passos: [
        { passo: 'pets.owner_user_id:apagar', linhas: 4 },
        { passo: 'user_devices.user_id:apagar', linhas: 2 },
        { passo: 'users:lapide', linhas: 2 },
      ],
    });
  });

  void it('ligado registra a rodada como real, com o que APAGOU, na ordem do plano', async () => {
    const execucoes = registroEmMemoria();
    const { promessa, apagados, expurgo } = rodar('ligado', { execucoes });
    await promessa;

    assert.equal(apagados.length, 4);
    assert.deepEqual(expurgo.executadas, [CONTA_A, CONTA_B]);
    const rodada = execucoes.rodadas[0];
    assert.ok(rodada !== undefined, 'REPROVA: a rodada real não ficou registrada');
    assert.equal(rodada.modo, 'ligado', 'REPROVA: a rodada real ficou registrada como simulação');
    assert.equal(rodada.expurgadas, 2);
    assert.equal(rodada.objetos, 4);
    assert.deepEqual(
      rodada.passos.map((p) => p.passo),
      PASSOS.map((p) => p.passo),
      'REPROVA: os passos não saíram na ordem do plano',
    );
  });

  void it('a rodada sem conta também registra: "rodou e não havia nada" não é "parou"', async () => {
    const execucoes = registroEmMemoria();
    await rodar('simulacao', { candidatas: [], execucoes }).promessa;

    assert.deepEqual(execucoes.rodadas, [
      { modo: 'simulacao', inicio: AGORA, fim: AGORA, examinadas: 0, expurgadas: 0, falhas: 0, objetos: 0, passos: [] },
    ]);
  });

  void it('a falha do registro não desfaz a rodada e vai para o log', async () => {
    const falhas: unknown[] = [];
    const quebrado: RegistroDeExecucoesDoExpurgo = {
      registrar: () => Promise.reject(new Error('banco fora')),
      ultima: () => Promise.resolve(null),
    };
    const { promessa, expurgo } = rodar('ligado', { execucoes: quebrado, falhasDoRegistro: falhas });
    const resultado = await promessa;

    assert.equal(resultado.expurgadas, 2, 'a rodada real aconteceu e o resultado tem de dizer isso');
    assert.deepEqual(expurgo.executadas, [CONTA_A, CONTA_B]);
    assert.equal(falhas.length, 1, 'REPROVA: a falha do registro sumiu calada');
  });

  void it('o registro não leva conta nenhuma: só números', async () => {
    const execucoes = registroEmMemoria();
    await rodar('ligado', { execucoes }).promessa;
    const texto = JSON.stringify(execucoes.rodadas);
    for (const conta of [CONTA_A, CONTA_B]) {
      assert.ok(!texto.includes(conta), `REPROVA: a rodada registrada leva o id ${conta}`);
    }
  });
});
