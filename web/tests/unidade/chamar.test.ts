// O tempo limite das chamadas do site a API, sem navegador: um servidor local
// que demora, e o cliente de `src/api/chamar.ts` apontado para ele.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { TEMPO_LIMITE_AO_SALVAR_SENHA_MS, TEMPO_LIMITE_MS, clienteDaApi, executar } from '../../src/api/chamar.ts';

const ATRASO_MS = 400;
let servidor: Server;
let recebidos = 0;

before(async () => {
  servidor = createServer((req, res) => {
    recebidos += 1;
    req.resume();
    if (req.url?.endsWith('/derrubar')) return void req.socket.destroy();
    setTimeout(() => {
      res.statusCode = 204;
      res.end();
    }, ATRASO_MS);
  });
  await new Promise<void>((pronto) => servidor.listen(0, '127.0.0.1', pronto));
  const endereco = servidor.address();
  if (endereco === null || typeof endereco === 'string') throw new Error('sem porta');
  process.env.API_INTERNAL_URL = `http://127.0.0.1:${endereco.port}`;
});
after(() => {
  servidor.closeAllConnections();
  servidor.close();
});

const salvar = (limiteMs?: number) => {
  const api = clienteDaApi(new Request('http://site.test/redefinir-senha'), undefined, limiteMs);
  return executar(() => api.POST('/auth/password-reset/confirm', { body: { token: 't'.repeat(29), new_password: 'uma frase que so eu sei' } }));
};

test('o limite e por cliente: a mesma resposta lenta estoura num e chega no outro', async () => {
  recebidos = 0;
  assert.deepEqual(await salvar(ATRASO_MS / 4), { tipo: 'falha', motivo: 'tempo' });
  // O pedido chegou a API mesmo com o site desistindo de esperar: e por isso
  // que estourar o tempo ao SALVAR nao permite dizer que nada mudou.
  assert.equal(recebidos, 1);
  const r = await salvar(ATRASO_MS * 10);
  assert.equal(r.tipo, 'ok');
});

test('conexao que cai depois do pedido e falha de rede, nao de tempo', async () => {
  const api = clienteDaApi(new Request('http://site.test/'), undefined, 5000);
  const r = await executar(() => api.GET('/public/password-reset/{token}', { params: { path: { token: 'derrubar' } } }));
  assert.deepEqual(r, { tipo: 'falha', motivo: 'rede' });
});

test('salvar a senha tem limite proprio, maior que o das leituras e menor que o corte da borda', () => {
  // ADR-0028, item 3: 2 s em cada chamada da renderizacao. Continua valendo
  // para toda leitura; quem nao passa limite recebe este.
  assert.equal(TEMPO_LIMITE_MS, 2000);
  assert.ok(TEMPO_LIMITE_AO_SALVAR_SENHA_MS > TEMPO_LIMITE_MS);
  // A borda corta a resposta em `write_timeout_seconds` (o Caddyfile espelha
  // este numero, e a esteira confere os dois). Se o limite do site encostar
  // nele, quem responde ao navegador e a borda, com conexao cortada, e nao a
  // pagina que explica o que fazer. Folga minima de 5 s para renderizar.
  const contrato = parse(readFileSync(new URL('../../../api/openapi.yaml', import.meta.url), 'utf8')) as { 'x-edge-limits': { write_timeout_seconds: number } };
  const corteDaBordaMs = contrato['x-edge-limits'].write_timeout_seconds * 1000;
  assert.ok(Number.isFinite(corteDaBordaMs) && corteDaBordaMs > 0, 'x-edge-limits.write_timeout_seconds sumiu do contrato');
  assert.ok(TEMPO_LIMITE_AO_SALVAR_SENHA_MS <= corteDaBordaMs - 5000, `limite ${TEMPO_LIMITE_AO_SALVAR_SENHA_MS} ms contra corte da borda de ${corteDaBordaMs} ms`);
});
