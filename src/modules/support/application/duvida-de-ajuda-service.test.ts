/**
 * A REGUA DA DUVIDA DE AJUDA E O CARACTERE, como no contrato e no banco.
 *
 * `HelpRequestInput` conta `minLength`/`maxLength` em caracteres (o Ajv do
 * Fastify usa `ucs2length`) e os dois `CHECK` de `help_requests` usam
 * `char_length`. O servico media `valor.length`, que conta unidades UTF-16: um
 * emoji vale duas. Medido por HTTP em 13/12/2026 contra a API da pilha efemera,
 * antes do conserto:
 *
 * - `subject: " \u{1F600} "` respondia `500` (o aparo deixa UM caractere, que
 *   valia 2 no servico e 1 no `CHECK help_requests_assunto_tamanho`), e o mesmo
 *   em `body` (`help_requests_corpo_tamanho`);
 * - 120 emojis de assunto e 4000 de texto, que o contrato aceita, eram
 *   recusados com `too_long`.
 *
 * Os casos de PISO e de TETO daqui reprovam com `limpo.length` de volta em
 * `aparado`. O duble da porta aceita qualquer linha, entao o 500 em si mora no
 * teste de integracao (`duvida-de-ajuda-grava-e-a-fila-le.test.ts`): aqui o que
 * se trava e a conta.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AppError } from '../../../shared/http/errors.js';
import { INSTANTE_FIXO, relogioParado } from '../../../shared/time/relogio-de-teste.js';
import type { Instant, UserId } from '../../../shared/types/brands.js';
import type { DuvidaParaRegistrar, DuvidasDeAjuda } from '../ports/duvidas-de-ajuda.js';
import {
  criarDuvidaDeAjudaService,
  TETO_DO_ASSUNTO,
  TETO_DO_TEXTO,
} from './duvida-de-ajuda-service.js';

/** Um caractere fora do plano basico: UM para o contrato e o banco, DOIS em `.length`. */
const EMOJI = '\u{1F600}';
const AUTOR = '018f3a2b-0000-7000-8000-0000000000a1' as UserId;
const CHAMADOR = { userId: AUTOR };
const ASSUNTO_BOM = 'Nao salva o segundo pet';
const TEXTO_BOM = 'Toda vez que eu aperto salvar, a tela volta para o comeco.';

function bancada() {
  const gravadas: { duvida: DuvidaParaRegistrar; agora: Instant }[] = [];
  const duvidas = {
    registrar: (duvida: DuvidaParaRegistrar, agora: Instant) => {
      gravadas.push({ duvida, agora });
      return Promise.resolve();
    },
    listarAFila: () => {
      throw new Error('o duble nao implementa listarAFila: nenhum caso daqui chega la');
    },
    marcarAtendida: () => {
      throw new Error('o duble nao implementa marcarAtendida: nenhum caso daqui chega la');
    },
  } as unknown as DuvidasDeAjuda;
  return { gravadas, servico: criarDuvidaDeAjudaService(duvidas, relogioParado()) };
}

/** Os campos recusados, na ordem em que vieram. Reprova se nao houve recusa. */
async function recusa(promessa: Promise<unknown>): Promise<{ field: string; code: string }[]> {
  const erro = await promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
  assert.ok(erro instanceof AppError, 'REPROVA: a duvida invalida foi aceita, ou falhou sem ser recusa.');
  assert.equal(erro.problemType, 'validation-failed');
  assert.equal(erro.status, 400);
  return (erro.errors ?? []).map((e) => ({ field: e.field, code: e.code }));
}

