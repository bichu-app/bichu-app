import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';

import { hashDeToken } from '../../../../shared/crypto/digest.js';
import { carregarContrato } from '../../../../shared/http/contract.js';
import { problemas } from '../../../../shared/http/errors.js';
import { escoparRotas, type RegistradorDeRotas } from '../../../../shared/http/registrar-rota.js';
import { criarServidor } from '../../../../shared/http/server.js';
import {
  escoparRotasAdministrativas,
  type PortaDaSessaoAdministrativa,
  type SessaoAdministrativaConferida,
} from '../../../../shared/http/superficie-administrativa.js';
import { tetoDeTeste } from '../../../../shared/http/teto-de-teste.js';
import { comoData } from '../../../../shared/time/clock.js';
import type { AbsoluteUrl, AdminAccountId, Instant } from '../../../../shared/types/brands.js';
import { RedeAdministrativa } from '../../application/rede-administrativa.js';
import { repositorioDaRedeEmMemoria, type EstadoDaRede } from '../persistence/rede-em-memoria-de-teste.js';
import * as rotas from './admin-network-routes.js';

const ORIGEM = 'https://admin.bichu.test';
const BASE = 'https://api.bichu.test/problems' as AbsoluteUrl;
const AGORA = Date.UTC(2026, 8, 28, 15, 0, 0) as Instant;
const CSRF_ADMIN = 'csrf-admin-0123456789abcdef0123456789';
const CSRF_TUTOR = 'csrf-tutor-0123456789abcdef0123456789';
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const ADMIN_ID = '0192a3b4-0000-7000-8000-0000000000a1' as AdminAccountId;
const ESCOPOS = new Set([
  'network_event_relocation',
  'network_event_cancellation',
  'network_event_removal',
  'network_event_access_change',
]);

function sessao(id: 'admin' | 'tutor', csrf: string, papeis: readonly string[]): SessaoAdministrativaConferida {
  return {
    sessionId: `sessao-${id}`,
    adminAccountId: (id === 'admin' ? ADMIN_ID : '0192a3b4-0000-7000-8000-0000000000b2') as AdminAccountId,
    displayName: 'Operacao',
    papeis,
    csrfTokenHash: hashDeToken(csrf),
    etiqueta: '0011223344556677',
    idleExpiresAt: comoData(AGORA),
    absoluteExpiresAt: comoData(AGORA),
    instanteDaSenha: comoData(AGORA),
  };
}

interface Bancada {
  readonly app: RegistradorDeRotas;
  readonly rede: RedeAdministrativa;
  readonly estado: () => EstadoDaRede;
  readonly semear: (ajuste: (e: EstadoDaRede) => void) => void;
  readonly avisos: { assunto: string; linhas: readonly string[] }[];
  readonly janelas: string[];
  quebrarTrilha: boolean;
  /** O relogio da bancada, mutavel: ver o comentario em `bancada()`. */
  agora: Instant;
}

let contador = 0;
function novoId(): string {
  contador += 1;
  return `0192a3b4-0000-7000-8000-${String(contador).padStart(12, '0')}`;
}

function bancada(): Bancada {
  const sessoes = new Map<string, SessaoAdministrativaConferida>([
    ['cookie-admin', sessao('admin', CSRF_ADMIN, ['admin'])],
    ['cookie-tutor', sessao('tutor', CSRF_TUTOR, ['tutor'])],
  ]);
  const janelas: string[] = [];
  const porta: PortaDaSessaoAdministrativa = {
    conferir: (valor) => {
      const achada = sessoes.get(valor);
      return achada === undefined ? Promise.reject(problemas.naoAutenticado()) : Promise.resolve(achada);
    },
    registrarRecusa: () => Promise.resolve(),
    consumirReautenticacao: (_s, escopo, token) => {
      if (ESCOPOS.has(escopo) && token === `janela-${escopo}`) {
        janelas.push(escopo);
        return Promise.resolve();
      }
      return Promise.reject(problemas.reautenticacaoNecessaria());
    },
  };
  const avisos: { assunto: string; linhas: readonly string[] }[] = [];
  // `agora` e MUTAVEL desde 15/11/2026: publicar confere o relogio
  // (`event_in_past`), e so dava para medir isso fazendo o tempo andar entre a
  // criacao do rascunho e a publicacao. Todo caso que nao o escreve ve `AGORA`,
  // como antes.
  const b = { quebrarTrilha: false, agora: AGORA } as { quebrarTrilha: boolean; agora: Instant };
  const { repo, estado, semear } = repositorioDaRedeEmMemoria({
    trilhaFalha: () => b.quebrarTrilha,
    relogio: () => b.agora,
  });
  let aleatorio = 0;
  const rede = new RedeAdministrativa({
    repositorio: repo,
    avisos: {
      avisar: (aviso) => {
        avisos.push(aviso);
        return Promise.resolve();
      },
    },
    ids: {
      uuidv7: novoId,
      random128: () => {
        aleatorio += 1;
        return new Uint8Array(16).map((_, i) => (i * 37 + aleatorio * 101) % 256);
      },
      random80: () => new Uint8Array(10),
      opaqueToken: () => {
        throw new Error('nao usado');
      },
    },
    clock: { now: () => b.agora },
    urlDeMidia: (chave) => `https://midia.bichu.test/${chave}`,
    baseDoPerfilDoInstagram: 'https://perfil.exemplo.test',
    registrarOcorrencia: () => undefined,
  });
  const contrato = carregarContrato(resolve(process.cwd(), 'api/openapi.yaml'));
  const app = criarServidor({ problemBaseUrl: BASE, isProduction: false, teto: tetoDeTeste() });
  void escoparRotas(app, '/v1', (v1) => {
    escoparRotasAdministrativas(v1, { origem: ORIGEM, sessoes: porta }, (adm) => {
      rotas.registrarRotasDaRedeAdministrativa(adm, { rede, contrato });
    });
  });
  return Object.assign(b, { app, rede, estado, semear, avisos, janelas });
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

async function chamar(
  b: Bancada,
  metodo: Metodo,
  caminho: string,
  opcoes: { corpo?: unknown; conta?: 'admin' | 'tutor' | 'nenhuma'; ifMatch?: string; reauth?: string } = {},
): Promise<{ status: number; corpo: Record<string, unknown>; etag: string | undefined; bruto: string; cabecalhos: Record<string, unknown> }> {
  const conta = opcoes.conta ?? 'admin';
  const headers: Record<string, string> = {
    'x-internal-surface': 'admin',
    origin: ORIGEM,
    'x-csrf-token': conta === 'admin' ? CSRF_ADMIN : CSRF_TUTOR,
  };
  if (conta !== 'nenhuma') headers['cookie'] = `__Host-bichu_adm=cookie-${conta}`;
  if (opcoes.corpo !== undefined) headers['content-type'] = 'application/json';
  if (opcoes.ifMatch !== undefined) headers['if-match'] = opcoes.ifMatch;
  if (opcoes.reauth !== undefined) headers['x-admin-reauth-token'] = opcoes.reauth;
  const r = await b.app.inject({
    method: metodo,
    url: `/v1${caminho}`,
    headers,
    ...(opcoes.corpo === undefined ? {} : { payload: JSON.stringify(opcoes.corpo) }),
  });
  const etag = r.headers['etag'];
  return {
    status: r.statusCode,
    corpo: r.body === '' ? {} : (JSON.parse(r.body) as Record<string, unknown>),
    etag: typeof etag === 'string' ? etag : undefined,
    bruto: r.body,
    cabecalhos: r.headers,
  };
}

function codigos(corpo: Record<string, unknown>): string[] {
  return ((corpo['errors'] as { code: string }[] | undefined) ?? []).map((e) => e.code);
}

function tipo(corpo: Record<string, unknown>): string {
  const valor = corpo['type'];
  return typeof valor === 'string' ? (valor.split('/').pop() ?? '') : '';
}

const PRACA = {
  title: 'Caminhada no parque',
  summary: 'Encontro de tutores para caminhar com os caes.',
  place: { place_name: 'Parque da Cidade', neighborhood: 'Centro', city: 'Sao Paulo', state: 'SP' },
  starts_at: '2026-10-10T12:00:00Z',
  ends_at: '2026-10-10T14:00:00Z',
};

const PRIVADO = {
  ...PRACA,
  title: 'Encontro fechado de galgos',
  visibility: 'private',
  place: { ...PRACA.place, point: { lat: -23.55, lon: -46.63 } },
};

function acoesNaTrilha(b: Bancada): string[] {
  return b.estado().trilha.map((t) => t.action);
}

/**
 * Cria E PUBLICA, que e o que a criacao sozinha fazia ate 15/11/2026 (ADR-0027
 * item 25). Existe para os casos que precisam de encontro PUBLICADO como ponto
 * de partida -- cancelar, mover, mudar acesso, fila de pedidos --, e nao para
 * esconder o rascunho: os casos que medem a criacao chamam o POST direto e
 * afirmam `draft`.
 *
 * Devolve a resposta da PUBLICACAO, porque e dela que saem o `ETag` e a versao
 * que as operacoes seguintes precisam no `If-Match`.
 */
async function criarPublicado(
  b: Bancada,
  corpo: Record<string, unknown> = PRACA,
): Promise<Awaited<ReturnType<typeof chamar>>> {
  const criado = await chamar(b, 'POST', '/admin/network/events', { corpo });
  assert.equal(criado.status, 201, criado.bruto);
  const slug = criado.corpo['slug'] as string;
  const publicado = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, { ifMatch: criado.etag ?? '' });
  assert.equal(publicado.status, 200, publicado.bruto);
  return publicado;
}

