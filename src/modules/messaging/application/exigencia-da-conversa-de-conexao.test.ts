import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { comoData } from '../../../shared/time/clock.js';
import type { Instant } from '../../../shared/types/brands.js';
import { recusaDaConversaDeConexao } from './exigencia-da-conversa-de-conexao.js';

const AGORA = 1_790_000_000_000 as Instant;
const SEM_NADA = { emailVerifiedAt: null, phoneVerifiedAt: null };
const SO_EMAIL = { emailVerifiedAt: comoData(AGORA), phoneVerifiedAt: null };
const SO_TELEFONE = { emailVerifiedAt: null, phoneVerifiedAt: comoData(AGORA) };

void describe('a exigência de canal morde SÓ na conversa de conexão', () => {
  void it('conversa do ACHADO: livre, mesmo sem canal nenhum (cliente, 02/11/2026)', () => {
    assert.equal(recusaDaConversaDeConexao('found_report', SEM_NADA, AGORA), null);
  });

  void it('conversa de CONEXÃO sem canal: recusa com o motivo da matriz', () => {
    assert.equal(
      recusaDaConversaDeConexao('connection', SEM_NADA, AGORA),
      'canal_de_contato_nao_verificado',
    );
  });

  void it('conversa de CONEXÃO com e-mail OU telefone: liberada (a régua do ADR-0010)', () => {
    assert.equal(recusaDaConversaDeConexao('connection', SO_EMAIL, AGORA), null);
    assert.equal(recusaDaConversaDeConexao('connection', SO_TELEFONE, AGORA), null);
  });
});
