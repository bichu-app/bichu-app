// O redutor dos formulários públicos do site (Contato, cadastro de
// Estabelecimento): de `Resultado` da API para o estado que a página SSR
// renderiza. O que cada caso impede:
//
//   1. 202 virar erro: a página precisa mostrar "enviado" quando o recado foi
//      enfileirado, e trazer o `reference` do recibo;
//   2. 400 sem campo: um erro de validação sem `errors[]` tem que virar um
//      aviso geral, nunca um formulário "válido" sem explicação;
//   3. 400 com campo: cada `errors[].field` tem que chegar ao campo certo;
//   4. 429 e 5xx/rede não se confundirem: o teto por IP é "tente mais tarde";
//      a API fora do ar é "não conseguimos enviar agora".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Resultado } from '../../src/dominio/resultado.ts';
import { reduzirEnvio, type Recibo } from '../../src/dominio/envio-do-formulario.ts';

test('202 vira enviado com a referência do recibo', () => {
  const r: Resultado<Recibo> = { tipo: 'ok', status: 202, dados: { reference: 'abc123', created_at: '2026-12-06T12:00:00Z' } };
  const e = reduzirEnvio(r);
  assert.equal(e.estado, 'enviado');
  assert.equal(e.estado === 'enviado' && e.referencia, 'abc123');
});

test('400 com errors[] vira invalido com um mapa campo -> mensagem', () => {
  const r: Resultado<Recibo> = {
    tipo: 'problema',
    status: 400,
    slug: null,
    problema: { type: 'x', title: 'Validation', status: 400, errors: [{ field: 'email', code: 'invalid_format', message: 'E-mail inválido' }, { field: 'message', code: 'required' }] },
    esperaSegundos: null,
  };
  const e = reduzirEnvio(r);
  assert.equal(e.estado, 'invalido');
  if (e.estado !== 'invalido') return;
  assert.equal(e.erros.get('email'), 'E-mail inválido');
  assert.equal(e.erros.get('message'), 'Preencha este campo.');
  assert.equal(e.mensagemGeral, null);
});

test('400 sem errors[] vira invalido com aviso geral do detail', () => {
  const r: Resultado<Recibo> = {
    tipo: 'problema',
    status: 400,
    slug: null,
    problema: { type: 'x', title: 'Validation', status: 400, detail: 'Corpo inválido.' },
    esperaSegundos: null,
  };
  const e = reduzirEnvio(r);
  assert.equal(e.estado, 'invalido');
  assert.equal(e.estado === 'invalido' && e.erros.size, 0);
  assert.equal(e.estado === 'invalido' && e.mensagemGeral, 'Corpo inválido.');
});

test('429 vira muitas-tentativas com os segundos do Retry-After', () => {
  const r: Resultado<Recibo> = { tipo: 'problema', status: 429, slug: 'rate-limited', problema: null, esperaSegundos: 600 };
  const e = reduzirEnvio(r);
  assert.equal(e.estado, 'muitas-tentativas');
  assert.equal(e.estado === 'muitas-tentativas' && e.esperaSegundos, 600);
});

test('falha de rede vira fora-do-ar', () => {
  const e = reduzirEnvio({ tipo: 'falha', motivo: 'rede' });
  assert.equal(e.estado, 'fora-do-ar');
});

test('5xx vira fora-do-ar', () => {
  const r: Resultado<Recibo> = { tipo: 'problema', status: 503, slug: null, problema: null, esperaSegundos: null };
  const e = reduzirEnvio(r);
  assert.equal(e.estado, 'fora-do-ar');
});

test('403 captcha-rejected vira nao-confirmado; outro 403 continua fora-do-ar', () => {
  const recusado: Resultado<Recibo> = {
    tipo: 'problema',
    status: 403,
    slug: 'captcha-rejected',
    problema: { type: 'https://x/problems/captcha-rejected', title: 'Não conseguimos confirmar este envio', status: 403 },
    esperaSegundos: null,
  };
  assert.equal(reduzirEnvio(recusado).estado, 'nao-confirmado');
  const outro: Resultado<Recibo> = { ...recusado, slug: 'forbidden', problema: null };
  assert.equal(reduzirEnvio(outro).estado, 'fora-do-ar');
});
