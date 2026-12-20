/**
 * OS DOIS FORMULARIOS PUBLICOS DO SITE, com as portas em duble.
 *
 * O servico e a UNICA conferencia entre o que a pessoa escreveu e o que vai
 * para o banco e para a caixa da equipe: ele apara, confere tamanho SOBRE O
 * APARADO, enfileira e SO DEPOIS avisa. Os casos travam, nesta ordem:
 *
 * - o que e gravado e o texto aparado, com o e-mail em minusculas;
 * - a recusa acontece antes de gravar e antes de avisar, e traz TODOS os campos
 *   errados de uma vez;
 * - os tetos sao provados nos DOIS lados (o teto exato passa, o teto mais um
 *   reprova), senao um servico que recusasse tudo passaria aqui;
 * - a ordem e gravar e depois avisar, e recado que nao gravou nao avisa;
 * - o desafio anti-robo (ADR-0034 emenda 1) vem ANTES de tudo: token ausente,
 *   recusado pelo verificador, ou com nota abaixo de 0,5 nao grava, nao avisa
 *   e nem chega a conferir campo. O verificador e duble: nada aqui chama o
 *   Google.
 *
 * As conferencias de texto de usuario vem do modulo de rede e sao injetadas
 * pela raiz de composicao; aqui elas sao duble, como nos testes de
 * `professionals`, porque modulo so enxerga `ports/` de outro modulo. As de
 * `shared/` (moderacao e endereco completo) sao as de verdade.
 *
 * Todo nome, e-mail, negocio e endereco deste arquivo e ficticio.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AppError } from '../../../shared/http/errors.js';
import type { ProblemFieldError } from '../../../shared/http/problem.js';
import { PALAVRAS_RECUSADAS } from '../../../shared/texto/lista-de-moderacao.js';
import { CODIGO_DA_MODERACAO } from '../../../shared/texto/moderacao.js';
import { relogioParado } from '../../../shared/time/relogio-de-teste.js';
import type { Instant } from '../../../shared/types/brands.js';
import type { AvisoDeRecado } from '../ports/aviso-de-recado.js';
import type {
  ContatoParaRegistrar,
  InteresseParaRegistrar,
  RecadosDoSite,
  ReciboDoRecado,
} from '../ports/recados-do-site.js';
import type { VerificadorDeCaptcha } from '../../admin-access/ports/verificador-de-captcha.js';
import {
  ACAO_DO_CAPTCHA_DO_CONTATO,
  ACAO_DO_CAPTCHA_DO_INTERESSE,
  criarRecadosDoSiteService,
  type CorpoDoContato,
  type CorpoDoInteresse,
} from './recados-do-site-service.js';

const AGORA = 1_796_000_000_000 as Instant;
const HOST_DO_SITE = 'site.exemplo.invalid';
const RECIBO: ReciboDoRecado = { ref: 'AAAAAAAAAAAAAAAAAAAAAA', criadoEm: AGORA };

/** Uma palavra da lista de recusa, lida da lista e nao escrita aqui. */
const PALAVRA_RECUSADA = PALAVRAS_RECUSADAS[0] ?? '';

interface ChamadaDeTexto {
  readonly campo: string;
  readonly valor: string;
  readonly minimo: number;
  readonly maximo: number;
}

type Passo =
  | { readonly passo: 'gravar-contato'; readonly contato: ContatoParaRegistrar; readonly agora: number }
  | { readonly passo: 'gravar-interesse'; readonly interesse: InteresseParaRegistrar; readonly agora: number }
  | { readonly passo: 'avisar'; readonly assunto: string; readonly linhas: readonly string[] };

