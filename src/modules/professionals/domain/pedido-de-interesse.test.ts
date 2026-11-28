import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  resolverConsentimentoDoPedido,
  textoDoConsentimentoDoPedido,
  VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO,
} from './consentimento-do-pedido-de-interesse.js';
import type { ProblemFieldError } from '../../../shared/http/problem.js';
import { comoData } from '../../../shared/time/clock.js';
import type { Instant } from '../../../shared/types/brands.js';
import type { ConferenciasDeTexto } from '../ports/conferencias-de-texto.js';
import {
  errosDoPedidoDeInteresse,
  projetarReciboDoPedido,
  projetarVagasDeImagem,
  TETO_DE_ATIVIDADES,
  type CorpoDoPedidoDeInteresse,
} from './pedido-de-interesse.js';

/**
 * O DUBLE da porta de conferencias de texto, no mesmo arranjo de
 * `sugestao-do-diretorio.test.ts`.
 *
 * **Duble e nao a implementacao de verdade, e isso e a arquitetura e nao
 * preguica:** `errosDeTextoDeUsuario` mora em `network/domain`, e modulo so
 * conversa com modulo por PORTA. A primeira versao deste arquivo importava
 * daquele modulo direto e o `eslint` reprovou, com razao.
 *
 * O que este arquivo mede, portanto, sao as regras do PEDIDO: atividades,
 * consentimento, telefone, UF, CEP, e-mail e site. O detector de D59 e a
 * moderacao tem os testes deles, onde eles moram, e repeti-los aqui mediria o
 * duble em vez da regra.
 */
function conferenciasDobradas(
  opcoes: { readonly recusar?: readonly string[] } = {},
): ConferenciasDeTexto {
  return {
    errosDeTextoDeUsuario: (campo, valor, minimo, maximo): ProblemFieldError[] => {
      const texto = valor.trim();
      if ((opcoes.recusar ?? []).includes(campo)) {
        return [{ field: campo, code: 'contact_or_payment_detected' }];
      }
      // O TAMANHO e conferido de verdade: ele e o limite que o contrato declara,
      // e e o unico pedaco desta porta que o pedido depende de ver funcionando.
      if (texto.length < minimo || texto.length > maximo) {
        return [{ field: campo, code: texto.length < minimo ? 'minimum' : 'maximum' }];
      }
      return [];
    },
    handleDoInstagram: (): string | null => null,
  };
}

const conferencias = conferenciasDobradas();

function corpoValido(extra: Partial<CorpoDoPedidoDeInteresse> = {}): CorpoDoPedidoDeInteresse {
  return {
    display_name: 'Clinica do Bairro',
    kinds: ['clinic'],
    city: 'Sao Paulo',
    state: 'SP',
    phone_e164: '+5511999999999',
    submitter: { name: 'Quem Pediu', email: 'pessoa@exemplo.invalid' },
    consent: { accepted: true, consent_version: VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO },
    ...extra,
  };
}

function campos(corpo: CorpoDoPedidoDeInteresse): string[] {
  return errosDoPedidoDeInteresse(corpo, conferencias).map((e) => e.field);
}

void describe('o corpo valido passa, e o teto de atividades e o tamanho da lista', () => {
  void it('o corpo minimo nao tem erro nenhum', () => {
    assert.deepEqual(errosDoPedidoDeInteresse(corpoValido(), conferencias), []);
  });

  /**
   * O teto E o tamanho da lista fechada, e nao um numero redondo: deixa-lo
   * abaixo recusaria um estabelecimento que legitimamente faz todas as
   * atividades, com a recusa vindo do TETO e nao do vocabulario.
   */
  void it('as DEZ atividades juntas passam, e o teto acompanha a lista', () => {
    assert.equal(TETO_DE_ATIVIDADES, 10);
    const todas = corpoValido({
      kinds: [
        'vet',
        'groomer',
        'walker',
        'sitter',
        'trainer',
        'clinic',
        'store',
        'hospital',
        'boarding',
        'daycare',
      ],
    });
    assert.deepEqual(errosDoPedidoDeInteresse(todas, conferencias), []);
  });

  void it('atividade repetida recusa com `duplicate_kind`', () => {
    const erros = errosDoPedidoDeInteresse(
      corpoValido({ kinds: ['clinic', 'clinic'] }),
      conferencias,
    );
    assert.deepEqual(
      erros.map((e) => e.code),
      ['duplicate_kind'],
      'o `CHECK` do banco NAO alcanca unicidade de item, entao este e o unico lugar que a cobra',
    );
  });

  void it('lista vazia recusa, e `<@` sozinho a aceitaria', () => {
    assert.deepEqual(campos(corpoValido({ kinds: [] })), ['kinds']);
  });
});

