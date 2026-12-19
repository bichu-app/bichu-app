import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  temContatoOuPagamento,
  temContatoOuPagamentoSemEndereco,
} from '../../modules/network/domain/escrita-do-encontro.js';
import { redigirCanalMediado } from '../redaction/redigir.js';
import { temPalavraRecusada } from './moderacao.js';
import { LETRAS_DO_SUFIXO_DE_TESTE, sufixoDeTeste } from './sufixo-de-teste.js';

/** Os textos dos testes que reprovaram na esteira, com o sufixo no lugar dele. */
const MOLDES: readonly ((s: string) => string)[] = [
  (s) => s,
  (s) => `Isca do app no painel ${s}`,
  (s) => `Isca ${s} Banho e Tosa`,
  (s) => `Isca cidade sem acento ${s}`,
  (s) => `Caminhada ${s}`,
];

function recusado(texto: string): string | null {
  if (temContatoOuPagamento(texto)) return 'temContatoOuPagamento';
  if (temContatoOuPagamentoSemEndereco(texto)) return 'temContatoOuPagamentoSemEndereco';
  if (redigirCanalMediado(texto).retirados.length > 0) return 'redigirCanalMediado';
  if (temPalavraRecusada(texto)) return 'temPalavraRecusada';
  return null;
}

void describe('o sufixo aleatorio dos textos de teste', () => {
  void it('ISCA: o sufixo hex antigo, quando sai todo em digito, e recusado pelo detector real', () => {
    // Sem esta metade, o caso abaixo passaria tambem com um detector desligado.
    assert.equal(recusado('Isca do app no painel 58864641'), 'temContatoOuPagamento');
    assert.equal(recusado('Caminhada 58864641'), 'temContatoOuPagamento');
  });

  void it('tem a forma prometida: oito letras do alfabeto sem digito, sem vogal, sem p e sem v', () => {
    assert.equal(LETRAS_DO_SUFIXO_DE_TESTE, 'bcdfghjklmnqrstwxz');
    assert.match(sufixoDeTeste(), /^[bcdfghjklmnqrstwxz]{8}$/);
    assert.match(sufixoDeTeste(12), /^[bcdfghjklmnqrstwxz]{12}$/);
  });

  void it('cada letra do alfabeto, sozinha e repetida, passa pelos quatro detectores', () => {
    for (const letra of LETRAS_DO_SUFIXO_DE_TESTE) {
      for (const molde of MOLDES) {
        for (const s of [letra, letra.repeat(8)]) {
          const texto = molde(s);
          assert.equal(recusado(texto), null, `recusado: "${texto}"`);
        }
      }
    }
  });

  void it('20000 sorteios, cada um nos cinco moldes, passam pelos quatro detectores reais', () => {
    for (let i = 0; i < 20_000; i += 1) {
      const s = sufixoDeTeste();
      for (const molde of MOLDES) {
        const texto = molde(s);
        assert.equal(recusado(texto), null, `recusado: "${texto}"`);
      }
    }
  });
});
