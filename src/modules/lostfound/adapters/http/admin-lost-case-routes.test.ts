/**
 * As rotas do caso de pet perdido no painel: papel, trilha, nenhum DELETE, e a
 * projecao campo a campo contra `AdminLostCase` do contrato.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { parse as parseYaml } from 'yaml';

import { ACOES_ADMINISTRATIVAS } from '../../../audit/ports/audit-log.js';
import type { CasoNoPainel } from '../../ports/casos-no-painel.js';
import {
  comoAdminLostCase,
  rotaDeEncerrarCasoNoPainel,
  rotaDeLerCasoNoPainel,
  rotaDeListarCasosNoPainel,
} from './admin-lost-case-routes.js';

const TODAS = [rotaDeListarCasosNoPainel, rotaDeLerCasoNoPainel, rotaDeEncerrarCasoNoPainel];

function propriedadesDe(schema: string): string[] {
  const spec = parseYaml(readFileSync(resolve(process.cwd(), 'api/openapi.yaml'), 'utf8')) as {
    components: { schemas: Record<string, { properties: Record<string, unknown> }> };
  };
  return Object.keys(spec.components.schemas[schema]?.properties ?? {}).sort();
}

const CASO: CasoNoPainel = {
  id: '018f3a2b-0000-7000-8000-0000000000c1',
  status: 'closed_false_alarm',
  petNome: 'Bidu',
  petEspecie: 'dog',
  apelidoDoTutor: null,
  rotuloDaArea: null,
  temPonto: true,
  descricao: null,
  naListaPublica: false,
  vistoEm: new Date('2026-12-18T10:00:00.000Z'),
  abertoEm: new Date('2026-12-18T11:00:00.000Z'),
  encerradoEm: new Date('2026-12-19T11:00:00.000Z'),
  prazoDeReabertura: new Date('2026-12-26T11:00:00.000Z'),
  desfecho: 'false_alarm',
  canal: null,
  nota: 'Encerrado pela equipe do bichu.',
};

void describe('as rotas do caso de pet perdido no painel', () => {
  void it('as tres moram sob /admin e exigem papel de administrador', () => {
    for (const rota of TODAS) {
      assert.ok(rota.path.startsWith('/admin/'), rota.operationId);
      assert.deepEqual(rota.adminRoles, ['admin'], rota.operationId);
      assert.notEqual(rota.method, 'delete', `${rota.operationId}: encerrar nao e apagar`);
    }
  });

  void it('o encerramento deixa trilha com acao que existe na lista', () => {
    assert.deepEqual(rotaDeEncerrarCasoNoPainel.audit, {
      action: 'admin.lost_case.closed',
      resourceKind: 'lost_case',
    });
    assert.ok(
      (ACOES_ADMINISTRATIVAS as readonly string[]).includes(rotaDeEncerrarCasoNoPainel.audit.action),
    );
    for (const leitura of [rotaDeListarCasosNoPainel, rotaDeLerCasoNoPainel]) {
      assert.equal('audit' in leitura, false, `${leitura.operationId}: leitura sem trilha`);
    }
  });

  void it('a projecao tem os campos de AdminLostCase, e so eles', () => {
    const projetado = comoAdminLostCase(CASO);
    assert.deepEqual(Object.keys(projetado).sort(), propriedadesDe('AdminLostCase'));
    assert.deepEqual(projetado['pet'], { name: 'Bidu', species: 'dog' });
    assert.deepEqual(projetado['resolution'], {
      outcome: 'false_alarm',
      reunion_channel: null,
      note: 'Encerrado pela equipe do bichu.',
    });
    const texto = JSON.stringify(projetado);
    for (const proibido of ['lat', 'lon', 'email', 'phone', 'owner_user_id', 'pet_id']) {
      assert.ok(!texto.includes(`"${proibido}"`), `REPROVA: ${proibido} saiu na resposta do painel`);
    }
  });
});
