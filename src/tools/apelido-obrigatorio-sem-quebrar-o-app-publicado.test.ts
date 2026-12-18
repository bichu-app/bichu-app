import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parse as parseYaml } from 'yaml';

/**
 * **O APELIDO OBRIGATORIO MORA NO APP, E O CONTRATO CONTINUA ACEITANDO O 1.0.0**
 * (cliente, 18/12/2026: "segue com a opcao a"; ADR-0035, adendo).
 *
 * A decisao tem duas metades, e este arquivo trava a do servidor:
 *
 * 1. `registerUser` NAO exige `handle`. O app 1.0.0 publicado cria conta sem a
 *    chave, e `required` seria quebra para quem ainda nao atualizou. Quem
 *    exige e a tela de cadastro do app novo, e a conta que nascer sem apelido
 *    e levada a escolher um ao abrir o app.
 * 2. A escolha grava por `updateMe`, que ja aceita `handle` com a MESMA faixa
 *    de `Handle`. Nenhuma operacao nova foi criada para isso.
 *
 * Quando o 1.0.0 sair de circulacao, exigir no cadastro e o caminho nomeado
 * (`required` com dispensa datada em `.github/quality-gates.yml`), e este
 * arquivo e o que precisa mudar junto: ele reprova de proposito.
 */
interface Esquema {
  readonly required?: readonly string[];
  readonly properties?: Record<string, { readonly $ref?: string }>;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly pattern?: string;
}

const spec = parseYaml(readFileSync('api/openapi.yaml', 'utf8')) as {
  components: { schemas: Record<string, Esquema> };
};
const esquemas = spec.components.schemas;

void describe('apelido obrigatorio sem quebrar o app publicado', () => {
  void it('o cadastro ACEITA a chave, e nao a exige: o app 1.0.0 continua criando conta', () => {
    const cadastro = esquemas['RegisterRequest'];
    assert.ok(cadastro !== undefined);
    assert.equal(cadastro.properties?.['handle']?.$ref, '#/components/schemas/Handle');
    assert.ok(
      !(cadastro.required ?? []).includes('handle'),
      '`handle` entrou em `required` de `registerUser`. O app 1.0.0 publicado cria conta sem ' +
        'a chave e passaria a receber 400: exigir no servidor so quando ele sair de circulacao, ' +
        'pelo caminho nomeado (dispensa datada), e com este arquivo atualizado junto.',
    );
  });

  void it('a escolha do apelido grava pela operacao que ja existia, com a mesma faixa', () => {
    const atualizacao = esquemas['MeUpdate'];
    assert.equal(atualizacao?.properties?.['handle']?.$ref, '#/components/schemas/Handle');
    const apelido = esquemas['Handle'];
    assert.equal(apelido?.minLength, 5);
    assert.equal(apelido?.maxLength, 20);
    assert.equal(apelido?.pattern, '^[a-z0-9][a-z0-9-]{3,18}[a-z0-9]$');
  });
});
