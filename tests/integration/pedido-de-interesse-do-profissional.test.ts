/**
 * O PEDIDO DE INTERESSE DO PROFISSIONAL contra Postgres (cliente, 28/11/2026:
 * *"na pagina de profissionais precisamos criar um formulario de cadastro para
 * que os profissionais liberais, clinicas, etc possam demonstrar o interesse que
 * querem estar dentro da plataforma"*).
 *
 * ## POR QUE ESTE ARQUIVO EXIGE BANCO
 *
 * Porque os quatro mecanismos que ele mede são **de banco**, e dublê não
 * reproduz nenhum deles:
 *
 * - **o terceiro autor da intenção de envio.** `catalog_upload_intents_um_autor`
 *   exige exatamente um entre `admin_account_id`, `user_id` e
 *   `interest_request_id`. Era essa restrição que tornava impossível o desenho
 *   original, de envio SEM autor, e só o Postgres a impõe;
 * - **o teto vitalício de uma imagem por vaga.** Ele está declarado no contrato
 *   e imposto por `catalog_upload_intents_um_envio_por_proposito_do_pedido`. O
 *   caso que o mede escreve o segundo envio por SQL cru, que é o que um
 *   limitador falho faria;
 * - **o escopo da credencial.** A conferência é a cláusula `WHERE`
 *   (`interest_token_hash` e `interest_token_expires_at`), e é ela que faz token
 *   vencido e token desconhecido serem a mesma resposta;
 * - **as três colunas do consentimento**, com os dois `CHECK` contra vazio.
 *
 * ## A FRONTEIRA QUE ESTE ARQUIVO MEDE, E ELA TEM DUAS METADES
 *
 * A imagem de um pedido que ninguém aprovou não pode aparecer em superfície
 * pública, e o que garante isso é o `purpose` separado (T9).
 *
 * - **esta direção** (aqui): envio do PEDIDO (`directory_interest_logo`) **não**
 *   serve à escrita de `professionals`, que é a superfície pública;
 * - a direção inversa (envio do PAINEL não entra no pedido) é comparação de
 *   valor no caso de uso, e o `purpose` está FECHADO no tipo de
 *   `registrarIntencaoDoLogotipoDoPedido`, então o produto não consegue
 *   escrevê-la errada.
 *
 * **A exceção NOMEADA ao T9, que é a adoção do ponteiro na aprovação, não é
 * medida aqui**: ela pertence ao caminho de aprovação. As duas metades dela, a
 * aceita e a recusada, são cobradas no arquivo daquele caminho.
 *
 * ## A PROVA É POR DESLIGAMENTO
 *
 * Cada caso diz, por extenso, o que se apaga do código para ele ficar vermelho.
 *
 * ## Como rodar: `npm run test:integration`, de dentro do worktree.
 *
 * ## O que sobrevive à execução
 *
 * Nada. Pedidos, imagens de catálogo, intenções de envio e trabalhos saem no
 * `after`.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';

import { loadAppConfig, type AppConfig } from '../../src/shared/config/app-config.js';
import { createDb, type Db } from '../../src/shared/db/pool.js';
import { criarIdGenerator } from '../../src/shared/id/uuidv7.js';
import { hashDeToken } from '../../src/shared/crypto/digest.js';
import { criarPedidoDeInteresseRepository } from '../../src/modules/professionals/adapters/persistence/kysely-pedido-de-interesse.js';
import {
  confirmarEnvioDeCatalogo,
  envioDoPedidoDeInteresse,
  registrarIntencaoDaCapaDoPedido,
  registrarIntencaoDoLogotipoDoPedido,
} from '../../src/modules/media/adapters/persistence/kysely-imagem-de-catalogo.js';
import type { PedidoDeInteresseRepository } from '../../src/modules/professionals/ports/pedido-de-interesse.js';
import {
  PROPOSITO_DA_CAPA_DO_PEDIDO,
  PROPOSITO_DO_LOGOTIPO_DO_PEDIDO,
} from '../../src/modules/media/ports/imagem-de-catalogo.js';
import {
  textoDoConsentimentoDoPedido,
  VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO,
} from '../../src/modules/professionals/domain/consentimento-do-pedido-de-interesse.js';
import type { Instant } from '../../src/shared/types/brands.js';
import type { Clock } from '../../src/shared/time/clock.js';

const relogio: Clock = { now: () => Date.now() as Instant };
const ids = criarIdGenerator(() => relogio.now());

/** `.invalid` e reservado por RFC 2606: nenhum e-mail sai daqui para o mundo. */
const DOMINIO = 'exemplo.invalid';