function bancada(
  opcoes: {
    /** Campos que a conferencia de texto de usuario (duble) recusa. */
    readonly recusarTexto?: readonly string[];
    /** A gravacao falha com este erro. */
    readonly gravacaoFalha?: Error;
    /**
     * O verificador do desafio. Sem ele, um duble que da nota alta a qualquer
     * pedido: os casos de campo e de ordem nao sao sobre o desafio, e o bloco
     * do desafio, no fim do arquivo, troca este duble pelo que recusa.
     */
    readonly verificador?: VerificadorDeCaptcha;
  } = {},
) {
  const passos: Passo[] = [];
  const textos: ChamadaDeTexto[] = [];
  const avaliacoes: { token: string | undefined; acao: string; host: string | undefined }[] = [];
  const recusas: { formulario: string; nota: number | null }[] = [];
  const verificador = opcoes.verificador ?? { avaliar: () => Promise.resolve(0.9) };

  const recados = {
    registrarContato: (contato: ContatoParaRegistrar, agora: number) => {
      if (opcoes.gravacaoFalha !== undefined) return Promise.reject(opcoes.gravacaoFalha);
      passos.push({ passo: 'gravar-contato', contato, agora });
      return Promise.resolve(RECIBO);
    },
    registrarInteresse: (interesse: InteresseParaRegistrar, agora: number) => {
      if (opcoes.gravacaoFalha !== undefined) return Promise.reject(opcoes.gravacaoFalha);
      passos.push({ passo: 'gravar-interesse', interesse, agora });
      return Promise.resolve(RECIBO);
    },
  } as unknown as RecadosDoSite;

  const aviso: AvisoDeRecado = {
    avisar: ({ assunto, linhas }) => {
      passos.push({ passo: 'avisar', assunto, linhas });
      return Promise.resolve();
    },
  };

  const servico = criarRecadosDoSiteService(
    recados,
    {
      errosDeTextoDeUsuario: (campo, valor, minimo, maximo): ProblemFieldError[] => {
        textos.push({ campo, valor, minimo, maximo });
        return (opcoes.recusarTexto ?? []).includes(campo)
          ? [{ field: campo, code: 'contact_or_payment_detected', message: 'recusa do duble' }]
          : [];
      },
      handleDoInstagram: (valor): string | null => {
        const semArroba = valor.startsWith('@') ? valor.slice(1) : valor;
        return /^[A-Za-z0-9._]{1,30}$/.test(semArroba) ? semArroba.toLowerCase() : null;
      },
    },
    relogioParado(AGORA),
    aviso,
    {
      verificador: {
        avaliar: (token, acao, host) => {
          avaliacoes.push({ token, acao, host });
          return verificador.avaliar(token, acao, host);
        },
      },
      hostDoSite: HOST_DO_SITE,
      registrarRecusa: (dados) => {
        recusas.push(dados);
      },
    },
  );

  return { servico, passos, textos, avaliacoes, recusas };
}

/** Os campos recusados, na ordem em que vieram. Reprova se nao houve recusa. */
async function recusa(promessa: Promise<unknown>): Promise<{ field: string; code: string }[]> {
  const erro = await promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
  assert.ok(erro instanceof AppError, 'REPROVA: o corpo invalido foi aceito, ou falhou sem ser recusa.');
  assert.equal(erro.problemType, 'validation-failed');
  return (erro.errors ?? []).map((e) => ({ field: e.field, code: e.code }));
}

const CONTATO_BOM: CorpoDoContato = {
  reason: 'lost_pet',
  name: 'Pessoa de Teste',
  email: 'pessoa@exemplo.invalid',
  message: 'Meu cachorro fugiu ontem e eu nao sei por onde comecar.',
};

const INTERESSE_BOM: CorpoDoInteresse = {
  display_name: 'Clinica de Teste',
  kind: 'clinic',
  city: 'Cidade de Teste',
  state: 'SP',
  public_contact: { kind: 'instagram', value: '@clinica.de.teste' },
  contact_email: 'clinica@exemplo.invalid',
};

