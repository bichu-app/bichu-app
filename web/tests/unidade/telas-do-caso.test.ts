// A decisao de tela de `/p/{shareToken}`, a pagina publica do caso de pet
// perdido, sem navegador (src/dominio), e o endereco unico das lojas.
//
// O que a pagina nao pode fazer: dizer "ja foi encontrado" de um caso que nao
// voltou (o 410 fundido continua fundido), distinguir token curto de token
// desconhecido, e mostrar caso que nao veio aberto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resultadoDeProblema, type Resultado } from '../../src/dominio/resultado.ts';
import { telaDoCaso, type CasoPublico } from '../../src/dominio/telas-do-caso.ts';
import { descricaoDoPet } from '../../src/dominio/texto-do-pet.ts';
import { ABERTURA_DA_LOJA, LOJAS } from '../../src/conteudo/comum.ts';
import { tipoDeProblema as tipo, url } from './hosts.ts';

const problema = (status: number, slug: string, retry: string | null = null) =>
  resultadoDeProblema(status, { type: tipo(slug), title: 'qualquer texto', status }, retry);

const CASO: CasoPublico = {
  share_token: 'caso-aberto-do-thor-00000000',
  pet_display_name: 'Thor',
  species: 'dog',
  breed_label: 'SRD',
  size: 'M',
  primary_color: 'caramelo',
  lost_since: '2026-12-16T18:00:00Z',
  area_label: 'Pinheiros, São Paulo',
  photo_url: null,
  description: null,
  care_notes: null,
};

test('caso aberto: a tela do caso, 200, com o corpo que a API deu', () => {
  const r: Resultado<CasoPublico> = { tipo: 'ok', status: 200, dados: CASO };
  assert.deepEqual(telaDoCaso(r), { tela: 'caso', http: 200, caso: CASO });
});

test('410 lost-case-reunited: a tela de agradecimento, e so ele', () => {
  assert.deepEqual(telaDoCaso(problema(410, 'lost-case-reunited')), { tela: 'reencontrado', http: 410 });
});

test('410 lost-case-closed e 410 de type desconhecido: a tela do encerrado, nunca a do reencontrado', () => {
  assert.deepEqual(telaDoCaso(problema(410, 'lost-case-closed')), { tela: 'encerrado', http: 410 });
  assert.deepEqual(telaDoCaso(problema(410, 'tipo-que-nao-existe')), { tela: 'encerrado', http: 410 });
});

test('400 do token fora da faixa: a MESMA tela e o MESMO status do encerrado', () => {
  assert.deepEqual(telaDoCaso(problema(400, 'validation-failed')), telaDoCaso(problema(410, 'lost-case-closed')));
});

test('429, 500 e falha de rede: espere, fora do ar e nao abriu', () => {
  assert.deepEqual(telaDoCaso(problema(429, 'rate-limited', '600')), { tela: 'espere', http: 429, esperaSegundos: 600 });
  assert.deepEqual(telaDoCaso(problema(500, 'internal')), { tela: 'fora-do-ar', http: 503 });
  assert.deepEqual(telaDoCaso({ tipo: 'falha', motivo: 'tempo' }), { tela: 'nao-abriu', http: 503 });
  assert.deepEqual(telaDoCaso(resultadoDeProblema(502, null, null)), { tela: 'nao-abriu', http: 503 });
});

test('type fora da operacao: a tela de erro, com o status e o codigo de correlacao', () => {
  const r = resultadoDeProblema(403, { type: tipo('forbidden'), title: 'x', status: 403, correlation_id: 'abc' }, null);
  assert.deepEqual(telaDoCaso(r), { tela: 'erro', http: 403, correlationId: 'abc' });
});

test('a frase dos sinais serve ao caso publico como serve a plaquinha', () => {
  assert.equal(descricaoDoPet(CASO), 'Cão, SRD, porte médio, caramelo.');
});

// 23/12/2026: o app saiu na App Store, e o selo dela deixou de ser figura (ate
// 22/12 este caso cobrava `url: null`). Agora os dois selos levam a pagina do
// app publicado, e o clique abre em nova aba (pedido do cliente, 23/12/2026).
test('lojas: o Google Play e a App Store levam cada um a pagina do app publicado', () => {
  const porChave = Object.fromEntries(LOJAS.itens.map((l) => [l.chave, l.url]));
  assert.deepEqual(Object.keys(porChave).sort(), ['app-store', 'google-play']);
  assert.equal(porChave['google-play'], url('play.google.com', '/store/apps/details?id=app.bichu'));
  assert.equal(porChave['app-store'], url('apps.apple.com', '/br/app/bichu-app/id6849285782'));
});

test('lojas: o clique no selo abre a loja em nova aba, sem dar a loja acesso a pagina de origem', () => {
  assert.deepEqual(ABERTURA_DA_LOJA, { target: '_blank', rel: 'noopener noreferrer' });
});