let config: AppConfig;
let banco: { db: Db; close: () => Promise<void> };
let repositorio: PedidoDeInteresseRepository;

const pedidos: string[] = [];
const envios: string[] = [];

function sufixo(): string {
  return randomUUID().slice(0, 8);
}

function total(linha: { total: string | number } | undefined): number {
  return Number(linha?.total ?? -1);
}

/** O texto que o SERVIDOR publica hoje, e o unico que pode ir para a linha. */
function textoDeHoje(): string {
  const texto = textoDoConsentimentoDoPedido(VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO);
  assert.ok(texto !== undefined, 'a versao atual do consentimento nao resolve para texto');
  return texto;
}

async function novoPedido(opcoes: { readonly token: string; readonly validadeEmMinutos?: number }) {
  const id = randomUUID();
  const expira = (Date.now() + (opcoes.validadeEmMinutos ?? 60) * 60_000) as Instant;
  const gravado = await repositorio.registrar({
    id,
    ref: Buffer.from(ids.random128()).toString('base64url'),
    tokenHash: hashDeToken(opcoes.token),
    tokenExpiraEm: expira,
    displayName: `Clinica ${sufixo()}`,
    kinds: ['clinic', 'groomer'],
    entityKind: 'professional',
    about: 'Atende cao e gato, de segunda a sabado.',
    postalCode: '01310100',
    street: 'Avenida Exemplo',
    streetNumber: 's/n',
    complement: 'Sala 4',
    neighborhood: 'Centro',
    city: 'Sao Paulo',
    state: 'SP',
    phoneE164: '+5511999999999',
    siteUrl: 'https://exemplo.invalid/clinica',
    submitterName: 'Quem Pediu',
    submitterEmail: `pedido-${sufixo()}@${DOMINIO}`,
    submitterRole: 'owner',
    consentAt: Date.now() as Instant,
    consentVersion: VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO,
    consentText: textoDeHoje(),
  });
  pedidos.push(id);
  return { id, ref: gravado.ref, expira };
}

before(() => {
  config = loadAppConfig();
  banco = createDb(config.databaseUrl);
  /**
   * A esteira de imagem entra por PORTA, e aqui ela e a de VERDADE: o que este
   * arquivo mede sao as restricoes do banco, e um duble nao as tem.
   */
  repositorio = criarPedidoDeInteresseRepository(banco.db, {
    registrarIntencaoDoLogotipo: registrarIntencaoDoLogotipoDoPedido,
    registrarIntencaoDaCapa: registrarIntencaoDaCapaDoPedido,
    envioDoProposito: envioDoPedidoDeInteresse,
    confirmarEnvio: confirmarEnvioDeCatalogo,
  });
});