void describe('rotas da escrita administrativa da Rede, dentro da guarda', () => {
  let b: Bancada;
  beforeEach(() => {
    b = bancada();
  });

  /**
   * O caso virou do avesso em 15/11/2026 (ADR-0027 item 25). Ele se chamava
   * "criar publica (...) e avisa os administradores", e media exatamente o que o
   * cliente pediu para PARAR de acontecer. As duas assercoes que mudaram de
   * sinal -- `publication_status` e a contagem de avisos -- sao a decisao dele.
   */
  void it('criar NASCE RASCUNHO, sem published_at e SEM avisar ninguem, devolve ETag, nao leva UUID nem autor e grava a trilha', async () => {
    const r = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    assert.equal(r.status, 201, r.bruto);
    assert.equal(r.etag, '"1"');
    assert.equal(r.corpo['publication_status'], 'draft');
    assert.equal(r.corpo['published_at'], null, 'rascunho ganhou instante de publicacao');
    assert.equal(r.corpo['origin'], 'admin');
    assert.equal(r.corpo['slug'], 'caminhada-no-parque');
    assert.deepEqual(r.corpo['accepted_sizes'], ['P', 'M', 'G', 'GG']);
    assert.doesNotMatch(r.bruto, UUID);
    assert.doesNotMatch(r.bruto, /created_by/);
    assert.deepEqual(acoesNaTrilha(b), ['admin.network_event.created']);
    assert.equal(b.avisos.length, 0, 'criar rascunho avisou os administradores');
  });

  void it('publicar o rascunho: vira published com published_at, grava a trilha propria e SO AI avisa os administradores', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slug = String(criado.corpo['slug']);
    const r = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, { ifMatch: criado.etag ?? '' });
    assert.equal(r.status, 200, r.bruto);
    assert.equal(r.etag, '"2"');
    assert.equal(r.corpo['publication_status'], 'published');
    assert.equal(r.corpo['published_at'], new Date(AGORA).toISOString());
    assert.doesNotMatch(r.bruto, UUID);
    assert.deepEqual(acoesNaTrilha(b), ['admin.network_event.created', 'admin.network_event.published']);
    assert.equal(b.avisos.length, 1);
    assert.match(b.avisos[0]?.assunto ?? '', /Evento publicado/);
    assert.match(b.avisos[0]?.linhas.join('\n') ?? '', /ja aparece no app|já aparece no app/);
  });

  void it('publicar duas vezes recusa: NAO e idempotente, ao contrario da Loja, e o segundo aviso nao sai', async () => {
    const publicado = await criarPublicado(b);
    const slug = String(publicado.corpo['slug']);
    const denovo = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, { ifMatch: publicado.etag ?? '' });
    assert.equal(denovo.status, 400, denovo.bruto);
    assert.deepEqual(codigos(denovo.corpo), ['event_not_draft']);
    assert.equal(b.avisos.length, 1, 'o aviso saiu duas vezes para a mesma publicacao');
    assert.deepEqual(acoesNaTrilha(b), ['admin.network_event.created', 'admin.network_event.published']);
  });

  void it('publicar o cancelado e o removido recusa com o mesmo event_not_draft: publicar nao ressuscita', async () => {
    const publicado = await criarPublicado(b);
    const slug = String(publicado.corpo['slug']);
    const cancelado = await chamar(b, 'POST', `/admin/network/events/${slug}/cancellation`, {
      corpo: { note: 'Obra na praca.' },
      ifMatch: publicado.etag ?? '',
    });
    assert.equal(cancelado.status, 200, cancelado.bruto);
    const tentativa = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, { ifMatch: cancelado.etag ?? '' });
    assert.equal(tentativa.status, 400, tentativa.bruto);
    assert.deepEqual(codigos(tentativa.corpo), ['event_not_draft']);

    const outro = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, slug: 'para-remover' } });
    const removido = await chamar(b, 'DELETE', '/admin/network/events/para-remover', { ifMatch: outro.etag ?? '' });
    assert.equal(removido.status, 204, removido.bruto);
    const depois = await chamar(b, 'PUT', '/admin/network/events/para-remover/publication', { ifMatch: '"2"' });
    assert.equal(depois.status, 400, depois.bruto);
    assert.deepEqual(codigos(depois.corpo), ['event_not_draft']);
  });

  void it('publicar rascunho que ja passou recusa com event_in_past, e o rascunho continua draft', async () => {
    // Comeca no futuro -- a criacao recusa encontro passado --, e e o RELOGIO da
    // bancada que anda para depois do fim.
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    assert.equal(criado.status, 201, criado.bruto);
    const slug = String(criado.corpo['slug']);
    b.agora = Date.UTC(2026, 9, 11, 12, 0, 0) as Instant;
    const r = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, { ifMatch: criado.etag ?? '' });
    assert.equal(r.status, 400, r.bruto);
    assert.deepEqual(codigos(r.corpo), ['event_in_past']);
    const lido = await chamar(b, 'GET', `/admin/network/events/${slug}`);
    assert.equal(lido.corpo['publication_status'], 'draft');
    assert.equal(b.avisos.length, 0);
  });

  void it('publicar sem If-Match e com If-Match velho: 428 e 412, e nada publica', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slug = String(criado.corpo['slug']);
    const sem = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`);
    assert.equal(sem.status, 428, sem.bruto);
    const velho = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, { ifMatch: '"99"' });
    assert.equal(velho.status, 412, velho.bruto);
    const lido = await chamar(b, 'GET', `/admin/network/events/${slug}`);
    assert.equal(lido.corpo['publication_status'], 'draft');
    assert.equal(b.avisos.length, 0);
  });

  void it('ISCA: publicar sem sessao e 401, e como tutor e 403; o rascunho nao publica nos dois', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slug = String(criado.corpo['slug']);
    const semSessao = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, {
      conta: 'nenhuma',
      ifMatch: criado.etag ?? '',
    });
    assert.equal(semSessao.status, 401, semSessao.bruto);
    const tutor = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, {
      conta: 'tutor',
      ifMatch: criado.etag ?? '',
    });
    assert.equal(tutor.status, 403, tutor.bruto);
    const lido = await chamar(b, 'GET', `/admin/network/events/${slug}`);
    assert.equal(lido.corpo['publication_status'], 'draft');
    assert.deepEqual(acoesNaTrilha(b), ['admin.network_event.created']);
    assert.equal(b.avisos.length, 0);
  });

  // ------------------------------------------------------------------------
  // Editar o rascunho antes de publicar (decisao do cliente, 15/11/2026)
  // ------------------------------------------------------------------------

  /**
   * O CASO QUE PROVA A CONDICAO, com os dois estados LADO A LADO na mesma
   * bancada, movidos pela MESMA rota e com o MESMO corpo.
   *
   * **Ele reprova se alguem tirar a condicao do aviso**, nos dois sentidos: se o
   * rascunho passar a avisar, a primeira contagem vai de 0 para 1; se o
   * publicado parar de avisar, a segunda nao acha o assunto. Um caso que so
   * afirmasse "rascunho nao avisa" ficaria verde com o aviso desligado para
   * todo mundo -- e seria a pior forma de passar, porque apagaria a trava de T11
   * sem reprovar em lugar nenhum.
   */
  void it('mover rascunho NAO avisa; mover publicado AVISA; a trilha sai nos DOIS', async () => {
    const mudanca = {
      corpo: { starts_at: '2026-10-12T12:00:00Z', ends_at: '2026-10-12T14:00:00Z', reason: 'Corrigindo a data.' },
    };

    // --- rascunho: muda, grava na trilha, e NAO avisa ---------------------
    const rascunho = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slugR = String(rascunho.corpo['slug']);
    const movidoR = await chamar(b, 'POST', `/admin/network/events/${slugR}/relocation`, {
      ...mudanca,
      ifMatch: rascunho.etag ?? '',
    });
    assert.equal(movidoR.status, 200, movidoR.bruto);
    assert.equal(movidoR.corpo['starts_at'], '2026-10-12T12:00:00.000Z');
    assert.equal(movidoR.corpo['publication_status'], 'draft', 'mover publicou o rascunho');
    assert.equal(movidoR.corpo['published_at'], null);
    assert.equal(b.avisos.length, 0, 'mover um rascunho avisou os administradores: ninguem ve esse encontro ainda');
    assert.deepEqual(acoesNaTrilha(b), ['admin.network_event.created', 'admin.network_event.relocated']);

    // --- publicado: o CONTROLE POSITIVO, mesma rota, mesmo corpo ----------
    const publicado = await criarPublicado(b, { ...PRACA, slug: 'outro-para-mover' });
    const antesDoAviso = b.avisos.length;
    const movidoP = await chamar(b, 'POST', '/admin/network/events/outro-para-mover/relocation', {
      ...mudanca,
      ifMatch: publicado.etag ?? '',
    });
    assert.equal(movidoP.status, 200, movidoP.bruto);
    assert.equal(
      b.avisos.length,
      antesDoAviso + 1,
      'mover um encontro PUBLICADO parou de avisar os administradores: a trava de T11 caiu',
    );
    assert.match(b.avisos.at(-1)?.assunto ?? '', /Evento movido/);
    assert.match(b.avisos.at(-1)?.linhas.join('\n') ?? '', /Motivo informado: Corrigindo a data\./);
    assert.deepEqual(acoesNaTrilha(b), [
      'admin.network_event.created',
      'admin.network_event.relocated',
      'admin.network_event.created',
      'admin.network_event.published',
      'admin.network_event.relocated',
    ]);
  });

  void it('rascunho VENCIDO volta a ser publicavel depois de mover a data', async () => {
    // O caminho de saida que a decisao de 15/11/2026 abriu. Antes dela a unica
    // saida era remover e cadastrar outro.
    const rascunho = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slug = String(rascunho.corpo['slug']);
    b.agora = Date.UTC(2026, 9, 11, 12, 0, 0) as Instant;

    // Vencido: publicar recusa.
    const recusado = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, {
      ifMatch: rascunho.etag ?? '',
    });
    assert.equal(recusado.status, 400, recusado.bruto);
    assert.deepEqual(codigos(recusado.corpo), ['event_in_past']);

    // Mover para o passado continua recusado, e com o mesmo codigo: a regra de
    // horario vale igual no rascunho.
    const paraOPassado = await chamar(b, 'POST', `/admin/network/events/${slug}/relocation`, {
      corpo: { starts_at: '2026-10-05T12:00:00Z', ends_at: '2026-10-05T14:00:00Z', reason: 'Para tras.' },
      ifMatch: rascunho.etag ?? '',
    });
    assert.equal(paraOPassado.status, 400, paraOPassado.bruto);
    assert.deepEqual(codigos(paraOPassado.corpo), ['event_in_past']);

    // Para o futuro: passa, sem aviso.
    const movido = await chamar(b, 'POST', `/admin/network/events/${slug}/relocation`, {
      corpo: { starts_at: '2026-10-20T12:00:00Z', ends_at: '2026-10-20T14:00:00Z', reason: 'Remarcando.' },
      ifMatch: rascunho.etag ?? '',
    });
    assert.equal(movido.status, 200, movido.bruto);
    assert.equal(b.avisos.length, 0);

    // E agora publica.
    const publicado = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, {
      ifMatch: movido.etag ?? '',
    });
    assert.equal(publicado.status, 200, publicado.bruto);
    assert.equal(publicado.corpo['publication_status'], 'published');
    assert.equal(b.avisos.length, 1, 'o aviso da publicacao nao saiu');
    assert.match(b.avisos[0]?.assunto ?? '', /Evento publicado/);
  });

  void it('mover cancelado e removido continua recusando com event_not_published', async () => {
    const publicado = await criarPublicado(b);
    const slug = String(publicado.corpo['slug']);
    const cancelado = await chamar(b, 'POST', `/admin/network/events/${slug}/cancellation`, {
      corpo: { note: 'Obra na praca.' },
      ifMatch: publicado.etag ?? '',
    });
    assert.equal(cancelado.status, 200, cancelado.bruto);
    const mover = await chamar(b, 'POST', `/admin/network/events/${slug}/relocation`, {
      corpo: { starts_at: '2026-10-12T12:00:00Z', reason: 'Tentando mover o cancelado.' },
      ifMatch: cancelado.etag ?? '',
    });
    assert.equal(mover.status, 400, mover.bruto);
    assert.deepEqual(codigos(mover.corpo), ['event_not_published']);

    const outro = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, slug: 'rascunho-removido' } });
    const removido = await chamar(b, 'DELETE', '/admin/network/events/rascunho-removido', { ifMatch: outro.etag ?? '' });
    assert.equal(removido.status, 204, removido.bruto);
    const depois = await chamar(b, 'POST', '/admin/network/events/rascunho-removido/relocation', {
      corpo: { starts_at: '2026-10-12T12:00:00Z', reason: 'Tentando mover o removido.' },
      ifMatch: '"2"',
    });
    assert.equal(depois.status, 400, depois.bruto);
    assert.deepEqual(codigos(depois.corpo), ['event_not_published']);
  });

  /**
   * O par do caso de mover, para a condicao de acesso (decisao do cliente de
   * 15/11/2026, a terceira do dia): *"Sim, abrir junto"*.
   *
   * Mesma forma e mesma razao: os dois estados lado a lado, mesma rota, mesmo
   * corpo, e a assercao reprova nos DOIS sentidos.
   */
  void it('mudar acesso do rascunho NAO avisa; do publicado AVISA; a trilha sai nos DOIS', async () => {
    const fechar = { corpo: { visibility: 'private', reason: 'Passou a ser fechado.' } };

    const rascunho = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slugR = String(rascunho.corpo['slug']);
    const mudadoR = await chamar(b, 'POST', `/admin/network/events/${slugR}/access`, {
      ...fechar,
      ifMatch: rascunho.etag ?? '',
    });
    assert.equal(mudadoR.status, 200, mudadoR.bruto);
    assert.equal(mudadoR.corpo['visibility'], 'private');
    assert.equal(mudadoR.corpo['publication_status'], 'draft', 'mudar o acesso publicou o rascunho');
    assert.equal(b.avisos.length, 0, 'mudar o acesso de um rascunho avisou os administradores');
    assert.deepEqual(acoesNaTrilha(b), ['admin.network_event.created', 'admin.network_event.access_changed']);

    // CONTROLE POSITIVO: o publicado, mesma rota, mesmo corpo.
    const publicado = await criarPublicado(b, { ...PRACA, slug: 'outro-para-acesso' });
    const antesDoAviso = b.avisos.length;
    const mudadoP = await chamar(b, 'POST', '/admin/network/events/outro-para-acesso/access', {
      ...fechar,
      ifMatch: publicado.etag ?? '',
    });
    assert.equal(mudadoP.status, 200, mudadoP.bruto);
    assert.equal(
      b.avisos.length,
      antesDoAviso + 1,
      'mudar o acesso de um encontro PUBLICADO parou de avisar: a trava caiu junto com a do rascunho',
    );
    assert.match(b.avisos.at(-1)?.assunto ?? '', /Condição de acesso alterada/);
  });

  void it('ISCA: valor do rascunho se corrige sem aviso, e o `slug` do privado e gerado igual', async () => {
    const rascunho = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slug = String(rascunho.corpo['slug']);
    const pago = await chamar(b, 'POST', `/admin/network/events/${slug}/access`, {
      corpo: {
        admission: { kind: 'paid', price: { amount: 2500, currency: 'BRL', unit: 'per_dog' } },
        reason: 'O valor estava errado no rascunho.',
      },
      ifMatch: rascunho.etag ?? '',
    });
    assert.equal(pago.status, 200, pago.bruto);
    assert.deepEqual(pago.corpo['admission'], {
      kind: 'paid',
      price: { amount: 2500, currency: 'BRL', unit: 'per_dog' },
    });
    assert.equal(pago.corpo['slug'], slug, 'o slug mudou sem a visibilidade mudar');
    assert.equal(b.avisos.length, 0);

    // Publico que vira privado ganha slug novo tambem no rascunho; ali a troca
    // nao custa nada, porque o endereco antigo nunca saiu do painel.
    const privado = await chamar(b, 'POST', `/admin/network/events/${slug}/access`, {
      corpo: { visibility: 'private', reason: 'Fechando antes de publicar.' },
      ifMatch: pago.etag ?? '',
    });
    assert.equal(privado.status, 200, privado.bruto);
    assert.notEqual(privado.corpo['slug'], slug);
    assert.equal((await chamar(b, 'GET', `/admin/network/events/${slug}`)).status, 404);
    assert.equal(b.avisos.length, 0);
  });

  /**
   * A ISCA DE ESCOPO, ATUALIZADA. Ela nasceu cobrando que
   * `changeAdminNetworkEventAccess` NAO fosse aberta ao rascunho sem decisao, e
   * o cliente decidiu abri-la em 15/11/2026. Ela nao foi removida: passou a
   * cobrar a UNICA rota administrativa do encontro que ainda exige `published` e
   * que ninguem decidiu abrir -- `cancelAdminNetworkEvent`.
   *
   * E ela tem de continuar fechada pelo motivo do produto, nao por inercia:
   * cancelar existe para dizer a quem JA VIU o encontro no app que ele nao vai
   * acontecer (o cancelado fica visivel ate o fim previsto, decisao de 23/09).
   * Rascunho nunca esteve no app, nao ha a quem dizer, e quem desiste de um
   * rascunho usa `removeAdminNetworkEvent` -- que funciona nele.
   */
  void it('ISCA DE ESCOPO: cancelar o rascunho continua recusando, e remover funciona nele', async () => {
    const rascunho = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slug = String(rascunho.corpo['slug']);
    const cancelar = await chamar(b, 'POST', `/admin/network/events/${slug}/cancellation`, {
      corpo: { note: 'Tentando cancelar um rascunho.' },
      ifMatch: rascunho.etag ?? '',
    });
    assert.equal(cancelar.status, 400, cancelar.bruto);
    assert.deepEqual(codigos(cancelar.corpo), ['event_not_published']);
    assert.equal(b.avisos.length, 0);
    assert.deepEqual(acoesNaTrilha(b), ['admin.network_event.created']);

    // E a saida que existe para o rascunho: remover.
    const removido = await chamar(b, 'DELETE', `/admin/network/events/${slug}`, { ifMatch: rascunho.etag ?? '' });
    assert.equal(removido.status, 204, removido.bruto);
    assert.deepEqual(acoesNaTrilha(b), ['admin.network_event.created', 'admin.network_event.removed']);
  });

  void it('ISCA: com a trilha falhando, publicar NAO muda o estado e ninguem e avisado', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slug = String(criado.corpo['slug']);
    b.quebrarTrilha = true;
    const r = await chamar(b, 'PUT', `/admin/network/events/${slug}/publication`, { ifMatch: criado.etag ?? '' });
    assert.equal(r.status, 500, r.bruto);
    b.quebrarTrilha = false;
    const lido = await chamar(b, 'GET', `/admin/network/events/${slug}`);
    assert.equal(lido.corpo['publication_status'], 'draft', 'a publicacao sobreviveu a falha da trilha');
    assert.equal(lido.corpo['published_at'], null);
    assert.equal(b.avisos.length, 0, 'o aviso saiu de uma publicacao desfeita');
  });

  void it('ISCA: tutor e recusado com 403, sem escrita e sem linha de trilha', async () => {
    const r = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA, conta: 'tutor' });
    assert.equal(r.status, 403, r.bruto);
    assert.equal(b.estado().encontros.size, 0, 'o tutor gravou um encontro');
    assert.equal(b.estado().trilha.length, 0);
    assert.equal(b.avisos.length, 0);
    const fila = await chamar(b, 'GET', '/admin/network/join-requests', { conta: 'tutor' });
    assert.equal(fila.status, 403);
  });

  void it('ISCA: com a trilha falhando, o encontro NAO e gravado e ninguem e avisado', async () => {
    b.quebrarTrilha = true;
    const r = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    assert.equal(r.status, 500, r.bruto);
    assert.equal(b.estado().encontros.size, 0, 'a escrita sobreviveu a falha da trilha');
    assert.equal(b.avisos.length, 0, 'o aviso saiu de uma escrita desfeita');
  });

  void it('ISCA (07/10): sem sessao, cancelar, remover, mover e mudar acesso continuam 401, e nada muda', async () => {
    const criado = await criarPublicado(b);
    const slug = String(criado.corpo['slug']);
    const etag = criado.etag ?? '';
    const semSessao = { conta: 'nenhuma' as const, ifMatch: etag };
    const tentativas = [
      await chamar(b, 'POST', `/admin/network/events/${slug}/cancellation`, { corpo: { note: 'Obra na praca.' }, ...semSessao }),
      await chamar(b, 'DELETE', `/admin/network/events/${slug}`, semSessao),
      await chamar(b, 'POST', `/admin/network/events/${slug}/relocation`, {
        corpo: { starts_at: '2026-10-11T12:00:00Z', ends_at: '2026-10-11T14:00:00Z', reason: 'Chuva no sabado.' },
        ...semSessao,
      }),
      await chamar(b, 'POST', `/admin/network/events/${slug}/access`, {
        corpo: { visibility: 'private', reason: 'Passou a ser fechado.' },
        ...semSessao,
      }),
    ];
    for (const t of tentativas) {
      assert.equal(t.status, 401, t.bruto);
      assert.notEqual(tipo(t.corpo), 'reauthentication-required');
    }
    const lido = await chamar(b, 'GET', `/admin/network/events/${slug}`);
    assert.equal(lido.corpo['publication_status'], 'published');
    // `"2"`, e nao `"1"`: desde 15/11/2026 chegar a `published` sao duas escritas,
    // criar o rascunho e publicar.
    assert.equal(lido.etag, '"2"');
    assert.deepEqual(acoesNaTrilha(b), ['admin.network_event.created', 'admin.network_event.published']);
  });

  void it('ISCA (07/10): so com a sessao, mover e mudar acesso passam sem senha, avisam e gravam; nenhuma janela e consumida', async () => {
    const criado = await criarPublicado(b);
    const slug = String(criado.corpo['slug']);
    const movido = await chamar(b, 'POST', `/admin/network/events/${slug}/relocation`, {
      corpo: { starts_at: '2026-10-11T12:00:00Z', ends_at: '2026-10-11T14:00:00Z', reason: 'Chuva no sabado.' },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(movido.status, 200, movido.bruto);
    const acesso = await chamar(b, 'POST', `/admin/network/events/${slug}/access`, {
      corpo: { visibility: 'private', reason: 'Passou a ser fechado.' },
      ifMatch: movido.etag ?? '',
    });
    assert.equal(acesso.status, 200, acesso.bruto);
    assert.deepEqual(b.janelas, [], 'alguma escrita ainda pediu janela de reautenticacao');
    assert.deepEqual(acoesNaTrilha(b), [
      'admin.network_event.created',
      'admin.network_event.published',
      'admin.network_event.relocated',
      'admin.network_event.access_changed',
    ]);
    // 3, como antes de 15/11/2026, mas por outra conta: era criar + mover +
    // acesso, agora e publicar + mover + acesso. O aviso nao foi acrescentado,
    // foi MOVIDO da criacao para a publicacao.
    assert.equal(b.avisos.length, 3);
  });

  void it('so com a sessao (07/10): cancelar avisa e grava; remover e terminal e responde 204', async () => {
    const criado = await criarPublicado(b);
    const slug = String(criado.corpo['slug']);
    const cancelado = await chamar(b, 'POST', `/admin/network/events/${slug}/cancellation`, {
      corpo: { note: 'A praca vai estar em obra.' },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(cancelado.status, 200, cancelado.bruto);
    assert.equal(cancelado.corpo['publication_status'], 'cancelled');
    // 2, como antes, mas por outra conta: era criar + cancelar, agora e publicar
    // + cancelar. Criar rascunho nao avisa (15/11/2026).
    assert.equal(b.avisos.length, 2);

    const deNovo = await chamar(b, 'POST', `/admin/network/events/${slug}/cancellation`, {
      corpo: { note: 'Outra vez.' },
      ifMatch: cancelado.etag ?? '',
    });
    assert.equal(deNovo.status, 400);
    assert.deepEqual(codigos(deNovo.corpo), ['event_not_published']);

    const removido = await chamar(b, 'DELETE', `/admin/network/events/${slug}`, {
      ifMatch: cancelado.etag ?? '',
    });
    assert.equal(removido.status, 204, removido.bruto);
    const editar = await chamar(b, 'PATCH', `/admin/network/events/${slug}`, {
      corpo: { title: 'Outro titulo' },
      ifMatch: '"4"',
    });
    assert.deepEqual(codigos(editar.corpo), ['event_removed']);
    assert.deepEqual(acoesNaTrilha(b), [
      'admin.network_event.created',
      'admin.network_event.published',
      'admin.network_event.cancelled',
      'admin.network_event.removed',
    ]);
  });

  void it('removido some da lista por padrao e so volta com publication_status=removed', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slug = String(criado.corpo['slug']);
    await chamar(b, 'DELETE', `/admin/network/events/${slug}`, { ifMatch: criado.etag ?? '' });
    const padrao = await chamar(b, 'GET', '/admin/network/events');
    assert.equal(padrao.status, 200, padrao.bruto);
    assert.equal(padrao.corpo['total'], 0);
    const removidos = await chamar(b, 'GET', '/admin/network/events?publication_status=removed');
    assert.equal(removidos.corpo['total'], 1);
    assert.deepEqual(removidos.corpo['applied_filters'], { publication_status: 'removed' });
  });

  void it('ISCA do QA (bug 1): sem filtro de visibilidade, a lista do painel traz publico E privado', async () => {
    await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    await chamar(b, 'POST', '/admin/network/events', { corpo: PRIVADO });
    const tudo = await chamar(b, 'GET', '/admin/network/events');
    assert.equal(tudo.status, 200, tudo.bruto);
    assert.equal(tudo.corpo['total'], 2, 'o encontro privado sumiu da lista do painel sem filtro');
    assert.deepEqual(tudo.corpo['applied_filters'], { scope: 'all' });
    const privados = await chamar(b, 'GET', '/admin/network/events?visibility=private');
    assert.equal(privados.corpo['total'], 1);
    assert.deepEqual(privados.corpo['applied_filters'], { visibility: 'private' });
  });

  void it('origem (19/12/2026): sem filtro vem equipe E comunidade; origin recorta e cada item diz a sua', async () => {
    const daEquipe = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const daComunidade = await chamar(b, 'POST', '/admin/network/events', { corpo: PRIVADO });
    const slugDaComunidade = String(daComunidade.corpo['slug']);
    b.semear((e) => {
      for (const [id, g] of e.encontros) {
        if (g.slug === slugDaComunidade) e.encontros.set(id, { ...g, origem: 'community' });
      }
    });

    const tudo = await chamar(b, 'GET', '/admin/network/events');
    assert.equal(tudo.corpo['total'], 2, 'sem filtro, a lista do painel tem de trazer as duas origens');
    const origens = (tudo.corpo['items'] as { slug: string; origin: string }[]).map((i) => [i.slug, i.origin]).sort();
    assert.deepEqual(
      origens,
      [
        [String(daEquipe.corpo['slug']), 'admin'],
        [slugDaComunidade, 'community'],
      ].sort(),
      'REPROVA: o item nao diz a origem dele, e o painel nao tem como pintar o selo',
    );

    const comunidade = await chamar(b, 'GET', '/admin/network/events?origin=community');
    assert.equal(comunidade.status, 200, comunidade.bruto);
    assert.equal(comunidade.corpo['total'], 1, 'REPROVA: o filtro origin=community nao recortou');
    assert.equal((comunidade.corpo['items'] as { slug: string }[])[0]?.slug, slugDaComunidade);
    assert.deepEqual(comunidade.corpo['applied_filters'], { origin: 'community' });

    const equipe = await chamar(b, 'GET', '/admin/network/events?origin=admin');
    assert.equal(equipe.corpo['total'], 1, 'REPROVA: o filtro origin=admin nao recortou');
    assert.equal((equipe.corpo['items'] as { slug: string }[])[0]?.slug, String(daEquipe.corpo['slug']));
  });

  void it('origem (19/12/2026): o filtro origin de listAdminNetworkEvents NAO tem default no contrato', () => {
    const spec = parseYaml(readFileSync(resolve(process.cwd(), 'api/openapi.yaml'), 'utf8')) as {
      paths: Record<string, Record<string, { parameters?: unknown[] }>>;
      components: { schemas: Record<string, Record<string, unknown>> };
    };
    const parametro = (spec.paths['/admin/network/events']?.['get']?.parameters ?? []).find(
      (p): p is { name: string; schema: Record<string, unknown> } =>
        typeof p === 'object' && p !== null && (p as { name?: unknown }).name === 'origin',
    );
    assert.ok(parametro !== undefined, 'o contrato perdeu o filtro origin');
    const ref = parametro.schema['$ref'];
    const esquema =
      typeof ref === 'string' ? spec.components.schemas[ref.replace('#/components/schemas/', '')] : parametro.schema;
    assert.equal(esquema?.['default'], undefined, 'o filtro origin ganhou default: a lista passaria a ter uma origem so');
  });

  void it('ISCA do QA (bug 1): o filtro visibility de listAdminNetworkEvents NAO tem default no contrato', () => {
    const texto = readFileSync(resolve(process.cwd(), 'api/openapi.yaml'), 'utf8');
    const spec = parseYaml(texto) as {
      paths: Record<string, Record<string, { operationId?: string; parameters?: unknown[] }>>;
      components: { schemas: Record<string, Record<string, unknown>> };
    };
    const operacao = spec.paths['/admin/network/events']?.['get'];
    assert.equal(operacao?.operationId, 'listAdminNetworkEvents');
    const parametro = (operacao?.parameters ?? []).find(
      (p): p is { name: string; schema: Record<string, unknown> } =>
        typeof p === 'object' && p !== null && (p as { name?: unknown }).name === 'visibility',
    );
    assert.ok(parametro !== undefined, 'o contrato perdeu o filtro visibility');
    const ref = parametro.schema['$ref'];
    const esquema =
      typeof ref === 'string' ? spec.components.schemas[ref.replace('#/components/schemas/', '')] : parametro.schema;
    assert.equal(esquema?.['default'], undefined, 'o filtro visibility voltou a ter default');
  });

  void it('mover grava point_changed e NUNCA a coordenada na trilha; o aviso diz o antes e o depois', async () => {
    const criado = await criarPublicado(b, PRIVADO);
    const slug = String(criado.corpo['slug']);
    const movido = await chamar(b, 'POST', `/admin/network/events/${slug}/relocation`, {
      corpo: {
        place: { ...PRACA.place, place_name: 'Praca Nova', point: { lat: -23.6, lon: -46.7 } },
        reason: 'O parque fechou para reforma.',
      },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(movido.status, 200, movido.bruto);
    const evento = b.estado().trilha.find((t) => t.action === 'admin.network_event.relocated');
    assert.ok(evento !== undefined);
    assert.equal(evento.after?.['point_changed'], true);
    const trilhaInteira = JSON.stringify(b.estado().trilha);
    for (const coordenada of ['-23.55', '-46.63', '-23.6', '-46.7']) {
      assert.ok(!trilhaInteira.includes(coordenada), `a coordenada ${coordenada} foi para a trilha`);
    }
    assert.match(b.avisos.at(-1)?.linhas.join('\n') ?? '', /Praca Nova/);
  });

  void it('privado: slug gerado, que nao carrega o titulo nem o lugar; mandar slug ou troca-lo e recusado', async () => {
    const comSlug = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRIVADO, slug: 'galgos-no-parque' } });
    assert.equal(comSlug.status, 400);
    assert.deepEqual(codigos(comSlug.corpo), ['private_slug_is_generated']);

    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: PRIVADO });
    assert.equal(criado.status, 201, criado.bruto);
    const slug = String(criado.corpo['slug']);
    assert.match(slug, /^[a-z0-9]{25}$/);
    for (const palavra of ['galgo', 'parque', 'cidade', 'centro']) assert.ok(!slug.includes(palavra));

    const troca = await chamar(b, 'PATCH', `/admin/network/events/${slug}`, {
      corpo: { slug: 'galgos' },
      ifMatch: criado.etag ?? '',
    });
    assert.deepEqual(codigos(troca.corpo), ['private_slug_is_generated']);
  });

  void it('publico que vira privado ganha slug novo, e o antigo passa a 404', async () => {
    const criado = await criarPublicado(b);
    const antigo = String(criado.corpo['slug']);
    const mudado = await chamar(b, 'POST', `/admin/network/events/${antigo}/access`, {
      corpo: { visibility: 'private', admission: { kind: 'paid', price: { amount: 2000, currency: 'BRL', unit: 'per_dog' } }, reason: 'Passou a ser fechado.' },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(mudado.status, 200, mudado.bruto);
    assert.notEqual(mudado.corpo['slug'], antigo);
    assert.deepEqual(mudado.corpo['admission'], { kind: 'paid', price: { amount: 2000, currency: 'BRL', unit: 'per_dog' } });
    assert.equal((await chamar(b, 'GET', `/admin/network/events/${antigo}`)).status, 404);
    assert.match(b.avisos.at(-1)?.assunto ?? '', /Condição de acesso/);
  });

  void it('D59: observacoes com telefone, e-mail, link, CEP, endereco ou chave PIX sao recusadas; texto com controle bidirecional tambem', async () => {
    for (const notes of [
      'Chame no 11 98765-4321',
      'Escreva para org@exemplo.test',
      'Inscricao em www.exemplo.test/rede',
      'Perto do CEP 01310-100',
      'Na Rua das Flores, 120',
      'Pague no pix da organizacao',
      'Chave 123.456.789-09',
    ]) {
      const r = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, notes } });
      assert.equal(r.status, 400, notes);
      assert.deepEqual(codigos(r.corpo), ['contact_or_payment_detected'], notes);
    }
    const bidi = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, title: 'Caminhada ‮noturna' } });
    assert.deepEqual(codigos(bidi.corpo), ['bidi_control']);
    assert.equal(b.estado().encontros.size, 0);

    const ok = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, notes: 'Traga agua para o seu cao.' } });
    assert.equal(ok.status, 201, ok.bruto);
  });

  void it('mudar as observacoes avisa todos os administradores com o antes e o depois (D60)', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, notes: 'Traga agua.' } });
    const r = await chamar(b, 'PATCH', `/admin/network/events/${String(criado.corpo['slug'])}`, {
      corpo: { notes: 'Traga agua e petisco.' },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(r.status, 200, r.bruto);
    const aviso = b.avisos.at(-1)?.linhas.join('\n') ?? '';
    assert.match(aviso, /Antes: Traga agua\./);
    assert.match(aviso, /Depois: Traga agua e petisco\./);
  });

  void it('encontro que ja terminou e recusado (event_in_past); pago sem valor e recusado (admission_incomplete)', async () => {
    const passado = await chamar(b, 'POST', '/admin/network/events', {
      corpo: { ...PRACA, starts_at: '2026-09-01T12:00:00Z', ends_at: '2026-09-01T14:00:00Z' },
    });
    assert.deepEqual(codigos(passado.corpo), ['event_in_past']);
    const pago = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, admission: { kind: 'paid' } } });
    assert.deepEqual(codigos(pago.corpo), ['admission_incomplete']);
  });

  void it('descricao (01/10): 200 caracteres passam na criacao e na edicao; ISCA: 201 e recusada nas duas', async () => {
    const duzentos = 'a'.repeat(200);
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, summary: duzentos } });
    assert.equal(criado.status, 201, criado.bruto);
    assert.equal(criado.corpo['summary'], duzentos);

    const demais = await chamar(b, 'POST', '/admin/network/events', {
      corpo: { ...PRACA, title: 'Outro encontro', summary: 'a'.repeat(201) },
    });
    assert.equal(demais.status, 400, demais.bruto);
    assert.equal(tipo(demais.corpo), 'validation-failed');

    const slug = String(criado.corpo['slug']);
    const editado = await chamar(b, 'PATCH', `/admin/network/events/${slug}`, {
      corpo: { summary: 'b'.repeat(181) },
      ifMatch: '"1"',
    });
    assert.equal(editado.status, 200, editado.bruto);
    const recusado = await chamar(b, 'PATCH', `/admin/network/events/${slug}`, {
      corpo: { summary: 'b'.repeat(201) },
      ifMatch: '"2"',
    });
    assert.equal(recusado.status, 400, recusado.bruto);
    assert.equal((await chamar(b, 'GET', `/admin/network/events/${slug}`)).corpo['summary'], 'b'.repeat(181));
  });

  void it('endereco (01/10): nasce na criacao, sem mapa; o painel o le; endereco com contato e recusado', async () => {
    const ENDERECO = 'Rua Fradique Coutinho, 1234 - Pinheiros, 05416-001';
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, street_address: `  ${ENDERECO}  ` } });
    assert.equal(criado.status, 201, criado.bruto);
    assert.equal(criado.corpo['street_address'], ENDERECO);
    assert.equal((criado.corpo['place'] as Record<string, unknown>)['point'], null);
    // O endereco continua sendo cobrado e aparado NA CRIACAO; o que mudou em
    // 15/11/2026 e que ele chega ao aviso na PUBLICACAO, porque e la que o aviso
    // passou a sair. A criacao nao avisa ninguem.
    assert.equal(b.avisos.length, 0);
    await chamar(b, 'PUT', `/admin/network/events/${String(criado.corpo['slug'])}/publication`, {
      ifMatch: criado.etag ?? '',
    });
    assert.match(b.avisos.at(-1)?.linhas.join('\n') ?? '', /Fradique Coutinho/);

    const semEndereco = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, title: 'Sem endereco' } });
    assert.equal(semEndereco.corpo['street_address'], null);

    const comTelefone = await chamar(b, 'POST', '/admin/network/events', {
      corpo: { ...PRACA, title: 'Com telefone', street_address: 'Rua X, 10 - (11) 91234-5678' },
    });
    assert.equal(comTelefone.status, 400, comTelefone.bruto);
    assert.deepEqual(codigos(comTelefone.corpo), ['contact_or_payment_detected']);
  });

  void it('ISCA T11 (01/10): o endereco NAO muda pelo PATCH; muda so por mover, com motivo e aviso (sem senha desde 07/10)', async () => {
    const criado = await criarPublicado(b, { ...PRACA, street_address: 'Praca Benedito Calixto, s/n - Pinheiros' });
    const slug = String(criado.corpo['slug']);
    const pelaEdicao = await chamar(b, 'PATCH', `/admin/network/events/${slug}`, {
      corpo: { street_address: 'Rua Outra, 99 - Centro' },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(pelaEdicao.status, 400, pelaEdicao.bruto);

    assert.equal(
      (await chamar(b, 'GET', `/admin/network/events/${slug}`)).corpo['street_address'],
      'Praca Benedito Calixto, s/n - Pinheiros',
    );

    const movido = await chamar(b, 'POST', `/admin/network/events/${slug}/relocation`, {
      corpo: { street_address: 'Rua Outra, 99 - Centro', reason: 'Mudou de praca.' },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(movido.status, 200, movido.bruto);
    assert.equal(movido.corpo['street_address'], 'Rua Outra, 99 - Centro');
    const aviso = b.avisos.at(-1)?.linhas.join('\n') ?? '';
    assert.match(aviso, /Endereço antes: Praca Benedito Calixto/);
    assert.match(aviso, /Endereço depois: Rua Outra, 99/);

    const tirado = await chamar(b, 'POST', `/admin/network/events/${slug}/relocation`, {
      corpo: { street_address: null, reason: 'Sem endereco fixo.' },
      ifMatch: movido.etag ?? '',
    });
    assert.equal(tirado.status, 200, tirado.bruto);
    assert.equal(tirado.corpo['street_address'], null);
  });

  void it('links (01/10, 17/10): criar com link e a URL completa do perfil; o painel le o handle puro e a URL montada', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', {
      corpo: { ...PRACA, ticket_url: 'https://ingressos.exemplo.br/evento/1', instagram_url: 'https://www.instagram.com/Encontro.Dos_Caes/' },
    });
    assert.equal(criado.status, 201, criado.bruto);
    assert.equal(criado.corpo['ticket_url'], 'https://ingressos.exemplo.br/evento/1');
    assert.equal(criado.corpo['instagram_handle'], 'encontro.dos_caes');
    assert.equal(criado.corpo['instagram_url'], 'https://perfil.exemplo.test/encontro.dos_caes/');

    for (const [corpo, codigo] of [
      [{ ticket_url: 'javascript:alert(1)' }, null],
      [{ ticket_url: 'http://ingressos.exemplo.br/evento/1' }, null],
      [{ ticket_url: 'https://203.0.113.10/ingresso' }, 'ticket_url_ip_literal'],
      [{ instagram_url: '@bichu-app' }, 'pattern'],
      [{ notes: 'Ingressos em https://ingressos.exemplo.br/evento/1' }, 'contact_or_payment_detected'],
    ] as const) {
      const r = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, title: `Isca ${JSON.stringify(corpo).length}`, ...corpo } });
      assert.equal(r.status, 400, `${JSON.stringify(corpo)}: ${r.bruto}`);
      if (codigo !== null) assert.deepEqual(codigos(r.corpo), [codigo], JSON.stringify(corpo));
    }
  });

  void it('links (01/10): trocar o link pelo PATCH avisa todos os administradores com o antes e o depois; null tira', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: { ...PRACA, ticket_url: 'https://ingressos.exemplo.br/evento/1' } });
    const slug = String(criado.corpo['slug']);
    const avisosAntes = b.avisos.length;
    const trocado = await chamar(b, 'PATCH', `/admin/network/events/${slug}`, {
      corpo: { ticket_url: 'https://golpe.exemplo.br/pague', instagram_url: 'https://instagram.com/bichu.app' },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(trocado.status, 200, trocado.bruto);
    assert.equal(b.avisos.length, avisosAntes + 1);
    const aviso = b.avisos.at(-1)?.linhas.join('\n') ?? '';
    assert.match(aviso, /Link de ingresso antes: https:\/\/ingressos\.exemplo\.br\/evento\/1/);
    assert.match(aviso, /Link de ingresso depois: https:\/\/golpe\.exemplo\.br\/pague/);
    assert.match(aviso, /Instagram depois: @bichu\.app/);

    const tirado = await chamar(b, 'PATCH', `/admin/network/events/${slug}`, {
      corpo: { ticket_url: null, instagram_url: null },
      ifMatch: trocado.etag ?? '',
    });
    assert.equal(tirado.corpo['ticket_url'], null);
    assert.equal(tirado.corpo['instagram_url'], null);
  });

  void it('unidade do preco (01/10): per_pet e per_two_people entram; per_dog legado continua aceito', async () => {
    for (const unit of ['per_pet', 'per_person', 'per_pair', 'per_two_people', 'per_dog']) {
      const r = await chamar(b, 'POST', '/admin/network/events', {
        corpo: { ...PRACA, title: `Pago ${unit}`, admission: { kind: 'paid', price: { amount: 1500, currency: 'BRL', unit } } },
      });
      assert.equal(r.status, 201, `${unit}: ${r.bruto}`);
      assert.deepEqual(r.corpo['admission'], { kind: 'paid', price: { amount: 1500, currency: 'BRL', unit } });
    }
    const desconhecida = await chamar(b, 'POST', '/admin/network/events', {
      corpo: { ...PRACA, title: 'Pago x', admission: { kind: 'paid', price: { amount: 1500, currency: 'BRL', unit: 'per_cat' } } },
    });
    assert.equal(desconhecida.status, 400);
  });

  void it('edicao sem If-Match: 428; com versao velha: 412, e nada muda', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: PRACA });
    const slug = String(criado.corpo['slug']);
    assert.equal((await chamar(b, 'PATCH', `/admin/network/events/${slug}`, { corpo: { title: 'Outro' } })).status, 428);
    assert.equal(
      (await chamar(b, 'PATCH', `/admin/network/events/${slug}`, { corpo: { title: 'Outro' }, ifMatch: '"9"' })).status,
      412,
    );
    assert.equal((await chamar(b, 'GET', `/admin/network/events/${slug}`)).corpo['title'], PRACA.title);
  });
});

void describe('a fila de pedidos (D53 a D56)', () => {
  let b: Bancada;
  let slug: string;
  const CONTA = '0192a3b4-0000-7000-8000-00000000c001';

  beforeEach(async () => {
    b = bancada();
    // PUBLICADO, e nao so criado: a fila so decide pedido de encontro aberto
    // (`encontroAbertoParaDecisao` exige `published`), e desde 15/11/2026 criar
    // nao publica.
    const criado = await criarPublicado(b, PRIVADO);
    slug = String(criado.corpo['slug']);
    const eventoId = [...b.estado().encontros.values()][0]?.id ?? '';
    b.semear((e) => {
      e.contas.set(CONTA, {
        displayName: null,
        createdAt: comoData(Date.UTC(2025, 2, 14) as Instant),
        emailConfirmado: true,
        email: 'tutora@exemplo.test',
      });
      for (const [n, ref] of ['refPendenteAAAAAAAAAAAA', 'refPendenteBBBBBBBBBBBB'].entries()) {
        const id = `0192a3b4-0000-7000-8000-00000000d00${String(n)}`;
        e.pedidos.set(id, {
          id,
          ref,
          eventoId,
          userId: CONTA,
          decisao: 'pending',
          requestedAt: comoData((AGORA - (10 - n) * 60_000) as Instant),
          decidedAt: null,
          withdrawnAt: null,
          decisor: null,
        });
      }
    });
  });

  void it('D53: so nome de exibicao (null, nunca o e-mail), mes da conta e e-mail confirmado; sem cache', async () => {
    const r = await chamar(b, 'GET', '/admin/network/join-requests');
    assert.equal(r.status, 200, r.bruto);
    assert.match(String(r.cabecalhos['cache-control']), /no-store/);
    const itens = r.corpo['items'] as Record<string, unknown>[];
    assert.equal(itens.length, 2);
    assert.deepEqual(itens[0]?.['requester'], { display_name: null, member_since: '2025-03', email_verified: true });
    assert.doesNotMatch(r.bruto, /tutora@exemplo/);
    assert.doesNotMatch(r.bruto, UUID);
  });

  void it('ISCA: leitura da fila sem registro na trilha reprova -- a leitura grava a linha, e sem trilha a fila nao sai', async () => {
    const r = await chamar(b, 'GET', `/admin/network/join-requests?event=${slug}`);
    assert.equal(r.status, 200);
    const linha = b.estado().trilha.find((t) => t.action === 'admin.network_join_request.listed');
    assert.ok(linha !== undefined, 'a leitura da fila nao foi gravada na trilha (D55)');
    assert.equal(linha.metadata?.['rows_returned'], 2);
    assert.deepEqual(linha.metadata?.['filters'], { status: 'pending', event: slug, page: 1, limit: 50 });
    assert.ok(!JSON.stringify(linha).includes('tutora'), 'a trilha da leitura levou dado de pessoa');

    b.quebrarTrilha = true;
    const semTrilha = await chamar(b, 'GET', '/admin/network/join-requests');
    assert.equal(semTrilha.status, 500);
    assert.ok(!semTrilha.bruto.includes('member_since'), 'a fila saiu sem linha de trilha');
  });

  void it('D56: com 300 linhas devolvidas na hora, a fila responde 429 com Retry-After; a pagina e cortada no que falta', async () => {
    b.semear((e) => {
      e.trilha.push({
        actorKind: 'admin',
        actorAdminId: ADMIN_ID,
        action: 'admin.network_join_request.listed',
        resourceKind: 'network_join_request',
        metadata: { rows_returned: 299 },
        em: (AGORA - 10 * 60_000) as Instant,
      });
    });
    const cortada = await chamar(b, 'GET', '/admin/network/join-requests');
    assert.equal(cortada.status, 200);
    assert.equal((cortada.corpo['items'] as unknown[]).length, 1);
    const estourada = await chamar(b, 'GET', '/admin/network/join-requests');
    assert.equal(estourada.status, 429, estourada.bruto);
    assert.equal(estourada.cabecalhos['retry-after'], String(50 * 60));
  });

  void it('aprovar enfileira o push; ISCA: aprovado -> recusado e recusado', async () => {
    const aprovado = await chamar(b, 'POST', '/admin/network/join-requests/refPendenteAAAAAAAAAAAA/approval');
    assert.equal(aprovado.status, 200, aprovado.bruto);
    assert.equal(aprovado.corpo['status'], 'approved');
    assert.deepEqual(
      b.estado().trabalhos.filter((t) => t.kind === 'network.join_request_approved').length,
      1,
    );
    const recusar = await chamar(b, 'POST', '/admin/network/join-requests/refPendenteAAAAAAAAAAAA/decline');
    assert.equal(recusar.status, 400, recusar.bruto);
    assert.deepEqual(codigos(recusar.corpo), ['request_not_pending']);
    const deNovo = await chamar(b, 'POST', '/admin/network/join-requests/refPendenteAAAAAAAAAAAA/approval');
    assert.deepEqual(codigos(deNovo.corpo), ['request_not_pending']);
    assert.deepEqual(
      acoesNaTrilha(b).filter((a) => a.startsWith('admin.network_join_request')),
      ['admin.network_join_request.approved'],
    );
  });

  void it('recusar nao avisa ninguem; recusado pode ser revertido para aprovado, e so ai o push sai', async () => {
    const recusado = await chamar(b, 'POST', '/admin/network/join-requests/refPendenteBBBBBBBBBBBB/decline');
    assert.equal(recusado.status, 200, recusado.bruto);
    assert.equal(b.estado().trabalhos.filter((t) => t.kind === 'network.join_request_approved').length, 0);
    const revertido = await chamar(b, 'POST', '/admin/network/join-requests/refPendenteBBBBBBBBBBBB/approval');
    assert.equal(revertido.status, 200, revertido.bruto);
    assert.equal(b.estado().trabalhos.filter((t) => t.kind === 'network.join_request_approved').length, 1);
    const evento = b.estado().trilha.find((t) => t.action === 'admin.network_join_request.approved');
    assert.deepEqual(evento?.before, { status: 'declined' });
  });

  void it('ISCA (QA 28/09): encontro cancelado, removido ou encerrado nao recebe decisao -- 409 event-not-open', async () => {
    for (const ajuste of [
      { publicacao: 'cancelled' as const },
      { publicacao: 'removed' as const },
      { startsAt: comoData((AGORA - 3 * 3_600_000) as Instant), endsAt: comoData((AGORA - 3_600_000) as Instant) },
    ]) {
      b.semear((e) => {
        for (const [id, g] of e.encontros) e.encontros.set(id, { ...g, publicacao: 'published', ...ajuste });
      });
      for (const acao of ['approval', 'decline']) {
        const r = await chamar(b, 'POST', `/admin/network/join-requests/refPendenteAAAAAAAAAAAA/${acao}`);
        assert.equal(r.status, 409, `${JSON.stringify(ajuste)} ${acao}: ${r.bruto}`);
        assert.equal(tipo(r.corpo), 'event-not-open');
      }
    }
    assert.equal(b.estado().trabalhos.filter((t) => t.kind === 'network.join_request_approved').length, 0);
    assert.ok(!acoesNaTrilha(b).some((a) => a.startsWith('admin.network_join_request.ap')));
  });

  void it('pedido inexistente: 404', async () => {
    const r = await chamar(b, 'POST', '/admin/network/join-requests/refQueNaoExisteXXXXXXXX/approval');
    assert.equal(r.status, 404);
  });
});

/**
 * ISCA (02/11): o Ajv que o Fastify monta tem `useDefaults: true`, e o contrato
 * declara `default` em `NetworkEventVisibility`, `NetworkEventAcceptedSizes`,
 * `NetworkEventDogAge` e `AdminNetworkEventAdmissionInput.kind`. Sem tirar o
 * `default` do schema do CORPO, o Ajv ESCREVE esses valores no corpo recebido e
 * a edicao grava o que ninguem mandou -- no caso da visibilidade, tornando
 * publico um encontro privado e entregando o lugar a quem nao foi aprovado.
 */
void describe('ISCA (02/11): a edicao administrativa da Rede nao recebe valor que ninguem mandou', () => {
  let b: Bancada;
  beforeEach(() => {
    b = bancada();
  });

  const PAGO = { kind: 'paid', price: { amount: 2000, currency: 'BRL', unit: 'per_dog' } } as const;

  void it('encontro PRIVADO que muda so a condicao de acesso continua PRIVADO', async () => {
    // Publicado: `mudarAcesso` exige `published` (`event_not_published`).
    const criado = await criarPublicado(b, PRIVADO);
    assert.equal(criado.corpo['visibility'], 'private');
    const slug = String(criado.corpo['slug']);

    const mudado = await chamar(b, 'POST', `/admin/network/events/${slug}/access`, {
      corpo: { reason: 'O organizador passou a cobrar.', admission: PAGO },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(mudado.status, 200, mudado.bruto);
    assert.equal(
      mudado.corpo['visibility'],
      'private',
      'mudar so a condicao de acesso tornou PUBLICO um encontro privado: o lugar foi entregue a quem nao foi aprovado',
    );
    assert.deepEqual(mudado.corpo['admission'], PAGO);
    assert.equal(mudado.corpo['slug'], slug, 'o slug mudou sem a visibilidade mudar');

    const lido = await chamar(b, 'GET', `/admin/network/events/${slug}`);
    assert.equal(lido.corpo['visibility'], 'private');
    const registro = b.estado().trilha.find((t) => t.action === 'admin.network_event.access_changed');
    assert.equal(
      (registro?.after as { visibility?: unknown } | undefined)?.visibility,
      'private',
      'a trilha registrou a visibilidade que ninguem mandou',
    );
  });

  void it('corpo de mudanca de acesso com so `reason` e recusado na borda, e nada muda', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: PRIVADO });
    const slug = String(criado.corpo['slug']);

    const r = await chamar(b, 'POST', `/admin/network/events/${slug}/access`, {
      corpo: { reason: 'Sem dizer o que muda.' },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(r.status, 400, r.bruto);
    assert.deepEqual(codigos(r.corpo), ['minProperties'], r.bruto);

    const lido = await chamar(b, 'GET', `/admin/network/events/${slug}`);
    assert.equal(lido.corpo['visibility'], 'private', 'um corpo que nao muda nada mudou a visibilidade');
    assert.equal(lido.etag, criado.etag, 'a versao andou sem ninguem mandar mudanca');
    assert.ok(!acoesNaTrilha(b).includes('admin.network_event.access_changed'));
    // 0, e nao 1: era o aviso da criacao, que saiu dela em 15/11/2026. O
    // encontro aqui e rascunho, e nenhum aviso deve ter saido.
    assert.equal(b.avisos.length, 0, 'saiu aviso de mudanca de acesso que ninguem pediu');
  });

  void it('`nothing_to_change`: o ramo da aplicacao que a borda nunca alcanca, por `minProperties: 2`', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', { corpo: PRIVADO });
    const slug = String(criado.corpo['slug']);
    const autor = { adminAccountId: ADMIN_ID, sessao: '0011223344556677' };

    await assert.rejects(
      () => b.rede.mudarAcesso(autor, slug, '"1"', { reason: 'Sem dizer o que muda.' }),
      (erro: unknown) => {
        const campos = (erro as { errors?: { code: string }[] }).errors ?? [];
        assert.deepEqual(
          campos.map((c) => c.code),
          ['nothing_to_change'],
          JSON.stringify(campos),
        );
        return true;
      },
    );
    assert.ok(!acoesNaTrilha(b).includes('admin.network_event.access_changed'));
  });

  void it('PATCH que muda so o titulo nao redefine os portes aceitos nem a idade dos caes', async () => {
    const criado = await chamar(b, 'POST', '/admin/network/events', {
      corpo: { ...PRACA, accepted_sizes: ['P'], dog_age: 'from_1_year' },
    });
    assert.equal(criado.status, 201, criado.bruto);
    assert.deepEqual(criado.corpo['accepted_sizes'], ['P']);
    assert.equal(criado.corpo['dog_age'], 'from_1_year');
    const slug = String(criado.corpo['slug']);

    const alterado = await chamar(b, 'PATCH', `/admin/network/events/${slug}`, {
      corpo: { title: 'Caminhada no parque, de manha' },
      ifMatch: criado.etag ?? '',
    });
    assert.equal(alterado.status, 200, alterado.bruto);
    assert.equal(alterado.corpo['title'], 'Caminhada no parque, de manha');
    assert.deepEqual(alterado.corpo['accepted_sizes'], ['P'], 'corrigir o titulo redefiniu os portes aceitos');
    assert.equal(alterado.corpo['dog_age'], 'from_1_year', 'corrigir o titulo redefiniu a idade dos caes');
  });
});

void describe('o lugar do encontro entra em NFC pelo painel (18/12/2026)', () => {
  // A cidade com o til COMBINANTE (NFD), como chegou o `cao-silvestre-2026`.
  const CIDADE_NFD = 'São Paulo'.normalize('NFD');
  const BAIRRO_NFD = 'Jardim São Luís'.normalize('NFD');

  void it('criar e mover gravam cidade e bairro na forma composta', async () => {
    const b = bancada();
    assert.notEqual(CIDADE_NFD, CIDADE_NFD.normalize('NFC'), 'a isca precisa ser NFD de verdade');
    const publicado = await criarPublicado(b, {
      ...PRACA,
      place: { ...PRACA.place, city: CIDADE_NFD, neighborhood: BAIRRO_NFD },
    });
    const [gravado] = [...b.estado().encontros.values()];
    assert.equal(gravado?.lugar.city, 'São Paulo'.normalize('NFC'));
    assert.equal(gravado?.lugar.neighborhood, 'Jardim São Luís'.normalize('NFC'));

    const movido = await chamar(b, 'POST', `/admin/network/events/${String(publicado.corpo['slug'])}/relocation`, {
      corpo: {
        place: { ...PRACA.place, city: ` ${'Ribeirão Preto'.normalize('NFD')} `, neighborhood: BAIRRO_NFD },
        reason: 'O parque fechou para reforma.',
      },
      ifMatch: publicado.etag ?? '',
    });
    assert.equal(movido.status, 200, movido.bruto);
    const [depois] = [...b.estado().encontros.values()];
    assert.equal(depois?.lugar.city, 'Ribeirão Preto'.normalize('NFC'));
    assert.equal(depois?.lugar.neighborhood, 'Jardim São Luís'.normalize('NFC'));
  });
});