void describe('o formulario de contato do site', () => {
  void it('grava o texto APARADO, o e-mail em minusculas e o instante do relogio injetado', async () => {
    const { servico, passos } = bancada();

    const recibo = await servico.registrarContato({
      reason: 'collar_tag',
      name: '  Pessoa de Teste  ',
      email: '  Pessoa@Exemplo.INVALID ',
      message: '\n A plaquinha chegou sem o codigo. \n',
    });

    assert.equal(recibo, RECIBO, 'REPROVA: o recibo devolvido nao e o da gravacao.');
    assert.deepEqual(
      passos[0],
      {
        passo: 'gravar-contato',
        contato: {
          motivo: 'collar_tag',
          nome: 'Pessoa de Teste',
          email: 'pessoa@exemplo.invalid',
          mensagem: 'A plaquinha chegou sem o codigo.',
        },
        agora: AGORA,
      },
      'REPROVA: o que foi gravado nao e o texto aparado com o e-mail em minusculas. ' +
        'O banco conta os caracteres do que foi GRAVADO, e a fila filtra e responde ' +
        'pelo e-mail como ele esta na coluna.',
    );
  });

  void it('ENFILEIRA PRIMEIRO e avisa depois, uma vez cada', async () => {
    const { servico, passos } = bancada();

    await servico.registrarContato(CONTATO_BOM);

    assert.deepEqual(
      passos.map((p) => p.passo),
      ['gravar-contato', 'avisar'],
      'REPROVA: o aviso saiu antes da gravacao, ou um dos dois nao aconteceu. Avisar ' +
        'antes e mandar a equipe procurar na fila um recado que pode nao ter gravado.',
    );
  });

  void it('o aviso leva o rotulo do motivo, o nome, o e-mail de resposta e o texto', async () => {
    const { servico, passos } = bancada();

    await servico.registrarContato({ ...CONTATO_BOM, email: 'Pessoa@Exemplo.Invalid' });

    assert.deepEqual(passos[1], {
      passo: 'avisar',
      assunto: 'Novo contato: Perdi meu pet',
      linhas: [
        'Motivo: Perdi meu pet',
        'Nome: Pessoa de Teste',
        'E-mail para responder: pessoa@exemplo.invalid',
        '',
        'Meu cachorro fugiu ontem e eu nao sei por onde comecar.',
      ],
    });
  });

  void it('o rotulo acompanha o motivo, e nao e um texto fixo', async () => {
    const { servico, passos } = bancada();

    await servico.registrarContato({ ...CONTATO_BOM, reason: 'privacy_data' });

    const aviso = passos[1];
    assert.ok(aviso?.passo === 'avisar');
    assert.equal(aviso.assunto, 'Novo contato: Privacidade e meus dados');
    assert.equal(aviso.linhas[0], 'Motivo: Privacidade e meus dados');
  });

  void it('recusa nome, e-mail e mensagem DE UMA VEZ, sem gravar e sem avisar', async () => {
    const { servico, passos } = bancada();

    const erros = await recusa(
      servico.registrarContato({ reason: 'other', name: ' a ', email: 'sem-arroba', message: '  ' }),
    );

    assert.deepEqual(
      erros,
      [
        { field: 'name', code: 'too_short' },
        { field: 'email', code: 'email_invalid' },
        { field: 'message', code: 'too_short' },
      ],
      'REPROVA: a recusa nao trouxe os tres campos. Um erro por tentativa obriga a ' +
        'pessoa a mandar o formulario tres vezes, e cada envio gasta o teto por IP.',
    );
    assert.deepEqual(passos, [], 'REPROVA: corpo recusado foi gravado ou avisado.');
  });

  void it('o tamanho e conferido sobre o APARADO: tres caracteres com dois espacos reprovam', async () => {
    // O contrato conta o que CHEGOU (tres, aprovado pelo `minLength: 2`); o
    // banco conta o que foi GRAVADO (um, recusado pelo `CHECK`). Sem a
    // conferencia sobre o aparado, este corpo viraria 500.
    const { servico } = bancada();

    assert.deepEqual(await recusa(servico.registrarContato({ ...CONTATO_BOM, name: ' a ' })), [
      { field: 'name', code: 'too_short' },
    ]);
    assert.deepEqual(await recusa(servico.registrarContato({ ...CONTATO_BOM, message: ' a ' })), [
      { field: 'message', code: 'too_short' },
    ]);
  });

  void it('OS TETOS, NOS DOIS LADOS: nome 120 e mensagem 4000 passam; mais um reprova', async () => {
    const noTeto = bancada();
    await noTeto.servico.registrarContato({
      ...CONTATO_BOM,
      name: 'a'.repeat(120),
      message: 'b'.repeat(4000),
    });
    assert.equal(
      noTeto.passos.length,
      2,
      'REPROVA: o teto exato foi recusado. Sem este lado, um servico que recusasse ' +
        'tudo passaria no caso de baixo.',
    );

    const acima = bancada();
    assert.deepEqual(
      await recusa(
        acima.servico.registrarContato({
          ...CONTATO_BOM,
          name: 'a'.repeat(121),
          message: 'b'.repeat(4001),
        }),
      ),
      [
        { field: 'name', code: 'too_long' },
        { field: 'message', code: 'too_long' },
      ],
    );
    assert.deepEqual(acima.passos, []);
  });

  void it('o piso do nome e 2: dois caracteres passam', async () => {
    const { servico, passos } = bancada();

    await servico.registrarContato({ ...CONTATO_BOM, name: 'Li', message: 'Oi' });

    assert.equal(passos[0]?.passo, 'gravar-contato');
  });

  void it('e-mail: sem ponto no dominio, com espaco no meio ou acima de 254 reprova', async () => {
    const { servico, passos } = bancada();
    const longo = `${'a'.repeat(243)}@exemplo.invalid`;
    assert.equal(longo.length, 259);

    for (const email of ['pessoa@exemplo', 'pes soa@exemplo.invalid', '@exemplo.invalid', longo]) {
      assert.deepEqual(
        await recusa(servico.registrarContato({ ...CONTATO_BOM, email })),
        [{ field: 'email', code: 'email_invalid' }],
        `REPROVA: o e-mail \`${email.slice(0, 40)}\` foi aceito.`,
      );
    }
    assert.deepEqual(passos, []);
  });

  void it('CONTRAPESO do e-mail: 254 caracteres exatos passam', async () => {
    const { servico, passos } = bancada();
    const noTeto = `${'a'.repeat(238)}@exemplo.invalid`;
    assert.equal(noTeto.length, 254);

    await servico.registrarContato({ ...CONTATO_BOM, email: noTeto });

    const gravado = passos[0];
    assert.ok(gravado?.passo === 'gravar-contato');
    assert.equal(gravado.contato.email, noTeto);
  });

  void it('recado que NAO gravou nao avisa, e a falha da gravacao sobe', async () => {
    const { servico, passos } = bancada({ gravacaoFalha: new Error('banco fora do ar') });

    await assert.rejects(servico.registrarContato(CONTATO_BOM), /banco fora do ar/);

    assert.deepEqual(
      passos,
      [],
      'REPROVA: o aviso saiu sem o recado ter gravado. A equipe receberia um e-mail ' +
        'mandando responder um recado que nao esta na fila.',
    );
  });
});

