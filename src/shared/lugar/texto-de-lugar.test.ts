import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { textoDeLugar, textoDeLugarOpcional } from './texto-de-lugar.js';

/** "São Paulo" com o til COMBINANTE: "a" (U+0061) seguido de U+0303. */
const SAO_PAULO_NFD = 'Sa\u0303o Paulo';
/** "São Paulo" com o "ã" COMPOSTO (U+00E3). */
const SAO_PAULO_NFC = 'S\u00e3o Paulo';

void describe('textoDeLugar: a cidade entra no banco numa forma Unicode só', () => {
  void it('as duas grafias de "São Paulo" são diferentes antes, e iguais depois', () => {
    assert.notEqual(SAO_PAULO_NFD, SAO_PAULO_NFC, 'a isca precisa ser NFD de verdade');
    assert.equal(SAO_PAULO_NFD.length, SAO_PAULO_NFC.length + 1);
    assert.equal(textoDeLugar(SAO_PAULO_NFD), SAO_PAULO_NFC);
    assert.equal(textoDeLugar(SAO_PAULO_NFC), SAO_PAULO_NFC);
  });

  void it('tira o espaço das pontas, como o `trim()` que ele substitui', () => {
    assert.equal(textoDeLugar(`  ${SAO_PAULO_NFD}\t`), SAO_PAULO_NFC);
  });

  void it('não mexe em caixa nem em acento: a comparação sem acento é do banco', () => {
    assert.equal(textoDeLugar('SÃO PAULO'), 'SÃO PAULO');
    assert.equal(textoDeLugar('Lins'), 'Lins');
  });

  void it('a forma opcional deixa ausente e nulo como vieram', () => {
    assert.equal(textoDeLugarOpcional(undefined), undefined);
    assert.equal(textoDeLugarOpcional(null), null);
    assert.equal(textoDeLugarOpcional(` ${SAO_PAULO_NFD} `), SAO_PAULO_NFC);
  });
});
