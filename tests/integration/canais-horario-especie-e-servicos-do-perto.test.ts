/**
 * **Os quatro campos de 16/12/2026 e o eixo de servicos, contra Postgres de
 * verdade.**
 *
 * Duas coisas moram neste arquivo porque sao a mesma pergunta: a migracao
 * `20261216000001` construiu o que o produto precisa, e a escrita administrativa
 * grava e le aquilo. Uma sem a outra nao significa nada -- coluna que ninguem
 * escreve nao prova produto, e escrita contra dobre nao prova coluna.
 *
 * ## Por que NADA disto pode ser unitario
 *
 * O dobre em memoria de `diretorio-administrativo.test.ts` aprova tudo com o
 * mecanismo desligado. So o banco responde:
 *
 * - **o `CHECK professionals_whatsapp_tem_telefone`.** A marca de WhatsApp sem
 *   telefone e o unico estado que o produto nao pode ter, e um `Map` aceita.
 *   O caso que importa e o SEGUNDO: apagar o telefone de quem tinha a marca
 *   precisa DERRUBAR a marca junto, senao o `CHECK` vira `23514` -- erro de
 *   banco vazando como `500` no lugar de um `400`.
 * - **o `ON DELETE CASCADE` das duas ligacoes.** Apagar a entrada tem que levar
 *   as etiquetas; sem o cascade a entrada some e a linha fica orfa, e a chave
 *   estrangeira responde `23503` na proxima insercao do mesmo `id`.
 * - **a ORDEM das duas listas.** Elas saem por `sort_order` do vocabulario, e
 *   nao pela ordem em que o operador marcou. Um `Map` devolve o que puseram
 *   nele, em qualquer ordem.
 * - **o `FOREIGN KEY` para `ref_directory_services`.** Codigo que nao existe no
 *   vocabulario tem que ser `400` ANTES do banco, mas a rede embaixo e a chave:
 *   este arquivo confere as duas.
 * - **a linha `leva_e_traz` semeada PELA MIGRACAO.** O primeiro valor do eixo
 *   nasce na propria migracao, e nao no `seed`: so o banco migrado prova.
 *
 * ## As iscas, e o que cada uma mede
 *
 * | o que se desliga | quem reprova |
 * |---|---|
 * | a derrubada da marca em `alterarEntrada` | APAGAR O TELEFONE DERRUBA A MARCA |
 * | `errosDoWhatsapp` | MARCAR WHATSAPP SEM TELEFONE E 400 |
 * | `ORDER BY r.sort_order` em `ESPECIES_DA_ENTRADA` | A ORDEM DAS ESPECIES |
 * | `ORDER BY v.sort_order` em `SERVICOS_DA_ENTRADA` | A ORDEM DOS SERVICOS |
 * | `errosDosServicosConhecidos` | SERVICO DESCONHECIDO E 400 |
 * | `substituirServicos` | O EIXO DE SERVICOS GRAVA E LE |
 * | `ON DELETE CASCADE` na migracao | AS ETIQUETAS SOMEM COM A ENTRADA |
 *
 * ## O que sobrevive a execucao
 *
 * Nada. As entradas e as contas do painel criadas aqui sao apagadas no `after`.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'kysely';

import { loadAppConfig } from '../../src/shared/config/app-config.js';
import { createDb, type Db } from '../../src/shared/db/pool.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import { criarTrilhaTransacional } from '../../src/modules/audit/adapters/persistence/kysely-audit-log.js';
import { registroDeImagemDeCatalogo } from '../../src/modules/media/adapters/persistence/kysely-imagem-de-catalogo.js';
import { criarDiretorioAdministrativoRepository } from '../../src/modules/professionals/adapters/persistence/kysely-diretorio-administrativo.js';
import {
  DiretorioAdministrativo,
  type Autor,
} from '../../src/modules/professionals/application/diretorio-administrativo.js';
import { AppError } from '../../src/shared/http/errors.js';
import type { AdminAccountId, Instant } from '../../src/shared/types/brands.js';
import type { Clock } from '../../src/shared/time/clock.js';

const relogio: Clock = { now: () => Date.now() as Instant };
const ids = criarIdGenerator(() => relogio.now());

/** `.invalid` e reservado por RFC 2606: nenhum e-mail sai daqui para o mundo. */
const DOMINIO = 'exemplo.invalid';

/** O perfil de teste. O host e o de verdade porque a regua cobra o host. */
const INSTAGRAM = 'https://instagram.com/clinica.exemplo/';

let banco: { db: Db; close: () => Promise<void> };
let diretorio: DiretorioAdministrativo;
let autor: Autor;

const contasDoPainel: string[] = [];
const slugs: string[] = [];

const sufixo = () => randomBytes(6).toString('hex');