void describe('o formulario "quero cadastrar meu negocio" do site', () => {
  void it('grava o minimo, com `professional` de padrao e SEM as chaves dos opcionais ausentes', async () => {
    const { servico, passos } = bancada();

    const recibo = await servico.registrarInteresse({
      ...INTERESSE_BOM,
      display_name: '  Clinica de Teste ',
      city: ' Cidade de Teste ',
      contact_email: ' Clinica@Exemplo.INVALID ',
      public_contact: { kind: 'instagram', value: ' @clinica.de.teste ' },
    });

    assert.equal(recibo, RECIBO);
    assert.deepEqual(
      passos[0],
      {
        passo: 'gravar-interesse',
        interesse: {
          nome: 'Clinica de Teste',
          atividade: 'clinic',
          tipoDeEntidade: 'professional',
          cidade: 'Cidade de Teste',
          uf: 'SP',
          contatoTipo: 'instagram',
          contatoValor: '@clinica.de.teste',
          contatoEmail: 'clinica@exemplo.invalid',
        },
        agora: AGORA,
      },
      'REPROVA: o pedido gravado nao e o aparado, ou carrega chave de opcional que ' +
        'nao veio. `deepEqual` estrito: `bairro: undefined` e diferente de chave ausente.',
    );
  });

  void it('grava os opcionais aparados quando eles vem, e o tipo de entidade declarado', async () => {
    const { servico, passos } = bancada();

    await servico.registrarInteresse({
      ...INTERESSE_BOM,
      entity_kind: 'organization',
      neighborhood: ' Bairro de Teste ',
      postal_code: ' 01001000 ',
      note: ' Atendemos de segunda a sabado. ',
      public_contact: { kind: 'website', value: ' https://clinica.exemplo.invalid ' },
    });

    const gravado = passos[0];
    assert.ok(gravado?.passo === 'gravar-interesse');
    assert.deepEqual(gravado.interesse, {
      nome: 'Clinica de Teste',
      atividade: 'clinic',
      tipoDeEntidade: 'organization',
      cidade: 'Cidade de Teste',
      uf: 'SP',
      contatoTipo: 'website',
      contatoValor: 'https://clinica.exemplo.invalid',
      contatoEmail: 'clinica@exemplo.invalid',
      bairro: 'Bairro de Teste',
      cep: '01001000',
      recado: 'Atendemos de segunda a sabado.',
    });
  });

  void it('ENFILEIRA PRIMEIRO e avisa depois; o aviso minimo nao tem bairro, CEP nem recado', async () => {
    const { servico, passos } = bancada();

    await servico.registrarInteresse(INTERESSE_BOM);

    assert.deepEqual(
      passos.map((p) => p.passo),
      ['gravar-interesse', 'avisar'],
    );
    assert.deepEqual(passos[1], {
      passo: 'avisar',
      assunto: 'Novo interesse de estabelecimento: Clinica de Teste',
      linhas: [
        'Negócio: Clinica de Teste',
        'Tipo: clinic',
        'Onde: Cidade de Teste/SP',
        'Instagram: @clinica.de.teste',
        'E-mail para responder: clinica@exemplo.invalid',
      ],
    });
  });

  void it('o aviso completo leva bairro, CEP, o rotulo `Site` e o recado depois de uma linha vazia', async () => {
    const { servico, passos } = bancada();

    await servico.registrarInteresse({
      ...INTERESSE_BOM,
      neighborhood: 'Bairro de Teste',
      postal_code: '01001000',
      note: 'Atendemos de segunda a sabado.',
      public_contact: { kind: 'website', value: 'https://clinica.exemplo.invalid' },
    });

    const aviso = passos[1];
    assert.ok(aviso?.passo === 'avisar');
    assert.deepEqual(aviso.linhas, [
      'Negócio: Clinica de Teste',
      'Tipo: clinic',
      'Onde: Bairro de Teste, Cidade de Teste/SP (CEP 01001000)',
      'Site: https://clinica.exemplo.invalid',
      'E-mail para responder: clinica@exemplo.invalid',
      '',
      'Recado: Atendemos de segunda a sabado.',
    ]);
  });

  void it('o nome e o recado passam pela conferencia de texto de usuario, com os tetos do contrato', async () => {
    const { servico, textos } = bancada();

    await servico.registrarInteresse({ ...INTERESSE_BOM, note: ' Recado de teste. ' });

    assert.deepEqual(
      textos,
      [
        { campo: 'display_name', valor: 'Clinica de Teste', minimo: 2, maximo: 120 },
        { campo: 'note', valor: 'Recado de teste.', minimo: 2, maximo: 280 },
      ],
      'REPROVA: o nome ou o recado nao passou pela conferencia que recusa contato e ' +
        'pagamento em texto livre, ou passou com outro teto, ou sem o aparo.',
    );
  });

  void it('sem recado, a conferencia do recado nao roda (e nao recusa o que nao veio)', async () => {
    const { servico, textos, passos } = bancada({ recusarTexto: ['note'] });

    await servico.registrarInteresse(INTERESSE_BOM);

    assert.deepEqual(
      textos.map((t) => t.campo),
      ['display_name'],
    );
    assert.equal(passos.length, 2);
  });

  void it('a recusa da conferencia de texto vira recusa do pedido, sem gravar e sem avisar', async () => {
    const { servico, passos } = bancada({ recusarTexto: ['display_name', 'note'] });

    const erros = await recusa(servico.registrarInteresse({ ...INTERESSE_BOM, note: 'Recado de teste.' }));

    assert.deepEqual(erros, [
      { field: 'display_name', code: 'contact_or_payment_detected' },
      { field: 'note', code: 'contact_or_payment_detected' },
    ]);
    assert.deepEqual(passos, []);
  });

  void it('palavra da lista de moderacao reprova no nome e no recado', async () => {
    assert.notEqual(PALAVRA_RECUSADA, '', 'a lista de moderacao veio vazia; este caso nao mediria nada');
    const { servico, passos } = bancada();

    const erros = await recusa(
      servico.registrarInteresse({
        ...INTERESSE_BOM,
        display_name: `Clinica ${PALAVRA_RECUSADA}`,
        note: `Recado ${PALAVRA_RECUSADA}`,
      }),
    );

    assert.deepEqual(erros, [
      { field: 'display_name', code: CODIGO_DA_MODERACAO },
      { field: 'note', code: CODIGO_DA_MODERACAO },
    ]);
    assert.deepEqual(passos, []);
  });

  void it('cidade e bairro: o piso e conferido sobre o aparado, e o teto e 80 nos dois lados', async () => {
    const curtos = bancada();
    assert.deepEqual(
      await recusa(curtos.servico.registrarInteresse({ ...INTERESSE_BOM, city: ' a ', neighborhood: ' b ' })),
      [
        { field: 'city', code: 'too_short' },
        { field: 'neighborhood', code: 'too_short' },
      ],
    );

    const longos = bancada();
    assert.deepEqual(
      await recusa(
        longos.servico.registrarInteresse({
          ...INTERESSE_BOM,
          city: 'c'.repeat(81),
          neighborhood: 'd'.repeat(81),
        }),
      ),
      [
        { field: 'city', code: 'too_long' },
        { field: 'neighborhood', code: 'too_long' },
      ],
    );

    const noTeto = bancada();
    await noTeto.servico.registrarInteresse({
      ...INTERESSE_BOM,
      city: 'c'.repeat(80),
      neighborhood: 'd'.repeat(80),
    });
    assert.equal(noTeto.passos.length, 2, 'REPROVA: 80 caracteres exatos foram recusados.');
  });

  void it('Instagram: sem @ na frente, ou com handle que nao e handle, reprova', async () => {
    const { servico, passos } = bancada();

    for (const value of ['clinica.de.teste', '@clinica de teste', '@clinica/de/teste']) {
      assert.deepEqual(
        await recusa(servico.registrarInteresse({ ...INTERESSE_BOM, public_contact: { kind: 'instagram', value } })),
        [{ field: 'public_contact.value', code: 'public_contact_instagram_invalid' }],
        `REPROVA: \`${value}\` foi aceito como perfil do Instagram.`,
      );
    }
    assert.deepEqual(passos, []);
  });

  void it('site: `http://` reprova pelo codigo do campo, e `https://` publico passa', async () => {
    const { servico, passos } = bancada();

    assert.deepEqual(
      await recusa(
        servico.registrarInteresse({
          ...INTERESSE_BOM,
          public_contact: { kind: 'website', value: 'http://clinica.exemplo.invalid' },
        }),
      ),
      [{ field: 'public_contact.value', code: 'public_contact_not_https' }],
    );
    assert.deepEqual(passos, []);

    await servico.registrarInteresse({
      ...INTERESSE_BOM,
      public_contact: { kind: 'website', value: 'https://clinica.exemplo.invalid' },
    });
    assert.equal(passos.length, 2);
  });

  void it('contato do negocio: o piso de 3 e o teto de 120 valem ANTES da conferencia do tipo', async () => {
    const { servico } = bancada();

    assert.deepEqual(
      await recusa(
        servico.registrarInteresse({ ...INTERESSE_BOM, public_contact: { kind: 'instagram', value: ' @a ' } }),
      ),
      [{ field: 'public_contact.value', code: 'too_short' }],
    );
    assert.deepEqual(
      await recusa(
        servico.registrarInteresse({
          ...INTERESSE_BOM,
          public_contact: { kind: 'website', value: `https://exemplo.invalid/${'a'.repeat(98)}` },
        }),
      ),
      [{ field: 'public_contact.value', code: 'too_long' }],
    );
  });

  void it('e-mail de contato invalido reprova em `contact_email`, junto com os outros erros', async () => {
    const { servico, passos } = bancada();

    const erros = await recusa(
      servico.registrarInteresse({ ...INTERESSE_BOM, city: 'a', contact_email: 'sem-arroba' }),
    );

    assert.deepEqual(erros, [
      { field: 'city', code: 'too_short' },
      { field: 'contact_email', code: 'email_invalid' },
    ]);
    assert.deepEqual(passos, []);
  });

  void it('pedido que NAO gravou nao avisa, e a falha da gravacao sobe', async () => {
    const { servico, passos } = bancada({ gravacaoFalha: new Error('banco fora do ar') });

    await assert.rejects(servico.registrarInteresse(INTERESSE_BOM), /banco fora do ar/);

    assert.deepEqual(passos, []);
  });
});