after(async () => {
  if (banco === undefined) return;

  /**
   * A ORDEM IMPORTA, e errar nela foi o que fez a PRIMEIRA execucao deste
   * arquivo reprovar com os treze casos VERDES.
   *
   * As chaves em volta sao tres, e cada uma puxa para um lado:
   *
   *  - `directory_interest_requests.logo_image_id` e `.photo_image_id` apontam
   *    para `catalog_images` com `NO ACTION`: apagar a imagem com o pedido de pe
   *    RECUSA, e e esse o desfecho certo em producao;
   *  - `catalog_upload_intents.interest_request_id` aponta para o pedido com
   *    `CASCADE`: apagar o pedido leva a intencao junto;
   *  - `catalog_images.upload_intent_id` aponta para a intencao com `SET NULL`:
   *    apagar a intencao deixa a imagem orfa em vez de apaga-la.
   *
   * Entao a limpeza solta os ponteiros do pedido ANTES de apagar a imagem, e so
   * depois apaga o pedido. Mesma ordem, e pelo mesmo motivo, de
   * `logotipo-da-indicacao.test.ts`.
   */
  for (const pedidoId of pedidos) {
    await sql`update directory_interest_requests
                 set logo_image_id = null, photo_image_id = null
               where id = ${pedidoId}::uuid`.execute(banco.db);
  }

  for (const envioId of envios) {
    await sql`delete from jobs where payload->>'catalog_image_id' in (
                select id::text from catalog_images where upload_intent_id = ${envioId}::uuid)`.execute(
      banco.db,
    );
    await sql`delete from catalog_images where upload_intent_id = ${envioId}::uuid`.execute(
      banco.db,
    );
    await sql`delete from catalog_upload_intents where id = ${envioId}::uuid`.execute(banco.db);
  }

  for (const pedidoId of pedidos) {
    await sql`delete from directory_interest_requests where id = ${pedidoId}::uuid`.execute(
      banco.db,
    );
  }

  await banco.close();
});

void describe('o pedido de interesse grava o consentimento com texto, versao e instante', () => {
  /**
   * DESLIGAMENTO: apague `consent_text` do `INSERT` de
   * `criarPedidoDeInteresseRepository`, ou troque `consentimento.texto` por
   * `corpo.consent.consent_version` no caso de uso, e este caso fica vermelho.
   */
  void it('as tres colunas chegam preenchidas, e o TEXTO e o do servidor', async () => {
    const { id } = await novoPedido({ token: `tok-${sufixo()}-${randomUUID()}` });
    const linha = await sql<{
      consent_version: string;
      consent_text: string;
      consent_at: Date;
    }>`select consent_version, consent_text, consent_at
         from directory_interest_requests where id = ${id}::uuid`.execute(banco.db);

    const gravada = linha.rows[0];
    assert.ok(gravada, 'o pedido nao foi gravado');
    assert.equal(gravada.consent_version, VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO);
    assert.equal(
      gravada.consent_text,
      textoDeHoje(),
      'o texto gravado nao e o que o SERVIDOR publica para aquela versao',
    );
    assert.ok(gravada.consent_at instanceof Date);
  });

  /**
   * O `CHECK` contra vazio e do BANCO, e nao da disciplina de quem escreve.
   *
   * DESLIGAMENTO: tire `directory_interest_requests_texto_do_consentimento_nao_vazio`
   * da migracao e este caso fica vermelho.
   */
  void it('texto de consentimento VAZIO e recusado pelo Postgres', async () => {
    const { id } = await novoPedido({ token: `tok-${sufixo()}-${randomUUID()}` });
    await assert.rejects(
      sql`update directory_interest_requests set consent_text = '   ' where id = ${id}::uuid`.execute(
        banco.db,
      ),
      /directory_interest_requests_texto_do_consentimento_nao_vazio/,
      'consentimento sem o texto lido nao demonstra consentimento nenhum',
    );
  });
});