void describe('o CONSENTIMENTO: versao conhecida ou nada', () => {
  /**
   * DESLIGAMENTO: tire a conferencia de `consent_version` de
   * `errosDoPedidoDeInteresse` e este caso fica vermelho. Sem ela, gravar
   * "consentiu" sem saber o que a pessoa leu passaria.
   */
  void it('versao desconhecida recusa, e a mensagem diz o que fazer', () => {
    const erros = errosDoPedidoDeInteresse(
      corpoValido({ consent: { accepted: true, consent_version: '1999-01-01' } }),
      conferencias,
    );
    assert.deepEqual(
      erros.map((e) => e.code),
      ['unknown_consent_version'],
    );
    assert.match(erros[0]?.message ?? '', /Recarregue/);
  });

  void it('a versao atual resolve para o texto que o SERVIDOR publica', () => {
    const resolvido = resolverConsentimentoDoPedido(VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO);
    assert.ok(resolvido);
    assert.equal(resolvido.versao, VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO);
    assert.ok(resolvido.texto.length > 100, 'o texto do consentimento ficou curto demais');
  });

  void it('versao com espaco em volta resolve igual, e versao vazia nao', () => {
    assert.ok(textoDoConsentimentoDoPedido(` ${VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO} `));
    assert.equal(textoDoConsentimentoDoPedido('   '), undefined);
    assert.equal(textoDoConsentimentoDoPedido('x'.repeat(21)), undefined);
  });

  /**
   * O TEXTO DIZ AS QUATRO COISAS que fazem este consentimento existir. Caso de
   * conteudo e nao de forma: um texto que perdesse uma delas continuaria
   * resolvendo e deixaria de ser informado.
   */
  void it('o texto nomeia o que pode ser exibido, e como pedir a saida', () => {
    const texto = textoDoConsentimentoDoPedido(VERSAO_ATUAL_DO_CONSENTIMENTO_DO_PEDIDO) ?? '';
    for (const pedaco of ['logotipo', 'telefone', 'site', 'imagens', 'oi@bichu.app']) {
      assert.ok(texto.includes(pedaco), `o texto do consentimento nao cita \`${pedaco}\``);
    }
  });

  /**
   * A TELA E O SERVIDOR DIZEM A MESMA COISA, byte a byte, e **quem mede isso nao
   * e este arquivo**.
   *
   * Sao dois literais em dois projetos, porque sao dois conteineres: a imagem do
   * site nao carrega `src/` e a imagem da API nao carrega `web/`. Comparar os
   * dois exige LER DISCO, e teste de `domain/` nao conhece sistema de arquivos
   * (`eslint` reprova `node:fs` aqui, e com razao: a pureza do dominio e a regra
   * que impede a regra de negocio de depender de onde o arquivo mora).
   *
   * A medicao vive onde ela pode viver, e e portao:
   * `infra/verificacao/verificar-texto-do-consentimento.mjs` cobre os DOIS
   * consentimentos desde 28/11/2026, confere o conteudo exigido de cada um, e tem
   * isca que reprova texto medido contra a lista do OUTRO consentimento.
   *
   * O que FICA aqui e o que o dominio pode afirmar sozinho: que a versao atual
   * resolve, e que o texto dela diz as quatro coisas (os casos acima).
   */
});

