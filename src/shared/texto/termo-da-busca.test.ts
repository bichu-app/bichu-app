import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { termoDaBusca } from './termo-da-busca.js';

void describe('termoDaBusca', () => {
  void it('tira o @ do apelido e os espacos das pontas', () => {
    assert.equal(termoDaBusca('  @marina-rocha '), 'marina-rocha');
    assert.equal(termoDaBusca('Belo Horizonte'), 'Belo Horizonte');
  });

  void it('ausente, so o @ ou um simbolo so e o mesmo que nao buscar', () => {
    assert.equal(termoDaBusca(undefined), undefined);
    assert.equal(termoDaBusca('@'), undefined);
    assert.equal(termoDaBusca(' @a '), undefined);
  });
});