/**
 * A REGUA E O CARACTERE, como no contrato e no banco.
 *
 * O contrato conta `minLength`/`maxLength` em caracteres e o `CHECK` do banco
 * usa `char_length`. O servico media `valor.length`, que conta unidades UTF-16:
 * um emoji vale duas. Medido por HTTP em 13/12/2026, antes do conserto:
 *
 * - `name: " \u{1F600} "` respondia `500` (o aparo deixa UM caractere, que
 *   valia 2 no servico e 1 no `CHECK site_contact_messages_nome_tamanho`), e o
 *   mesmo em `message`, `city` e `neighborhood`;
 * - um nome de 120 emojis, que o contrato aceita, era recusado com `too_long`.
 *
 * Cada caso daqui reprova com `valor.length` de volta em `erroDeTamanho`.
 */
void describe('a regua dos formularios do site e o CARACTERE, e nao a unidade UTF-16', () => {
  /** Um caractere fora do plano basico: UM para o contrato e o banco, DOIS em `.length`. */
  const EMOJI = '\u{1F600}';

  void it('a premissa: o emoji e um caractere e duas unidades', () => {
    assert.equal(EMOJI.length, 2);
    assert.equal([...EMOJI].length, 1);
  });

  void it('PISO do contato: um emoji entre espacos reprova em `name` e em `message`, sem gravar', async () => {
    const { servico, passos } = bancada();

    assert.deepEqual(
      await recusa(servico.registrarContato({ ...CONTATO_BOM, name: ` ${EMOJI} ` })),
      [{ field: 'name', code: 'too_short' }],
      'REPROVA: um nome de UM caractere passou pelo piso de 2. O `CHECK` do banco ' +
        'conta caracteres e recusa a linha, e quem preencheu recebe 500.',
    );
    assert.deepEqual(await recusa(servico.registrarContato({ ...CONTATO_BOM, message: ` ${EMOJI} ` })), [
      { field: 'message', code: 'too_short' },
    ]);
    assert.deepEqual(passos, [], 'REPROVA: o corpo recusado chegou a gravacao ou ao aviso.');
  });

  void it('CONTRAPESO do piso: dois emojis sao dois caracteres, e passam', async () => {
    const { servico, passos } = bancada();

    await servico.registrarContato({ ...CONTATO_BOM, name: ` ${EMOJI}${EMOJI} `, message: `${EMOJI}${EMOJI}` });

    const gravado = passos[0];
    assert.ok(gravado?.passo === 'gravar-contato');
    assert.equal(gravado.contato.nome, `${EMOJI}${EMOJI}`);
    assert.equal(gravado.contato.mensagem, `${EMOJI}${EMOJI}`);
  });

  void it('TETO do contato: 120 emojis no nome e 4000 na mensagem passam, e chegam inteiros', async () => {
    const { servico, passos } = bancada();
    const nome = EMOJI.repeat(120);
    const mensagem = EMOJI.repeat(4000);

    await servico.registrarContato({ ...CONTATO_BOM, name: nome, message: mensagem });

    const gravado = passos[0];
    assert.ok(
      gravado?.passo === 'gravar-contato',
      'REPROVA: 120 caracteres de nome ou 4000 de mensagem foram recusados. O ' +
        'contrato e o banco aceitam; contar unidades UTF-16 dobra o emoji.',
    );
    assert.equal(gravado.contato.nome, nome);
    assert.equal(gravado.contato.mensagem, mensagem);
  });

  void it('TETO do contato, do outro lado: 121 emojis no nome e 4001 na mensagem reprovam', async () => {
    const { servico, passos } = bancada();

    assert.deepEqual(
      await recusa(
        servico.registrarContato({ ...CONTATO_BOM, name: EMOJI.repeat(121), message: EMOJI.repeat(4001) }),
      ),
      [
        { field: 'name', code: 'too_long' },
        { field: 'message', code: 'too_long' },
      ],
    );
    assert.deepEqual(passos, []);
  });

  void it('E-MAIL: o teto de 254 e em caracteres, nos dois lados', async () => {
    const noTeto = `${EMOJI.repeat(238)}@exemplo.invalid`;
    assert.equal([...noTeto].length, 254);

    const aceito = bancada();
    await aceito.servico.registrarContato({ ...CONTATO_BOM, email: noTeto });
    const gravado = aceito.passos[0];
    assert.ok(
      gravado?.passo === 'gravar-contato',
      'REPROVA: um e-mail de 254 caracteres foi recusado pelo tamanho. O `CHECK` do ' +
        'banco (`char_length(email) BETWEEN 3 AND 254`) o aceita.',
    );
    assert.equal(gravado.contato.email, noTeto);

    const recusado = bancada();
    assert.deepEqual(
      await recusa(recusado.servico.registrarContato({ ...CONTATO_BOM, email: `${EMOJI}${noTeto}` })),
      [{ field: 'email', code: 'email_invalid' }],
    );
  });

  void it('PISO do pedido: um emoji entre espacos reprova em `city` e em `neighborhood`', async () => {
    const { servico, passos } = bancada();

    assert.deepEqual(
      await recusa(
        servico.registrarInteresse({ ...INTERESSE_BOM, city: ` ${EMOJI} `, neighborhood: ` ${EMOJI} ` }),
      ),
      [
        { field: 'city', code: 'too_short' },
        { field: 'neighborhood', code: 'too_short' },
      ],
      'REPROVA: cidade ou bairro de UM caractere passou pelo piso de 2. Os `CHECK` ' +
        '`site_establishment_interest_cidade_tamanho` e `..._bairro_tamanho` recusam.',
    );
    assert.deepEqual(passos, []);
  });

  void it('TETO do pedido: 80 emojis em cidade e bairro passam; 81 reprovam', async () => {
    const noTeto = bancada();
    await noTeto.servico.registrarInteresse({
      ...INTERESSE_BOM,
      city: EMOJI.repeat(80),
      neighborhood: EMOJI.repeat(80),
    });
    const gravado = noTeto.passos[0];
    assert.ok(gravado?.passo === 'gravar-interesse', 'REPROVA: 80 caracteres de cidade ou bairro foram recusados.');
    assert.equal(gravado.interesse.cidade, EMOJI.repeat(80));
    assert.equal(gravado.interesse.bairro, EMOJI.repeat(80));

    const acima = bancada();
    assert.deepEqual(
      await recusa(
        acima.servico.registrarInteresse({
          ...INTERESSE_BOM,
          city: EMOJI.repeat(81),
          neighborhood: EMOJI.repeat(81),
        }),
      ),
      [
        { field: 'city', code: 'too_long' },
        { field: 'neighborhood', code: 'too_long' },
      ],
    );
  });

  void it('CONTATO DO NEGOCIO, piso de 3: `@` mais um emoji sao dois caracteres, e reprovam pelo tamanho', async () => {
    const { servico } = bancada();

    assert.deepEqual(
      await recusa(
        servico.registrarInteresse({
          ...INTERESSE_BOM,
          public_contact: { kind: 'instagram', value: ` @${EMOJI} ` },
        }),
      ),
      [{ field: 'public_contact.value', code: 'too_short' }],
    );
  });

  void it('CONTATO DO NEGOCIO, teto de 120: um site de 120 caracteres com emoji passa; 121 reprova', async () => {
    const site = `https://exemplo.invalid/${EMOJI.repeat(96)}`;
    assert.equal([...site].length, 120);

    const noTeto = bancada();
    await noTeto.servico.registrarInteresse({
      ...INTERESSE_BOM,
      public_contact: { kind: 'website', value: site },
    });
    const gravado = noTeto.passos[0];
    assert.ok(
      gravado?.passo === 'gravar-interesse',
      'REPROVA: um endereco de 120 caracteres foi recusado. O contrato e o `CHECK` ' +
        '`site_establishment_interest_contato_tamanho` o aceitam.',
    );
    assert.equal(gravado.interesse.contatoValor, site);

    const acima = bancada();
    assert.deepEqual(
      await recusa(
        acima.servico.registrarInteresse({
          ...INTERESSE_BOM,
          public_contact: { kind: 'website', value: `${site}${EMOJI}` },
        }),
      ),
      [{ field: 'public_contact.value', code: 'too_long' }],
    );
  });
});