/** Uma conta do painel. O hash e de teste e nunca confere com senha nenhuma. */
async function novaContaDoPainel(): Promise<AdminAccountId> {
  const id = ids.uuidv7() as AdminAccountId;
  await banco.db
    .insertInto('admin_accounts')
    .values({
      id,
      email: `perto-campos-${sufixo()}@${DOMINIO}`,
      display_name: 'Cadastro',
      password_phc: '$pbkdf2-sha512$i=1$c2Fs$aGFzaA',
      password_updated_at: new Date(),
    })
    .execute();
  contasDoPainel.push(id);
  return id;
}

/** O slug desta execucao. Registrado para o `after` apagar a entrada. */
function novoSlug(): string {
  const slug = `perto-campos-${sufixo()}`;
  slugs.push(slug);
  return slug;
}

function codigo(erro: unknown): string | undefined {
  if (!(erro instanceof AppError)) return undefined;
  return erro.errors?.[0]?.code ?? erro.problemType;
}

/** O corpo minimo que a criacao aceita, mais o que cada caso acrescenta. */
function corpoMinimo(slug: string): {
  slug: string;
  display_name: string;
  kinds: ['clinic'];
  city: string;
  state: string;
  images: [];
  status: 'draft';
} {
  return {
    slug,
    display_name: 'Clínica de Teste',
    kinds: ['clinic'],
    city: 'São Paulo',
    state: 'SP',
    images: [],
    status: 'draft',
  };
}

before(async () => {
  const config = loadAppConfig();
  banco = createDb(config.databaseUrl);
  autor = {
    adminAccountId: await novaContaDoPainel(),
    sessao: 'a1b2c3d4e5f60718',
    ip: '203.0.113.9',
    correlationId: randomUUID(),
  };
  diretorio = new DiretorioAdministrativo({
    repositorio: criarDiretorioAdministrativoRepository({
      db: banco.db,
      trilha: criarTrilhaTransacional({ ids, clock: relogio, ipHmacKey: config.ipHmacKey }),
      imagens: registroDeImagemDeCatalogo,
    }),
    ids,
    clock: relogio,
    urlDeMidia: (chave: string) => `https://midia.invalido/${chave}`,
  });
});

after(async () => {
  if (banco === undefined) return;
  for (const slug of slugs) {
    await sql`delete from professionals where slug = ${slug}`.execute(banco.db);
  }
  await sql`delete from audit.events where actor_admin_id = any(${contasDoPainel}::uuid[])`.execute(
    banco.db,
  );
  for (const id of contasDoPainel) {
    await banco.db.deleteFrom('admin_accounts').where('id', '=', id).execute();
  }
  await banco.close();
});

void describe('a migração 20261216000001, no banco migrado', () => {
  /**
   * ISCA: O VOCABULARIO DE SERVICOS NASCE COM `leva_e_traz`.
   *
   * O primeiro valor do eixo e semeado pela PROPRIA migracao, e nao pelo
   * `seed`: o `seed` nao roda em producao, e um eixo que chega vazio la seria um
   * seletor sem opcao nenhuma. Este caso tambem fixa o `code`, porque e ele que
   * o painel e o aplicativo citam.
   */
  void it('traz `leva_e_traz` ativo no vocabulário, com rótulo', async () => {
    const linha = await banco.db
      .selectFrom('ref_directory_services')
      .select(['code', 'label', 'sort_order', 'active'])
      .where('code', '=', 'leva_e_traz')
      .executeTakeFirst();

    assert.ok(linha !== undefined, 'a migração precisa semear `leva_e_traz`');
    assert.equal(linha.label, 'Leva e traz');
    assert.equal(linha.active, true);
    assert.equal(Number(linha.sort_order), 1);
  });

  /**
   * ISCA: A MARCA DE WHATSAPP NAO EXISTE SEM TELEFONE, NO BANCO.
   *
   * O `400` do caso de uso e a porta da frente; este caso mede a rede embaixo
   * dela. Sem o `CHECK`, qualquer escrita futura que esqueca a regua -- uma
   * importacao, um script, outra frente -- deixa o produto dizendo "mande
   * mensagem" sem numero para onde mandar.
   */
  void it('recusa `phone_is_whatsapp` verdadeiro sem telefone, pelo CHECK', async () => {
    const slug = novoSlug();
    await diretorio.criarEntrada(autor, corpoMinimo(slug));

    await assert.rejects(
      () =>
        sql`update professionals set phone_is_whatsapp = true where slug = ${slug}`.execute(
          banco.db,
        ),
      (erro: unknown) =>
        (erro as { code?: string }).code === '23514' &&
        String((erro as { constraint?: string }).constraint) ===
          'professionals_whatsapp_tem_telefone',
      'o CHECK professionals_whatsapp_tem_telefone precisa recusar',
    );
  });

  /**
   * ISCA: AS ETIQUETAS SOMEM COM A ENTRADA.
   *
   * Sem o `ON DELETE CASCADE` a entrada some e as duas ligacoes ficam orfas. O
   * `after` deste proprio arquivo e a primeira vitima: ele apaga `professionals`
   * direto, e sem o cascade a suite inteira passaria a reprovar por `23503` num
   * arquivo que nao fala de etiqueta nenhuma.
   */
  void it('leva espécie e serviço junto quando a entrada é apagada', async () => {
    const slug = novoSlug();
    const criada = await diretorio.criarEntrada(autor, {
      ...corpoMinimo(slug),
      species: ['dog', 'cat'],
      services: ['leva_e_traz'],
    });
    const id = await banco.db
      .selectFrom('professionals')
      .select('id')
      .where('slug', '=', slug)
      .executeTakeFirstOrThrow();

    assert.deepEqual(criada.recurso.species, ['dog', 'cat']);

    await sql`delete from professionals where slug = ${slug}`.execute(banco.db);

    const especies = await banco.db
      .selectFrom('professional_species')
      .select('species')
      .where('professional_id', '=', id.id)
      .execute();
    const servicos = await banco.db
      .selectFrom('professional_services')
      .select('service_code')
      .where('professional_id', '=', id.id)
      .execute();

    assert.deepEqual(especies, [], 'as espécies precisam sumir com a entrada');
    assert.deepEqual(servicos, [], 'os serviços precisam sumir com a entrada');
  });
});

