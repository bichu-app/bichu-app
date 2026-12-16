/**
 * OS QUATRO CAMPOS DE 16/12/2026 E O EIXO DE SERVICOS, NA REGUA DO FORMULARIO.
 *
 * O cliente escolheu a versao SIMPLES dos quatro e um EIXO SEPARADO para o
 * "leva e traz": quem ja e clinica, pet shop ou banho e tosa marca o que TAMBEM
 * oferece, e a lista de atividades nao muda.
 *
 * ## O QUE ESTE ARQUIVO GUARDA, E O QUE ELE DELIBERADAMENTE NAO GUARDA
 *
 * Ele guarda a REGUA LOCAL: o padrao de `Valores`, quando `validarEntrada`
 * recusa, e as tres funcoes que decidem o que vai no `PATCH`.
 *
 * **Ele NAO e o portao.** O portao e o servidor, e esta medido em
 * `tests/integration/canais-horario-especie-e-servicos-do-perto.test.ts`, contra
 * Postgres de verdade. O que esta regua faz e poupar a viagem a rede.
 *
 * ## AS ISCAS, provadas nos dois sentidos
 *
 * | o que se poe no codigo de producao | `fail` |
 * |---|---|
 * | `especiesMudaram` comparando SEQUENCIA e nao conjunto | 1 |
 * | `servicosMudaram` comparando SEQUENCIA e nao conjunto | 1 |
 * | `servicosOferecidos` devolvendo so o mapa conhecido | 1 |
 * | a recusa de WhatsApp sem telefone fora de `validarEntrada` | 1 |
 * | `VAZIO.telefoneEhWhatsapp: true` | 1 |
 *
 * A terceira linha e a que merece nota, porque o desfecho dela e PERDA DE DADO:
 * um servico que o servidor ganhou e o painel ainda nao conhece ficaria
 * invisivel no formulario, e como a lista que vai no `PATCH` SUBSTITUI a que
 * esta gravada, o primeiro salvamento o apagaria em silencio.
 */
import { describe, expect, it } from 'vitest';

import {
  ESPECIES,
  LIMITE_DO_HORARIO,
  ORDEM_DAS_ESPECIES,
  ORDEM_DOS_SERVICOS,
  SERVICOS,
  servicosMudaram,
  servicosOferecidos,
} from '../../src/diretorio/dominio.ts';
import {
  especiesMudaram,
  validarEntrada,
  VAZIO,
  type Valores,
} from '../../src/diretorio/FormularioDaEntrada.tsx';

/** Um cadastro valido, **a partir de `VAZIO` do codigo de producao**. */
function cadastro(extra: Partial<Valores> = {}): Valores {
  return {
    ...VAZIO,
    nome: 'Clínica de Teste',
    slug: 'clinica-de-teste',
    atividades: ['clinic'],
    cidade: 'São Paulo',
    uf: 'SP',
    telefone: '(11) 3061-2200',
    ...extra,
  };
}

describe('o formulário em branco', () => {
  it('nasce sem marca de WhatsApp, sem horário, sem Instagram e sem etiqueta', () => {
    expect(VAZIO.telefoneEhWhatsapp).toBe(false);
    expect(VAZIO.horario).toBe('');
    expect(VAZIO.instagram).toBe('');
    expect(VAZIO.especies).toEqual([]);
    expect(VAZIO.servicos).toEqual([]);
  });
});

describe('a régua do WhatsApp', () => {
  /**
   * ISCA: MARCAR WHATSAPP SEM TELEFONE E RECUSADO NA TELA.
   *
   * O servidor tambem recusa, e o banco tem o `CHECK` embaixo. Aqui a recusa
   * existe para o operador ver o problema no campo, e nao num erro de rede.
   */
  it('recusa a marca quando não há telefone', () => {
    const erros = validarEntrada(cadastro({ telefone: '', telefoneEhWhatsapp: true }));
    expect(erros['e-whatsapp']).toBeTruthy();
  });

  it('aceita a marca com telefone preenchido', () => {
    const erros = validarEntrada(cadastro({ telefoneEhWhatsapp: true }));
    expect(erros['e-whatsapp']).toBeUndefined();
  });
});