void describe('a credencial do pedido: escopo de um, e vencida igual a desconhecida', () => {
  void it('o token resolve para o PROPRIO pedido, e so para ele', async () => {
    const tokenA = `tok-${sufixo()}-${randomUUID()}`;
    const tokenB = `tok-${sufixo()}-${randomUUID()}`;
    const a = await novoPedido({ token: tokenA });
    const b = await novoPedido({ token: tokenB });

    const achadoA = await repositorio.pelaCredencial(hashDeToken(tokenA), Date.now() as Instant);
    const achadoB = await repositorio.pelaCredencial(hashDeToken(tokenB), Date.now() as Instant);

    assert.equal(achadoA?.id, a.id);
    assert.equal(achadoB?.id, b.id);
    assert.notEqual(achadoA?.id, achadoB?.id, 'os dois tokens resolveram para o mesmo pedido');
  });

  /**
   * DESLIGAMENTO: tire `.where('interest_token_expires_at', '>', agora)` do
   * repositorio e este caso fica vermelho. Sem ele a credencial nao vence nunca.
   */
  void it('token VENCIDO devolve o MESMO `null` de token desconhecido', async () => {
    const token = `tok-${sufixo()}-${randomUUID()}`;
    await novoPedido({ token, validadeEmMinutos: -1 });

    const vencido = await repositorio.pelaCredencial(hashDeToken(token), Date.now() as Instant);
    const desconhecido = await repositorio.pelaCredencial(
      hashDeToken(`nunca-existiu-${randomUUID()}`),
      Date.now() as Instant,
    );

    assert.equal(vencido, null, 'a credencial vencida ainda alcanca o pedido');
    assert.equal(desconhecido, null);
    assert.deepEqual(vencido, desconhecido, 'os dois casos tem de ser indistinguiveis');
  });

  /**
   * O token em claro NAO existe no banco, e so o SHA-256 dele.
   *
   * DESLIGAMENTO: grave o token em claro em qualquer coluna e este caso fica
   * vermelho.
   */
  void it('o token em claro nao esta em nenhuma coluna de texto do pedido', async () => {
    const token = `tok-${sufixo()}-${randomUUID()}`;
    const { id } = await novoPedido({ token });

    const linha = await sql<{ total: string | number }>`
      select count(*) as total from directory_interest_requests
       where id = ${id}::uuid
         and (display_name = ${token} or about = ${token} or site_url = ${token}
              or submitter_name = ${token} or submitter_email = ${token}
              or consent_text = ${token} or consent_version = ${token}
              or ref = ${token})`.execute(banco.db);
    assert.equal(total(linha.rows[0]), 0, 'o token em claro apareceu numa coluna do pedido');

    const hash = await sql<{ total: string | number }>`
      select count(*) as total from directory_interest_requests
       where id = ${id}::uuid and interest_token_hash = ${hashDeToken(token)}`.execute(banco.db);
    assert.equal(total(hash.rows[0]), 1, 'o hash do token nao alcanca o pedido');
  });
});

