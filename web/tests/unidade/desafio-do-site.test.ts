// O desafio anti-robo dos formularios publicos (ADR-0034 emenda 1), no
// servidor do site. O que cada caso impede:
//
//   1. o site mandar o token de desenvolvimento num destino que TEM chave (a
//      pessoa sem JavaScript passaria a depender do modo local da API);
//   2. o site carregar o Google quando nao ha chave, ou quando a API local so
//      aceita o token de desenvolvimento;
//   3. o token que veio do formulario se perder no caminho para a API;
//   4. a acao de um formulario valer no outro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACAO_DO_CONTATO,
  ACAO_DO_INTERESSE,
  TOKEN_DE_DESENVOLVIMENTO,
  atributosDoDesafio,
  chaveDoSite,
  tokenParaAApi,
} from '../../src/dominio/desafio-do-site.ts';

const CHAVE = 'chave-de-site-de-teste';

test('a chave sai do ambiente; vazia ou so espaco e ausencia', () => {
  assert.equal(chaveDoSite({ CAPTCHA_SITE_KEY: CHAVE }), CHAVE);
  assert.equal(chaveDoSite({ CAPTCHA_SITE_KEY: `  ${CHAVE}\n` }), CHAVE);
  assert.equal(chaveDoSite({ CAPTCHA_SITE_KEY: '' }), undefined);
  assert.equal(chaveDoSite({ CAPTCHA_SITE_KEY: '   ' }), undefined);
  assert.equal(chaveDoSite({}), undefined);
});

test('com o desafio de desenvolvimento ligado, a chave e ignorada; outro valor nao liga', () => {
  assert.equal(
    chaveDoSite({ CAPTCHA_SITE_KEY: CHAVE, CAPTCHA_DESENVOLVIMENTO_LOCAL: 'aprovar-token-de-desenvolvimento' }),
    undefined,
  );
  assert.equal(chaveDoSite({ CAPTCHA_SITE_KEY: CHAVE, CAPTCHA_DESENVOLVIMENTO_LOCAL: 'sim' }), CHAVE);
  assert.equal(chaveDoSite({ CAPTCHA_SITE_KEY: CHAVE, CAPTCHA_DESENVOLVIMENTO_LOCAL: '' }), CHAVE);
});

test('o token do formulario vai a API como veio', () => {
  assert.equal(tokenParaAApi('token-do-google', CHAVE), 'token-do-google');
  assert.equal(tokenParaAApi('  token-do-google  ', undefined), 'token-do-google');
});

test('sem token, COM chave: vazio, e a API recusa; nunca o token de desenvolvimento', () => {
  assert.equal(tokenParaAApi('', CHAVE), '');
  assert.equal(tokenParaAApi('   ', CHAVE), '');
});

test('sem token e SEM chave: o token de desenvolvimento', () => {
  assert.equal(tokenParaAApi('', undefined), TOKEN_DE_DESENVOLVIMENTO);
});

test('token acima do teto do contrato nao e token', () => {
  assert.equal(tokenParaAApi('x'.repeat(4096), CHAVE), 'x'.repeat(4096));
  assert.equal(tokenParaAApi('x'.repeat(4097), CHAVE), '');
});

test('os atributos do formulario: nenhum sem chave; com chave, a acao de CADA formulario', () => {
  assert.deepEqual(atributosDoDesafio(undefined, ACAO_DO_CONTATO, 'falhou'), {});
  const contato = atributosDoDesafio(CHAVE, ACAO_DO_CONTATO, 'falhou');
  assert.equal(contato['data-desafio-chave'], CHAVE);
  assert.equal(contato['data-desafio-acao'], 'site_contact');
  assert.equal(contato['data-desafio-falha'], 'falhou');
  assert.equal(contato['data-desafio-script'], 'https://www.google.com/recaptcha/enterprise.js');
  assert.equal(atributosDoDesafio(CHAVE, ACAO_DO_INTERESSE, 'x')['data-desafio-acao'], 'site_establishment_interest');
});
