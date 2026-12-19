/**
 * As rotas do aviso de achado no painel: papel, trilha, nenhum DELETE, e a
 * projecao campo a campo contra `AdminFoundReport`, sem nada do achador.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { parse as parseYaml } from 'yaml';

import { ACOES_ADMINISTRATIVAS } from '../../../audit/ports/audit-log.js';
import type { AchadoNoPainel } from '../../ports/achados-no-painel.js';
import {
  comoAdminFoundReport,
  rotaDeEncerrarAchadoNoPainel,
  rotaDeLerAchadoNoPainel,
  rotaDeListarAchadosNoPainel,
} from './admin-found-report-routes.js';

const TODAS = [rotaDeListarAchadosNoPainel, rotaDeLerAchadoNoPainel, rotaDeEncerrarAchadoNoPainel];

function propriedadesDe(schema: string): string[] {
  const spec = parseYaml(readFileSync(resolve(process.cwd(), 'api/openapi.yaml'), 'utf8')) as {
    components: { schemas: Record<string, { properties: Record<string, unknown> }> };
  };
  return Object.keys(spec.components.schemas[schema]?.properties ?? {}).sort();
}

const ACHADO: AchadoNoPainel = {
  id: '018f3a2b-0000-7000-8000-0000000000f1',
  origem: 'stray_report',
  status: 'open',
  pet: null,
  especie: 'cat',
  porte: 'P',
  rotuloDaArea: 'Centro, Curitiba',
  temPonto: true,
  temFoto: true,
  apelidoDoRelator: 'joana-achou',
  apelidoDoTutor: null,
  achadoEm: new Date('2026-12-18T10:00:00.000Z'),
  criadoEm: new Date('2026-12-18T11:00:00.000Z'),
};

void describe('as rotas do aviso de achado no painel', () => {
  void it('as tres moram sob /admin e exigem papel de administrador', () => {
    for (const rota of TODAS) {
      assert.ok(rota.path.startsWith('/admin/'), rota.operationId);
      assert.deepEqual(rota.adminRoles, ['admin'], rota.operationId);
      assert.notEqual(rota.method, 'delete', `${rota.operationId}: encerrar nao e apagar`);
    }
  });

  void it('o encerramento deixa trilha com acao que existe na lista', () => {
    assert.deepEqual(rotaDeEncerrarAchadoNoPainel.audit, {
      action: 'admin.found_report.closed',
      resourceKind: 'found_report',
    });
    assert.ok(
      (ACOES_ADMINISTRATIVAS as readonly string[]).includes(rotaDeEncerrarAchadoNoPainel.audit.action),
    );
  });

  void it('a projecao tem os campos de AdminFoundReport, e nada do achador', () => {
    const projetado = comoAdminFoundReport(ACHADO);
    assert.deepEqual(Object.keys(projetado).sort(), propriedadesDe('AdminFoundReport'));
    const texto = JSON.stringify(projetado);
    for (const proibido of ['notes', 'finder_email', 'finder_display_name', 'photo_url', 'lat', 'lon']) {
      assert.ok(!texto.includes(`"${proibido}"`), `REPROVA: ${proibido} saiu na resposta do painel`);
    }
  });
});