describe('a régua do horário', () => {
  it('aceita vazio e aceita uma linha', () => {
    expect(validarEntrada(cadastro({ horario: '' }))['e-horario']).toBeUndefined();
    expect(
      validarEntrada(cadastro({ horario: 'Seg a Sex, 8h às 18h' }))['e-horario'],
    ).toBeUndefined();
  });

  it('recusa acima do teto, que é o mesmo do contrato e do CHECK', () => {
    const erros = validarEntrada(cadastro({ horario: 'a'.repeat(LIMITE_DO_HORARIO + 1) }));
    expect(erros['e-horario']).toBeTruthy();
  });
});

describe('a régua do Instagram', () => {
  /** A regra do cliente de 17/10: todo campo de link e link COMPLETO. */
  it('recusa @perfil e aceita o endereço completo', () => {
    expect(validarEntrada(cadastro({ instagram: '@clinica.exemplo' }))['e-instagram']).toBeTruthy();
    expect(
      validarEntrada(cadastro({ instagram: 'https://instagram.com/clinica.exemplo' }))[
        'e-instagram'
      ],
    ).toBeUndefined();
  });

  it('recusa link de outro host', () => {
    expect(
      validarEntrada(cadastro({ instagram: 'https://exemplo.invalid/clinica' }))['e-instagram'],
    ).toBeTruthy();
  });
});

describe('as espécies atendidas', () => {
  it('oferece as três do vocabulário, e nenhuma a mais', () => {
    expect([...ORDEM_DAS_ESPECIES]).toEqual(['dog', 'cat', 'other']);
    expect(Object.keys(ESPECIES).sort()).toEqual(['cat', 'dog', 'other']);
  });

  /**
   * ISCA: CONJUNTO E NAO SEQUENCIA.
   *
   * A ordem do seletor nao e informacao. Compara-la mandaria `species` num
   * `PATCH` que nao mudou etiqueta nenhuma, e cada `PATCH` a mais e uma linha a
   * mais na trilha de auditoria dizendo que algo mudou quando nada mudou.
   */
  it('não acusa mudança quando só a ordem difere', () => {
    expect(especiesMudaram(['dog', 'cat'], ['cat', 'dog'])).toBe(false);
    expect(especiesMudaram(['dog'], ['cat', 'dog'])).toBe(true);
    expect(especiesMudaram([], ['dog'])).toBe(true);
  });
});

describe('o eixo de serviços', () => {
  it('nasce com `leva_e_traz`, e só com ele', () => {
    expect([...ORDEM_DOS_SERVICOS]).toEqual(['leva_e_traz']);
    expect(SERVICOS.leva_e_traz).toBe('Leva e traz');
  });

  it('não acusa mudança quando só a ordem difere', () => {
    expect(
      servicosMudaram(['leva_e_traz'], [{ code: 'leva_e_traz', label: 'Leva e traz' }]),
    ).toBe(false);
    expect(servicosMudaram([], [{ code: 'leva_e_traz', label: 'Leva e traz' }])).toBe(true);
  });

  /**
   * ISCA: O SERVICO QUE O PAINEL AINDA NAO CONHECE APARECE MARCADO.
   *
   * E o caso que faz o eixo crescer sem release do painel. Um servico novo no
   * vocabulario do servidor chega na resposta com `code` e `label`, e o seletor
   * o mostra a partir dali -- invisivel, ele seria apagado pelo primeiro
   * salvamento, porque a lista que vai SUBSTITUI a que fica.
   */
  it('oferece o serviço que só a resposta conhece, com o rótulo que ela trouxe', () => {
    const oferecidos = servicosOferecidos([
      { code: 'banho_a_domicilio', label: 'Banho a domicílio' },
    ]);
    expect(oferecidos.map((s) => s.code)).toEqual(['leva_e_traz', 'banho_a_domicilio']);
    expect(oferecidos[1]?.label).toBe('Banho a domicílio');
  });

  it('não duplica o serviço que o painel já conhece', () => {
    const oferecidos = servicosOferecidos([{ code: 'leva_e_traz', label: 'Leva e traz' }]);
    expect(oferecidos.map((s) => s.code)).toEqual(['leva_e_traz']);
  });
});