void describe('os campos que a publicacao cobra, e os formatos', () => {
  void it('telefone fora de E.164 recusa', () => {
    assert.deepEqual(campos(corpoValido({ phone_e164: '11999999999' })), ['phone_e164']);
  });

  void it('UF com uma letra ou com tres recusa', () => {
    assert.deepEqual(campos(corpoValido({ state: 'S' })), ['state']);
    assert.deepEqual(campos(corpoValido({ state: 'SPX' })), ['state']);
  });

  void it('CEP com mascara recusa, e oito digitos passam', () => {
    assert.deepEqual(campos(corpoValido({ postal_code: '01310-100' })), ['postal_code']);
    assert.deepEqual(campos(corpoValido({ postal_code: '01310100' })), []);
  });

  void it('e-mail sem arroba, ou sem dominio, recusa', () => {
    for (const email of ['pessoa', 'pessoa@', '@exemplo.invalid', 'a@b@c']) {
      assert.deepEqual(
        campos(corpoValido({ submitter: { name: 'Quem Pediu', email } })),
        ['submitter.email'],
        `o e-mail \`${email}\` passou`,
      );
    }
  });

  void it('site sem https recusa, com a frase que ensina', () => {
    const erros = errosDoPedidoDeInteresse(
      corpoValido({ site_url: 'exemplo.invalid' }),
      conferencias,
    );
    assert.equal(erros.length, 1);
    assert.equal(erros[0]?.field, 'site_url');
  });

  /**
   * TODOS OS ERROS DE UMA VEZ, e nao um por rodada: o formulario publico mostra
   * um resumo no topo com a contagem, e ele precisa da lista inteira.
   */
  void it('tres campos errados devolvem tres erros, juntos', () => {
    const erros = campos(
      corpoValido({ phone_e164: 'nao', state: 'X', postal_code: '123' }),
    );
    assert.deepEqual(new Set(erros), new Set(['phone_e164', 'state', 'postal_code']));
  });
});

void describe('o recibo e as vagas de imagem', () => {
  void it('o recibo leva a credencial e o numero, e nao o que foi enviado', () => {
    /**
     * `comoData(Date.UTC(...))` e nao `new Date(...)`: a pureza do dominio proibe
     * CONSTRUIR data aqui, e `Date.UTC` e aritmetica de calendario, nao leitura
     * do relogio. Mesmo arranjo dos outros testes de dominio deste modulo.
     */
    const recibo = projetarReciboDoPedido({
      ref: 'AAAAAAAAAAAAAAAAAAAAAA',
      token: 'credencial-opaca',
      tokenExpiraEm: comoData(Date.UTC(2026, 10, 28, 12, 0, 0) as Instant),
      createdAt: comoData(Date.UTC(2026, 10, 28, 10, 0, 0) as Instant),
    });
    assert.deepEqual(recibo, {
      reference: 'AAAAAAAAAAAAAAAAAAAAAA',
      interest_token: 'credencial-opaca',
      interest_token_expires_at: '2026-11-28T12:00:00.000Z',
      state: 'pending',
      created_at: '2026-11-28T10:00:00.000Z',
    });
    assert.ok(
      !Object.keys(recibo).includes('display_name'),
      'o recibo devolveu o que foi enviado, e isso faria a tela parecer publicacao',
    );
  });

  /**
   * A projecao NUNCA devolve URL, nem quando a derivada ficar pronta: nada do
   * pedido aparece antes de a equipe aprovar.
   */
  void it('as vagas saem como `absent` ou `processing`, e nunca como endereco', () => {
    assert.deepEqual(projetarVagasDeImagem({ logoImageId: null, photoImageId: null }), {
      logo: 'absent',
      photo: 'absent',
    });
    const comLogo = projetarVagasDeImagem({ logoImageId: 'uma-imagem', photoImageId: null });
    assert.deepEqual(comLogo, { logo: 'processing', photo: 'absent' });
    assert.ok(
      !JSON.stringify(comLogo).includes('uma-imagem'),
      'o identificador da imagem saiu na projecao',
    );
  });
});