/**
 * O duble do provedor, com a regra do adaptador de verdade
 * (`recaptcha-enterprise.ts`): so ha nota para o token conhecido, colhido na
 * acao e no host certos. Fora disso, `undefined`, que e o que o adaptador
 * devolve para token invalido, de outra acao ou de outro host.
 */
function provedor(notas: Readonly<Record<string, { acao: string; host: string; nota: number }>>): VerificadorDeCaptcha {
  return {
    avaliar: (token, acao, host) => {
      const esperado = token === undefined ? undefined : notas[token];
      if (esperado === undefined || esperado.acao !== acao || esperado.host !== host) return Promise.resolve(undefined);
      return Promise.resolve(esperado.nota);
    },
  };
}

const NOTAS = {
  'token-do-contato': { acao: ACAO_DO_CAPTCHA_DO_CONTATO, host: HOST_DO_SITE, nota: 0.9 },
  'token-do-interesse': { acao: ACAO_DO_CAPTCHA_DO_INTERESSE, host: HOST_DO_SITE, nota: 0.9 },
  'token-de-nota-baixa': { acao: ACAO_DO_CAPTCHA_DO_CONTATO, host: HOST_DO_SITE, nota: 0.3 },
  'token-de-nota-baixa-do-interesse': { acao: ACAO_DO_CAPTCHA_DO_INTERESSE, host: HOST_DO_SITE, nota: 0.3 },
  'token-no-limiar': { acao: ACAO_DO_CAPTCHA_DO_CONTATO, host: HOST_DO_SITE, nota: 0.5 },
  'token-de-outro-host': { acao: ACAO_DO_CAPTCHA_DO_CONTATO, host: 'admin.exemplo.invalid', nota: 0.9 },
  'token-do-painel': { acao: 'admin_login', host: HOST_DO_SITE, nota: 0.9 },
} as const;

