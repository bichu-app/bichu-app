/**
 * A FILA DE RECADOS DO SITE NO PAINEL, com a porta em duble.
 *
 * O servico faz duas coisas e as duas tem caso: recorta pagina e limite antes
 * de eles chegarem ao banco, e carimba o atendimento com o relogio INJETADO.
 * Mesmo desenho, e mesmos casos, de `support/application/fila-de-ajuda-
 * service.test.ts`, mais os que so esta fila tem: o filtro por motivo e o
 * instante do atendimento.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { AtorAdministrativo } from '../../audit/ports/trilha-administrativa.js';
import { relogioParado } from '../../../shared/time/relogio-de-teste.js';
import type { Instant } from '../../../shared/types/brands.js';
import type {
  ContatoNaFila,
  InteresseNaFila,
  PaginaDeContatos,
  PaginaDeInteresses,
  RecadosDoSite,
} from '../ports/recados-do-site.js';
import { criarFilaDeRecadosService } from './fila-de-recados-service.js';

const AGORA = 1_796_000_000_000 as Instant;

const OPERADORA = {
  adminAccountId: '01a18900-0000-7000-8000-00000000ad77',
  ip: undefined,
  correlationId: 'correlacao-de-teste',
  sessao: 'aaaaaaaa',
} as unknown as AtorAdministrativo;

const CONTATO: ContatoNaFila = {
  ref: 'AAAAAAAAAAAAAAAAAAAAAA',
  motivo: 'other',
  nome: 'Pessoa de Teste',
  email: 'pessoa@exemplo.invalid',
  mensagem: 'Recado de teste.',
  criadoEm: AGORA,
};

const INTERESSE: InteresseNaFila = {
  ref: 'BBBBBBBBBBBBBBBBBBBBBB',
  nome: 'Negocio de Teste',
  atividade: 'vet',
  tipoDeEntidade: 'professional',
  cidade: 'Cidade de Teste',
  uf: 'SP',
  contatoTipo: 'instagram',
  contatoValor: '@negocio.de.teste',
  contatoEmail: 'negocio@exemplo.invalid',
  criadoEm: AGORA,
};

const PAGINA_DE_CONTATOS: PaginaDeContatos = { itens: [CONTATO], total: 7, abertas: 3 };
const PAGINA_DE_INTERESSES: PaginaDeInteresses = { itens: [INTERESSE], total: 5, abertas: 2 };

function bancada(achados: { contato?: ContatoNaFila; interesse?: InteresseNaFila } = {}) {
  const contatos: unknown[][] = [];
  const interesses: unknown[][] = [];
  const atendimentos: { qual: 'contato' | 'interesse'; ator: unknown; ref: string; agora: number }[] = [];

  const recados = {
    listarContatos: (...argumentos: unknown[]) => {
      contatos.push(argumentos);
      return Promise.resolve(PAGINA_DE_CONTATOS);
    },
    listarInteresses: (...argumentos: unknown[]) => {
      interesses.push(argumentos);
      return Promise.resolve(PAGINA_DE_INTERESSES);
    },
    marcarContatoAtendido: (ator: unknown, ref: string, agora: number) => {
      atendimentos.push({ qual: 'contato', ator, ref, agora });
      return Promise.resolve(achados.contato);
    },
    marcarInteresseAtendido: (ator: unknown, ref: string, agora: number) => {
      atendimentos.push({ qual: 'interesse', ator, ref, agora });
      return Promise.resolve(achados.interesse);
    },
  } as unknown as RecadosDoSite;

  return {
    contatos,
    interesses,
    atendimentos,
    servico: criarFilaDeRecadosService(recados, relogioParado(AGORA)),
  };
}

void describe('a fila de recados do site no painel', () => {
  void it('contatos: situacao, motivo, pagina e limite dentro do teto passam como vieram', async () => {
    const { contatos, servico } = bancada();

    const pagina = await servico.listarContatos('attended', 'privacy_data', 3, 50);

    assert.deepEqual(contatos, [['attended', 'privacy_data', 3, 50]]);
    assert.equal(pagina, PAGINA_DE_CONTATOS, 'REPROVA: a pagina devolvida nao e a da porta.');
  });

  void it('contatos: sem motivo, o filtro chega ausente e nao trocado por um padrao', async () => {
    const { contatos, servico } = bancada();

    await servico.listarContatos('open', undefined, 1, 10);

    assert.deepEqual(contatos, [['open', undefined, 1, 10]]);
  });

  void it('contatos: o limite acima do teto e recortado em 100', async () => {
    const { contatos, servico } = bancada();

    await servico.listarContatos('open', undefined, 1, 5000);

    assert.equal(
      contatos[0]?.[3],
      100,
      'REPROVA: um `limit` de 5000 chegou inteiro ao banco. O esquema do contrato so ' +
        'protege quem passa por ele; qualquer outro caminho pediria a tabela inteira ' +
        'numa consulta so, e ela tem nome e e-mail de quem escreveu.',
    );
  });

  void it('contatos: pagina abaixo de 1 vira 1, limite zero vira 1, e quebrado e truncado', async () => {
    const { contatos, servico } = bancada();

    await servico.listarContatos('open', undefined, 0, 0);
    await servico.listarContatos('open', undefined, -4, 10);
    await servico.listarContatos('open', undefined, 2.9, 10.7);

    assert.deepEqual(
      contatos.map((c) => [c[2], c[3]]),
      [
        [1, 1],
        [1, 10],
        [2, 10],
      ],
      'REPROVA: pagina ou limite fora da faixa chegou ao banco. O deslocamento e ' +
        '`(pagina - 1) * limite`: pagina 0 da `OFFSET` negativo, e numero quebrado e ' +
        'erro de sintaxe no Postgres. Os dois viram 500 por um numero consertavel.',
    );
  });

  void it('interesses: o mesmo recorte vale, e nao so na fila de contatos', async () => {
    const { interesses, servico } = bancada();

    const pagina = await servico.listarInteresses('attended', 3, 50);
    await servico.listarInteresses('open', 0, 5000);
    await servico.listarInteresses('open', 2.9, 0.2);

    assert.equal(pagina, PAGINA_DE_INTERESSES);
    assert.deepEqual(
      interesses,
      [
        ['attended', 3, 50],
        ['open', 1, 100],
        ['open', 2, 1],
      ],
      'REPROVA: a fila de interesses deixou passar pagina ou limite que a de contatos ' +
        'recorta. As duas filas leem dado pessoal e tem o mesmo teto.',
    );
  });

  void it('atender contato: carimba com o relogio INJETADO, e entrega ator e ref como vieram', async () => {
    const { atendimentos, servico } = bancada({ contato: CONTATO });

    const marcado = await servico.atenderContato(OPERADORA, CONTATO.ref);

    assert.deepEqual(atendimentos, [
      { qual: 'contato', ator: OPERADORA, ref: CONTATO.ref, agora: AGORA },
    ]);
    assert.equal(marcado, CONTATO);
  });

  void it('atender interesse: vai para a porta dos INTERESSES, com o mesmo carimbo', async () => {
    const { atendimentos, servico } = bancada({ interesse: INTERESSE });

    const marcado = await servico.atenderInteresse(OPERADORA, INTERESSE.ref);

    assert.deepEqual(
      atendimentos,
      [{ qual: 'interesse', ator: OPERADORA, ref: INTERESSE.ref, agora: AGORA }],
      'REPROVA: o atendimento de interesse foi para outra porta, ou com outro instante.',
    );
    assert.equal(marcado, INTERESSE);
  });

  void it('`ref` que a porta nao acha devolve `undefined`, para a rota responder 404', async () => {
    const { servico } = bancada();

    assert.equal(await servico.atenderContato(OPERADORA, 'ZZZZZZZZZZZZZZZZZZZZZZ'), undefined);
    assert.equal(await servico.atenderInteresse(OPERADORA, 'ZZZZZZZZZZZZZZZZZZZZZZ'), undefined);
  });
});