void describe('a regua da duvida de ajuda e o CARACTERE, e nao a unidade UTF-16', () => {
  void it('a premissa: o emoji e um caractere e duas unidades', () => {
    assert.equal(EMOJI.length, 2);
    assert.equal([...EMOJI].length, 1);
  });

  void it('o controle: a duvida boa e gravada APARADA, com o autor e o instante', async () => {
    const { servico, gravadas } = bancada();

    await servico.registrar(CHAMADOR, `  ${ASSUNTO_BOM} `, `\n${TEXTO_BOM}\n`);

    assert.deepEqual(gravadas, [
      { duvida: { autor: AUTOR, assunto: ASSUNTO_BOM, texto: TEXTO_BOM }, agora: INSTANTE_FIXO },
    ]);
  });

  void it('PISO: um emoji entre espacos reprova em `subject` e em `body`, sem gravar', async () => {
    const { servico, gravadas } = bancada();

    assert.deepEqual(
      await recusa(servico.registrar(CHAMADOR, ` ${EMOJI} `, TEXTO_BOM)),
      [{ field: 'subject', code: 'too_short' }],
      'REPROVA: um assunto de UM caractere passou pelo piso de 2. O `CHECK ' +
        'help_requests_assunto_tamanho` conta caracteres e recusa a linha, e o tutor ' +
        'recebe 500 no lugar de um erro que ele consegue consertar.',
    );
    assert.deepEqual(await recusa(servico.registrar(CHAMADOR, ASSUNTO_BOM, ` ${EMOJI} `)), [
      { field: 'body', code: 'too_short' },
    ]);
    assert.deepEqual(
      await recusa(servico.registrar(CHAMADOR, ` ${EMOJI} `, ` ${EMOJI} `)),
      [
        { field: 'subject', code: 'too_short' },
        { field: 'body', code: 'too_short' },
      ],
      'REPROVA: os dois campos curtos nao vieram juntos, na ordem do corpo.',
    );
    assert.deepEqual(gravadas, [], 'REPROVA: a duvida recusada chegou a gravacao.');
  });

  void it('CONTRAPESO do piso: dois emojis sao dois caracteres, e passam', async () => {
    const { servico, gravadas } = bancada();

    await servico.registrar(CHAMADOR, ` ${EMOJI}${EMOJI} `, `${EMOJI}${EMOJI}`);

    assert.equal(gravadas[0]?.duvida.assunto, `${EMOJI}${EMOJI}`);
    assert.equal(gravadas[0]?.duvida.texto, `${EMOJI}${EMOJI}`);
  });

  void it('TETO: 120 emojis no assunto e 4000 no texto passam, e chegam inteiros', async () => {
    const { servico, gravadas } = bancada();
    const assunto = EMOJI.repeat(TETO_DO_ASSUNTO);
    const texto = EMOJI.repeat(TETO_DO_TEXTO);

    await servico.registrar(CHAMADOR, assunto, texto).catch((e: unknown) => {
      assert.fail(
        'REPROVA: 120 caracteres de assunto ou 4000 de texto foram recusados. O ' +
          'contrato e o banco aceitam; contar unidades UTF-16 dobra o emoji. ' +
          `Recusa: ${JSON.stringify((e as AppError).errors)}`,
      );
    });

    assert.equal(gravadas.length, 1);
    assert.equal(gravadas[0]?.duvida.assunto, assunto);
    assert.equal(gravadas[0]?.duvida.texto, texto);
  });

  void it('TETO, do outro lado: 121 emojis no assunto e 4001 no texto reprovam', async () => {
    const { servico, gravadas } = bancada();

    assert.deepEqual(
      await recusa(
        servico.registrar(CHAMADOR, EMOJI.repeat(TETO_DO_ASSUNTO + 1), EMOJI.repeat(TETO_DO_TEXTO + 1)),
      ),
      [
        { field: 'subject', code: 'too_long' },
        { field: 'body', code: 'too_long' },
      ],
    );
    assert.deepEqual(gravadas, []);
  });

  void it('o teto do plano basico nao mudou: 120 e 4000 letras passam, 121 e 4001 reprovam', async () => {
    const noTeto = bancada();
    await noTeto.servico.registrar(CHAMADOR, 'a'.repeat(TETO_DO_ASSUNTO), 'b'.repeat(TETO_DO_TEXTO));
    assert.equal(noTeto.gravadas.length, 1);

    const acima = bancada();
    assert.deepEqual(
      await recusa(acima.servico.registrar(CHAMADOR, 'a'.repeat(TETO_DO_ASSUNTO + 1), TEXTO_BOM)),
      [{ field: 'subject', code: 'too_long' }],
    );
    assert.deepEqual(
      await recusa(acima.servico.registrar(CHAMADOR, ASSUNTO_BOM, 'b'.repeat(TETO_DO_TEXTO + 1))),
      [{ field: 'body', code: 'too_long' }],
    );
    assert.deepEqual(acima.gravadas, []);
  });
});