/** A recusa do desafio. Reprova se o pedido foi aceito ou recusado por outro motivo. */
async function recusaDoDesafio(promessa: Promise<unknown>): Promise<void> {
  const erro = await promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
  assert.ok(erro instanceof AppError, 'REPROVA: o pedido sem pessoa confirmada foi aceito.');
  assert.equal(erro.problemType, 'captcha-rejected');
  assert.equal(erro.status, 403);
}

void describe('o desafio anti-robo dos dois formularios (ADR-0034 emenda 1)', () => {
  void it('token bom da acao e do host certos grava, e o verificador recebe a acao e o host', async () => {
    const contato = bancada({ verificador: provedor(NOTAS) });
    await contato.servico.registrarContato(CONTATO_BOM, 'token-do-contato');
    assert.equal(contato.passos[0]?.passo, 'gravar-contato');
    assert.deepEqual(contato.avaliacoes, [
      { token: 'token-do-contato', acao: 'site_contact', host: HOST_DO_SITE },
    ]);

    const interesse = bancada({ verificador: provedor(NOTAS) });
    await interesse.servico.registrarInteresse(INTERESSE_BOM, 'token-do-interesse');
    assert.equal(interesse.passos[0]?.passo, 'gravar-interesse');
    assert.deepEqual(interesse.avaliacoes, [
      { token: 'token-do-interesse', acao: 'site_establishment_interest', host: HOST_DO_SITE },
    ]);
  });

  void it('CONTRAPESO do limiar: nota 0,5 exata passa', async () => {
    const { servico, passos } = bancada({ verificador: provedor(NOTAS) });
    await servico.registrarContato(CONTATO_BOM, 'token-no-limiar');
    assert.equal(passos[0]?.passo, 'gravar-contato');
  });

  void it('faltando, invalido, de outra acao, de outro host ou de nota baixa: 403, nada gravado, nada avisado', async () => {
    const casos: [string, string | undefined][] = [
      ['token ausente', undefined],
      ['token vazio', ''],
      ['token que o provedor nao conhece', 'token-inventado'],
      ['token colhido no OUTRO formulario', 'token-do-interesse'],
      ['token colhido no login do painel', 'token-do-painel'],
      ['token colhido em outro host', 'token-de-outro-host'],
      ['nota abaixo de 0,5', 'token-de-nota-baixa'],
    ];
    for (const [nome, token] of casos) {
      const { servico, passos, textos, recusas } = bancada({ verificador: provedor(NOTAS) });
      await recusaDoDesafio(servico.registrarContato(CONTATO_BOM, token));
      assert.deepEqual(passos, [], `REPROVA (${nome}): o recado foi gravado ou avisado sem pessoa confirmada`);
      assert.deepEqual(textos, [], `REPROVA (${nome}): o campo foi conferido antes do desafio`);
      assert.equal(recusas.length, 1, `REPROVA (${nome}): a recusa nao foi registrada no log`);
    }
  });

  void it('no formulario de estabelecimento, as mesmas recusas, e o token do contato nao vale ali', async () => {
    const casos: [string, string | undefined][] = [
      ['token ausente', undefined],
      ['token que o provedor nao conhece', 'token-inventado'],
      ['token colhido no formulario de CONTATO', 'token-do-contato'],
      ['token colhido no login do painel', 'token-do-painel'],
      ['token colhido em outro host', 'token-de-outro-host'],
      ['nota abaixo de 0,5', 'token-de-nota-baixa-do-interesse'],
    ];
    for (const [nome, token] of casos) {
      const { servico, passos, textos } = bancada({ verificador: provedor(NOTAS) });
      await recusaDoDesafio(servico.registrarInteresse(INTERESSE_BOM, token));
      assert.deepEqual(passos, [], `REPROVA (${nome}): o pedido de estabelecimento foi gravado sem pessoa confirmada`);
      assert.deepEqual(textos, [], `REPROVA (${nome}): o campo foi conferido antes do desafio`);
    }
  });

  void it('a recusa vai ao log com o formulario e a nota, e nada do que a pessoa escreveu', async () => {
    const { servico, recusas } = bancada({ verificador: provedor(NOTAS) });
    await recusaDoDesafio(servico.registrarContato(CONTATO_BOM, 'token-de-nota-baixa'));
    assert.deepEqual(recusas, [{ formulario: 'contato', nota: 0.3 }]);
  });
});