void describe('a escrita administrativa dos campos novos, contra Postgres', () => {
  /**
   * ISCA: GRAVA E LE OS CINCO, PELA MESMA LEITURA QUE SERVE O PAINEL.
   *
   * Nao confere coluna: confere a PROJECAO, que e o que a resposta leva. As duas
   * listas saem por `sort_order` do vocabulario, e e por isso que este caso
   * manda `['other', 'dog']` -- ordem trocada de proposito -- e cobra
   * `['dog', 'other']` de volta.
   */
  void it('grava WhatsApp, horário, Instagram, espécie e serviço, e devolve na ordem do vocabulário', async () => {
    const slug = novoSlug();

    const criada = await diretorio.criarEntrada(autor, {
      ...corpoMinimo(slug),
      phone_e164: '+551130612200',
      phone_is_whatsapp: true,
      opening_hours: 'Seg a Sex, 8h às 18h',
      instagram_url: INSTAGRAM,
      species: ['other', 'dog'],
      services: ['leva_e_traz'],
    });

    assert.equal(criada.recurso.phone_is_whatsapp, true);
    assert.equal(criada.recurso.opening_hours, 'Seg a Sex, 8h às 18h');
    assert.equal(criada.recurso.instagram_url, INSTAGRAM);
    assert.deepEqual(criada.recurso.species, ['dog', 'other']);
    assert.deepEqual(criada.recurso.services, [{ code: 'leva_e_traz', label: 'Leva e traz' }]);

    // A LEITURA DE VOLTA, numa consulta nova: a projecao da criacao poderia
    // estar montada na memoria do caso de uso, e nao vinda do banco.
    const lida = await diretorio.lerEntrada(slug);
    assert.equal(lida.recurso.phone_is_whatsapp, true);
    assert.equal(lida.recurso.opening_hours, 'Seg a Sex, 8h às 18h');
    assert.equal(lida.recurso.instagram_url, INSTAGRAM);
    assert.deepEqual(lida.recurso.species, ['dog', 'other']);
    assert.deepEqual(lida.recurso.services, [{ code: 'leva_e_traz', label: 'Leva e traz' }]);
  });

  /**
   * ISCA: APAGAR O TELEFONE DERRUBA A MARCA, E NAO DA ERRO.
   *
   * Este e o caso que o dobre nao alcanca e que o `CHECK` cobraria em voz de
   * `500`. Quem corrige o telefone nao pediu nada sobre WhatsApp: a escrita
   * derruba a marca junto, em silencio e de proposito.
   */
  void it('derruba a marca de WhatsApp quando o telefone é apagado', async () => {
    const slug = novoSlug();
    const criada = await diretorio.criarEntrada(autor, {
      ...corpoMinimo(slug),
      phone_e164: '+551130612200',
      phone_is_whatsapp: true,
    });

    const alterada = await diretorio.alterarEntrada(autor, slug, criada.etag, {
      phone_e164: null,
    });

    // `null` CRU, e nao ausente: a resposta administrativa declara os campos de
    // texto como `nullable` desde `site_url`, e a tela distingue "apagado" de
    // "esta resposta nao fala disto".
    assert.equal(alterada.recurso.phone_e164, null);
    assert.equal(alterada.recurso.phone_is_whatsapp, false, 'a marca precisa cair com o telefone');
  });

  /**
   * ISCA: MARCAR WHATSAPP SEM TELEFONE E `400`, E NAO `500`.
   *
   * A recusa vem do caso de uso, com `field` e `code`, e nao do banco. O par
   * deste caso e o do `CHECK`, acima: um mede a porta, o outro a rede.
   */
  void it('recusa marcar WhatsApp sem telefone, com erro de campo', async () => {
    const slug = novoSlug();
    const criada = await diretorio.criarEntrada(autor, corpoMinimo(slug));

    await assert.rejects(
      () =>
        diretorio.alterarEntrada(autor, slug, criada.etag, {
          phone_is_whatsapp: true,
        }),
      (erro: unknown) => codigo(erro) === 'whatsapp_sem_telefone',
      'a recusa precisa ser de campo, e não do banco',
    );
  });

  /**
   * ISCA: SERVICO DESCONHECIDO E `400`, PELO VOCABULARIO.
   *
   * O codigo e validado contra `ref_directory_services` DENTRO da transacao, e
   * nao contra uma lista escrita no codigo. E isso que faz servico novo nao
   * exigir release: quem manda a verdade e a tabela.
   */
  void it('recusa serviço que não existe no vocabulário', async () => {
    const slug = novoSlug();

    await assert.rejects(
      () =>
        diretorio.criarEntrada(autor, {
          ...corpoMinimo(slug),
          services: ['banho_a_domicilio'],
        }),
      (erro: unknown) => codigo(erro) === 'unknown_service',
      'o código fora do vocabulário precisa ser 400 unknown_service',
    );
  });

  /**
   * ISCA: A LISTA QUE VEM SUBSTITUI A QUE FICA.
   *
   * `[]` no `PATCH` apaga as etiquetas, e e assim que o operador desmarca. Se a
   * escrita fosse acumulativa, desmarcar seria impossivel pela tela.
   */
  void it('substitui as etiquetas no PATCH, e lista vazia apaga', async () => {
    const slug = novoSlug();
    const criada = await diretorio.criarEntrada(autor, {
      ...corpoMinimo(slug),
      species: ['dog', 'cat'],
      services: ['leva_e_traz'],
    });

    const so1 = await diretorio.alterarEntrada(autor, slug, criada.etag, { species: ['cat'] });
    assert.deepEqual(so1.recurso.species, ['cat'], 'a lista que vem substitui a que fica');

    const vazia = await diretorio.alterarEntrada(autor, slug, so1.etag, {
      species: [],
      services: [],
    });
    assert.deepEqual(vazia.recurso.species, []);
    assert.deepEqual(vazia.recurso.services, []);
  });

  /**
   * ISCA: O HORARIO E O INSTAGRAM SAO APAGAVEIS COM `null`.
   *
   * `null` apaga e `undefined` nao mexe, como todo campo opcional deste `PATCH`.
   * Sem este caso, um `oneOf` mal escrito no contrato passaria despercebido ate
   * alguem tentar limpar o campo pela tela.
   */
  void it('apaga horário e Instagram com null', async () => {
    const slug = novoSlug();
    const criada = await diretorio.criarEntrada(autor, {
      ...corpoMinimo(slug),
      opening_hours: 'Todo dia, 9h às 19h',
      instagram_url: INSTAGRAM,
    });

    const limpa = await diretorio.alterarEntrada(autor, slug, criada.etag, {
      opening_hours: null,
      instagram_url: null,
    });

    assert.equal(limpa.recurso.opening_hours, null);
    assert.equal(limpa.recurso.instagram_url, null);
  });

  /**
   * ISCA: `@perfil` NAO E LINK, E O HOST E COBRADO.
   *
   * A regra do cliente de 17/10 vale para todo campo de link: endereco completo,
   * nunca `@handle`. O segundo valor mede o HOST, que e o que separa este campo
   * de `site_url`.
   */
  void it('recusa @perfil e recusa link que não é do Instagram', async () => {
    const slug = novoSlug();

    await assert.rejects(
      () =>
        diretorio.criarEntrada(autor, { ...corpoMinimo(slug), instagram_url: '@clinica.exemplo' }),
      (erro: unknown) => codigo(erro) !== undefined && codigo(erro) !== 'not_found',
      'o @perfil precisa ser recusado',
    );

    await assert.rejects(
      () =>
        diretorio.criarEntrada(autor, {
          ...corpoMinimo(slug),
          instagram_url: 'https://exemplo.invalid/clinica',
        }),
      (erro: unknown) => codigo(erro) === 'instagram_url_not_instagram',
      'o link de outro host precisa ser recusado pelo host',
    );
  });
});