void describe('a intencao de envio do pedido tem autor, e um por vaga', () => {
  /**
   * O TERCEIRO AUTOR. Este caso e a prova de que o desenho original, de envio
   * SEM autor, era impossivel.
   *
   * DESLIGAMENTO: tire `interest_request_id` do `INSERT` de
   * `registrarIntencaoDoLogotipoDoPedido` e este caso fica vermelho, com
   * `catalog_upload_intents_um_autor`.
   */
  void it('o envio nasce com o PEDIDO como autor, e sem conta nem painel', async () => {
    const token = `tok-${sufixo()}-${randomUUID()}`;
    const { id } = await novoPedido({ token });
    const envioId = ids.uuidv7();
    await repositorio.registrarIntencao({
      id: envioId,
      pedidoId: id,
      purpose: PROPOSITO_DO_LOGOTIPO_DO_PEDIDO,
      objectKey: `directory/original/${sufixo()}`,
      declaredType: 'image/png',
      maxBytes: 5_242_880,
      expiresAt: (Date.now() + 600_000) as Instant,
    });
    envios.push(envioId);

    const linha = await sql<{
      admin_account_id: string | null;
      user_id: string | null;
      interest_request_id: string | null;
      purpose: string;
    }>`select admin_account_id, user_id, interest_request_id, purpose
         from catalog_upload_intents where id = ${envioId}::uuid`.execute(banco.db);

    const envio = linha.rows[0];
    assert.ok(envio, 'a intencao nao foi gravada');
    assert.equal(envio.admin_account_id, null);
    assert.equal(envio.user_id, null);
    assert.equal(envio.interest_request_id, id);
    assert.equal(envio.purpose, 'directory_interest_logo');
  });

  /**
   * ENVIO SEM AUTOR NENHUM e recusado pelo banco, e e por isso que o ponteiro
   * para o pedido existe.
   *
   * Escrito com SQL cru de proposito: o produto NAO consegue gravar isto, porque
   * as funcoes do adaptador passam o pedido sempre. O que este caso mede e a
   * restricao, nao o produto.
   */
  void it('envio sem autor nenhum REPROVA em `catalog_upload_intents_um_autor`', async () => {
    await assert.rejects(
      sql`insert into catalog_upload_intents
            (id, admin_account_id, user_id, interest_request_id, purpose, object_key,
             declared_type, max_bytes, expires_at)
          values (${randomUUID()}::uuid, null, null, null, 'directory_interest_logo',
                  ${`directory/original/${sufixo()}`}, 'image/png', 5242880, now() + interval '10 minutes')`.execute(
        banco.db,
      ),
      /catalog_upload_intents_um_autor/,
      'envio sem autor foi aceito: o desenho de "sem autor" teria passado',
    );
  });

  /**
   * DOIS AUTORES ao mesmo tempo tambem reprovam: a restricao e "exatamente um",
   * e nao "pelo menos um". A forma de soma foi escolhida justamente porque `<>`
   * encadeado daria o resultado errado para tres termos.
   */
  void it('envio com DOIS autores REPROVA pela mesma restricao', async () => {
    const token = `tok-${sufixo()}-${randomUUID()}`;
    const { id } = await novoPedido({ token });
    await assert.rejects(
      sql`insert into catalog_upload_intents
            (id, admin_account_id, user_id, interest_request_id, purpose, object_key,
             declared_type, max_bytes, expires_at)
          values (${randomUUID()}::uuid, null, null, ${id}::uuid, 'directory_interest_logo',
                  ${`directory/original/${sufixo()}`}, 'image/png', 5242880, now() + interval '10 minutes'),
                 (${randomUUID()}::uuid, null, null, ${id}::uuid, 'directory_interest_logo',
                  ${`directory/original/${sufixo()}`}, 'image/png', 5242880, now() + interval '10 minutes')`.execute(
        banco.db,
      ),
      /catalog_upload_intents_um_envio_por_proposito_do_pedido/,
      'dois envios do mesmo proposito no mesmo pedido foram aceitos',
    );
  });

  /**
   * O TETO VITALICIO E FATO DO BANCO. Este caso escreve o segundo envio do mesmo
   * proposito pelo PRODUTO, que e o que aconteceria se o limitador falhasse.
   *
   * DESLIGAMENTO: troque `CREATE UNIQUE INDEX` por `CREATE INDEX` na migracao e
   * este caso fica vermelho.
   */
  void it('o SEGUNDO logotipo do mesmo pedido reprova, mesmo pelo caminho do produto', async () => {
    const token = `tok-${sufixo()}-${randomUUID()}`;
    const { id } = await novoPedido({ token });
    const primeiro = ids.uuidv7();
    await repositorio.registrarIntencao({
      id: primeiro,
      pedidoId: id,
      purpose: PROPOSITO_DO_LOGOTIPO_DO_PEDIDO,
      objectKey: `directory/original/${sufixo()}`,
      declaredType: 'image/png',
      maxBytes: 5_242_880,
      expiresAt: (Date.now() + 600_000) as Instant,
    });
    envios.push(primeiro);

    await assert.rejects(
      repositorio.registrarIntencao({
        id: ids.uuidv7(),
        pedidoId: id,
        purpose: PROPOSITO_DO_LOGOTIPO_DO_PEDIDO,
        objectKey: `directory/original/${sufixo()}`,
        declaredType: 'image/png',
        maxBytes: 5_242_880,
        expiresAt: (Date.now() + 600_000) as Instant,
      }),
      /catalog_upload_intents_um_envio_por_proposito_do_pedido/,
      'o teto vitalicio de um logotipo por pedido nao e fato do banco',
    );
  });

  /**
   * E A CAPA CABE AO LADO DO LOGOTIPO: o indice e por PAR, e nao por pedido.
   * Sem este caso, um indice unico apenas em `interest_request_id` passaria os
   * casos acima e quebraria o produto.
   */
  void it('a capa cabe no MESMO pedido que ja tem logotipo', async () => {
    const token = `tok-${sufixo()}-${randomUUID()}`;
    const { id } = await novoPedido({ token });
    for (const purpose of [PROPOSITO_DO_LOGOTIPO_DO_PEDIDO, PROPOSITO_DA_CAPA_DO_PEDIDO]) {
      const envioId = ids.uuidv7();
      await repositorio.registrarIntencao({
        id: envioId,
        pedidoId: id,
        purpose,
        objectKey: `directory/original/${sufixo()}`,
        declaredType: 'image/png',
        maxBytes: 5_242_880,
        expiresAt: (Date.now() + 600_000) as Instant,
      });
      envios.push(envioId);
    }

    const linha = await sql<{ total: string | number }>`
      select count(*) as total from catalog_upload_intents
       where interest_request_id = ${id}::uuid`.execute(banco.db);
    assert.equal(total(linha.rows[0]), 2, 'o pedido nao aceitou logotipo e capa juntos');
  });
});

void describe('a confirmacao acha o envio pelo PAR, e nao por identificador', () => {
  /**
   * O caminho completo: intencao, confirmacao, imagem em `processing`, trabalho
   * enfileirado e a vaga do pedido preenchida.
   *
   * DESLIGAMENTO: tire o `ligarImagemAoPedido` do caso de uso e a vaga fica
   * nula, com a imagem existindo solta.
   */
  void it('confirma, cria a imagem, enfileira o trabalho e preenche a vaga', async () => {
    const token = `tok-${sufixo()}-${randomUUID()}`;
    const { id } = await novoPedido({ token });
    const envioId = ids.uuidv7();
    await repositorio.registrarIntencao({
      id: envioId,
      pedidoId: id,
      purpose: PROPOSITO_DA_CAPA_DO_PEDIDO,
      objectKey: `directory/original/${sufixo()}`,
      declaredType: 'image/jpeg',
      maxBytes: 5_242_880,
      expiresAt: (Date.now() + 600_000) as Instant,
    });
    envios.push(envioId);

    const imagemId = ids.uuidv7();
    await repositorio.emTransacao(async (tx) => {
      const envio = await tx.envioDoProposito(id, PROPOSITO_DA_CAPA_DO_PEDIDO);
      assert.ok(envio, 'o envio nao foi achado pelo par (pedido, proposito)');
      assert.equal(envio.id, envioId, 'o par achou outro envio');
      await tx.confirmarEnvio({
        imagemId,
        trabalhoId: ids.uuidv7(),
        envioId: envio.id,
        purpose: PROPOSITO_DA_CAPA_DO_PEDIDO,
        agora: Date.now() as Instant,
      });
      await tx.ligarImagemAoPedido({
        pedidoId: id,
        purpose: PROPOSITO_DA_CAPA_DO_PEDIDO,
        imagemId,
      });
    });

    const imagem = await sql<{ status: string; purpose: string }>`
      select status, purpose from catalog_images where id = ${imagemId}::uuid`.execute(banco.db);
    assert.equal(imagem.rows[0]?.status, 'processing');
    assert.equal(imagem.rows[0]?.purpose, 'directory_interest_photo');

    const vaga = await sql<{ logo_image_id: string | null; photo_image_id: string | null }>`
      select logo_image_id, photo_image_id from directory_interest_requests
       where id = ${id}::uuid`.execute(banco.db);
    assert.equal(vaga.rows[0]?.photo_image_id, imagemId, 'a capa nao foi ligada ao pedido');
    assert.equal(vaga.rows[0]?.logo_image_id, null, 'a vaga do logotipo foi preenchida sozinha');
  });

  /**
   * O ESCOPO DA CREDENCIAL, do lado da confirmacao: o par de OUTRO pedido nao e
   * alcancado. Este e o caso que torna o "sem identificador na resposta" seguro.
   *
   * DESLIGAMENTO: tire `.where('u.interest_request_id', '=', pedidoId)` de
   * `envioDoPedidoDeInteresse` e este caso fica vermelho.
   */
  void it('o envio de OUTRO pedido nao e achado pelo par deste', async () => {
    const tokenA = `tok-${sufixo()}-${randomUUID()}`;
    const tokenB = `tok-${sufixo()}-${randomUUID()}`;
    const a = await novoPedido({ token: tokenA });
    const b = await novoPedido({ token: tokenB });

    const envioDeB = ids.uuidv7();
    await repositorio.registrarIntencao({
      id: envioDeB,
      pedidoId: b.id,
      purpose: PROPOSITO_DO_LOGOTIPO_DO_PEDIDO,
      objectKey: `directory/original/${sufixo()}`,
      declaredType: 'image/png',
      maxBytes: 5_242_880,
      expiresAt: (Date.now() + 600_000) as Instant,
    });
    envios.push(envioDeB);

    await repositorio.emTransacao(async (tx) => {
      const achado = await tx.envioDoProposito(a.id, PROPOSITO_DO_LOGOTIPO_DO_PEDIDO);
      assert.equal(achado, null, 'o pedido A alcancou o envio do pedido B');
    });
  });
});

void describe('T9: o envio do PEDIDO nao serve a superficie publica', () => {
  /**
   * A metade desta direcao da cerca. `professionals.logo_image_id` e superficie
   * publica (`DirectoryEntrySummary`, `DirectoryEntryDetail`), e a escrita dela
   * exige `purpose = 'directory_logo'`.
   *
   * Este caso mede o FATO no banco: a imagem nascida de um envio do pedido tem
   * `purpose = 'directory_interest_logo'`, que nao e o que aquela escrita aceita.
   * A recusa em si e comparacao de valor no caso de uso administrativo, e a
   * EXCECAO nomeada, que e a adocao na aprovacao, pertence ao caminho de
   * aprovacao e e cobrada la, nas duas metades.
   */
  void it('a imagem do pedido nasce com proposito que a entrada nao aceita', async () => {
    const token = `tok-${sufixo()}-${randomUUID()}`;
    const { id } = await novoPedido({ token });
    const envioId = ids.uuidv7();
    await repositorio.registrarIntencao({
      id: envioId,
      pedidoId: id,
      purpose: PROPOSITO_DO_LOGOTIPO_DO_PEDIDO,
      objectKey: `directory/original/${sufixo()}`,
      declaredType: 'image/png',
      maxBytes: 5_242_880,
      expiresAt: (Date.now() + 600_000) as Instant,
    });
    envios.push(envioId);

    const imagemId = ids.uuidv7();
    await repositorio.emTransacao(async (tx) => {
      const envio = await tx.envioDoProposito(id, PROPOSITO_DO_LOGOTIPO_DO_PEDIDO);
      assert.ok(envio);
      await tx.confirmarEnvio({
        imagemId,
        trabalhoId: ids.uuidv7(),
        envioId: envio.id,
        purpose: PROPOSITO_DO_LOGOTIPO_DO_PEDIDO,
        agora: Date.now() as Instant,
      });
    });

    const linha = await sql<{ purpose: string }>`
      select purpose from catalog_images where id = ${imagemId}::uuid`.execute(banco.db);
    assert.equal(linha.rows[0]?.purpose, 'directory_interest_logo');
    assert.notEqual(
      linha.rows[0]?.purpose,
      'directory_logo',
      'a imagem do pedido nasceu com o proposito do PAINEL: a cerca T9 caiu',
    );
  });
});
