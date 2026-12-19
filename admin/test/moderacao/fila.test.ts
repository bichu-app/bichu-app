/**
 * O vocabulario e as regras locais da fila de moderacao no painel.
 *
 * ## Por que o arquivo mora em `test/` e nao ao lado do codigo
 *
 * `vite.config.ts` declara `include: ['test/**\/*.test.{ts,tsx}']`, e so isso:
 * um `.test.ts` dentro de `src/` **nao e executado por `npm test`**. Ha dois
 * assim neste repositorio hoje (`src/diretorio/dominio.test.ts` e
 * `src/formato/telefone.test.ts`), e os dois estao verdes por nunca rodarem.
 * Esta isca foi escrita la primeiro, nao rodou, e foi movida -- o que serve de
 * aviso para a proxima.
 *
 * ## As iscas deste arquivo, e como cada uma seria desligada
 *
 * | o que mexer em `fila.ts` | reprova |
 * |---|---|
 * | fazer `conteudoDo` devolver `''` na conversa em vez da frase | 1 e 2 |
 * | fazer `conteudoDo` devolver o `content` sem olhar a origem | 1 (contrapeso) |
 * | fazer `repeticaoDe` mostrar um numero so | 3 |
 * | baixar `DENUNCIANTES_PARA_DESTAQUE` para 1 | 4 (contrapeso) |
 * | aceitar motivo de 2 simbolos em `erroDoMotivo` | 5 |
 * | trocar o teto de 500 por outro numero | 6 |
 */
import { describe, expect, it } from 'vitest';

import {
  DENUNCIANTES_PARA_DESTAQUE,
  LIMITE_DO_MOTIVO,
  MINIMO_DO_MOTIVO,
  ROTULO_DA_ORIGEM,
  ARTEFATOS,
  ROTULO_DO_ARTEFATO,
  artefatoDisponivel,
  conteudoDo,
  eInsistente,
  erroDoMotivo,
  notaDe,
  repeticaoDe,
  rotuloDoMotivo,
  type Item,
} from '../../src/moderacao/fila.ts';

function item(parcial: Partial<Item> = {}): Item {
  return {
    origin: 'review',
    target_ref: 'yjJwZ3hBc0RmR2hKa0xtTg',
    subject: 'Clinica Sao Jorge',
    content: 'texto da avaliacao',
    rating: 1,
    reason: 'offensive',
    reasons: ['offensive'],
    detail: null,
    report_count: 1,
    repeat_total: 1,
    first_reported_at: '2026-10-17T12:00:00.000Z',
    last_reported_at: '2026-10-17T12:00:00.000Z',
    photo_url: null,
    content_removed: false,
    resolution: null,
    resolution_reason: null,
    resolved_at: null,
    ...parcial,
  };
}

describe('o conteudo da CONVERSA nao aparece, e a tela diz por que', () => {
  it('1. na origem `conversation` devolve a frase, e nao vazio', () => {
    const { texto, ausente } = conteudoDo(item({ origin: 'conversation', content: null }));
    expect(ausente).toBe(true);
    // A frase e obrigatoria: um campo vazio faria quem modera achar que a tela
    // quebrou, e tentar de novo.
    expect(texto).toContain('privada');
    expect(texto.length).toBeGreaterThan(20);
  });

  it('1. CONTRAPESO: na origem `review` o texto denunciado APARECE', () => {
    const { texto, ausente } = conteudoDo(item());
    expect(ausente).toBe(false);
    expect(texto).toBe('texto da avaliacao');
  });

  it('2. avaliacao sem texto (so nota) tambem recebe frase propria, e outra', () => {
    const so = conteudoDo(item({ content: null }));
    const conversa = conteudoDo(item({ origin: 'conversation', content: null }));
    expect(so.ausente).toBe(true);
    expect(so.texto).not.toBe(conversa.texto);
  });
});

describe('o sinal de repeticao', () => {
  it('3. mostra os DOIS numeros quando a insistencia passa das pessoas', () => {
    expect(repeticaoDe(item({ report_count: 3, repeat_total: 7 }))).toBe('3 denúncias · 7 no total');
  });

  it('3. mostra um numero so quando ninguem repetiu -- `3 · 3` nao informa nada', () => {
    expect(repeticaoDe(item({ report_count: 3, repeat_total: 3 }))).toBe('3 denúncias');
  });

  it('3. uma denuncia e singular', () => {
    expect(repeticaoDe(item())).toBe('1 denúncia');
  });

  it('4. tres denunciantes distintos ganham destaque', () => {
    expect(eInsistente(item({ report_count: DENUNCIANTES_PARA_DESTAQUE }))).toBe(true);
  });

  it('4. CONTRAPESO: dois nao ganham -- o destaque nao e sempre', () => {
    expect(eInsistente(item({ report_count: DENUNCIANTES_PARA_DESTAQUE - 1 }))).toBe(false);
  });
});

describe('o motivo da decisao', () => {
  it('5. vazio e espaco em branco sao recusados', () => {
    expect(erroDoMotivo('')).toBeDefined();
    expect(erroDoMotivo('   ')).toBeDefined();
  });

  it('5. abaixo do minimo e recusado, no minimo e aceito', () => {
    expect(erroDoMotivo('a'.repeat(MINIMO_DO_MOTIVO - 1))).toBeDefined();
    expect(erroDoMotivo('a'.repeat(MINIMO_DO_MOTIVO))).toBeUndefined();
  });

  it('6. o teto e o MESMO numero do `CHECK` do banco, e 501 e recusado', () => {
    expect(LIMITE_DO_MOTIVO).toBe(500);
    expect(erroDoMotivo('a'.repeat(LIMITE_DO_MOTIVO))).toBeUndefined();
    expect(erroDoMotivo('a'.repeat(LIMITE_DO_MOTIVO + 1))).toBeDefined();
  });
});

describe('os rotulos', () => {
  it('as CINCO origens construidas tem rotulo, e nenhuma a mais', () => {
    // ERAM DUAS ATE A UNIAO DE 18/10/2026, e o recado que estava aqui previu
    // exatamente isto: "a frente de comunidade vai acrescentar `profile` e
    // `photo`; quando acrescentar, o `satisfies Record<Origem, string>` de
    // `fila.ts` reprova a compilacao se o rotulo faltar". Foi o que aconteceu
    // -- e veio `publication` tambem, da mesma fatia.
    //
    // As cinco EXISTEM DE VERDADE: as cinco pernas de `UNION ALL` da visao
    // `fila_de_moderacao` (migracoes `...0009`, `...0031` e `...0032`). O caso
    // continua cobrando a mesma coisa -- rotulo para toda origem e nenhum
    // rotulo orfao --, e o numero mudou porque o produto mudou.
    expect(Object.keys(ROTULO_DA_ORIGEM).sort()).toEqual([
      'conversation',
      'photo',
      'profile',
      'publication',
      'review',
    ]);
  });

  it('motivo conhecido vira palavra; motivo novo aparece CRU em vez de desaparecer', () => {
    expect(rotuloDoMotivo('extortion')).toBe('Extorsão');
    expect(rotuloDoMotivo('not_about_this_place')).toBe('Não é sobre este lugar');
    expect(rotuloDoMotivo('motivo_que_ainda_nao_existe')).toBe('motivo_que_ainda_nao_existe');
  });

  it('a nota sai em estrela, e a conversa (sem nota) sai como travessao', () => {
    expect(notaDe(item({ rating: 2 }))).toBe('2★');
    expect(notaDe(item({ origin: 'conversation', rating: null }))).toBe('—');
  });
});

describe('as tres origens que o app passou a enviar (perfil, foto e publicacao)', () => {
  // Os motivos de `profile_reports`, `photo_reports` e `publication_reports`
  // (migracao `20261018000032`). Faltavam todos, e a tela mostrava o codigo em
  // ingles: `pet_ransom_scam` na coluna Motivo.
  const MOTIVOS_DAS_TRES = [
    'impersonation',
    'harassment',
    'pet_ransom_scam',
    'minor_suspected',
    'nudity_or_sexual',
    'child_at_risk',
    'animal_violence',
    'i_am_in_it',
    'offensive_or_discriminatory',
    'scam_or_animal_sale',
    'false_lost_pet_info',
    'spam_or_repetition',
    'other',
  ];

  it('9. todo motivo das tres origens vira palavra, e nenhum sai cru', () => {
    const crus = MOTIVOS_DAS_TRES.filter((m) => rotuloDoMotivo(m) === m);
    expect(crus).toEqual([]);
    expect(rotuloDoMotivo('pet_ransom_scam')).toBe('Golpe ou cobrança para devolver um pet');
    expect(rotuloDoMotivo('false_lost_pet_info')).toBe('Informação falsa sobre um pet perdido');
  });

  it('10. o perfil oferece os TRES artefatos do contrato, com rotulo em portugues', () => {
    expect([...ARTEFATOS].sort()).toEqual(['display_name', 'handle', 'photo']);
    for (const a of ARTEFATOS) expect(ROTULO_DO_ARTEFATO[a], a).not.toBe(a);
  });

  it('10. a foto do perfil so e escolhivel quando ha foto (contrapeso: nome e apelido sempre)', () => {
    const semFoto = item({ origin: 'profile', photo_url: null });
    expect(artefatoDisponivel(semFoto, 'photo')).toBe(false);
    expect(artefatoDisponivel(semFoto, 'display_name')).toBe(true);
    expect(artefatoDisponivel(semFoto, 'handle')).toBe(true);
    expect(
      artefatoDisponivel(item({ origin: 'profile', photo_url: 'https://m.invalid/u/card/a.webp' }), 'photo'),
    ).toBe(true);
  });

  it('11. na foto com `photo_url`, o texto convida a abrir a foto, e nunca cita a chave', () => {
    const { texto, ausente } = conteudoDo(
      item({
        origin: 'photo',
        content: 'img/abc123',
        rating: null,
        photo_url: 'https://m.invalid/img/abc123',
      }),
    );
    expect(ausente).toBe(true);
    expect(texto).not.toContain('img/abc123');
    expect(texto).toContain('Abra');
  });

  it('11. na foto, a CHAVE da imagem nao aparece como se fosse texto publicado', () => {
    const { texto, ausente } = conteudoDo(
      item({ origin: 'photo', content: 'img/abc123', rating: null, reason: 'i_am_in_it' }),
    );
    expect(ausente).toBe(true);
    expect(texto).not.toContain('img/abc123');
    expect(texto).toContain('foto');
  });

  it('11. CONTRAPESO: a publicacao mostra o texto denunciado', () => {
    const { texto, ausente } = conteudoDo(
      item({ origin: 'publication', content: 'vendo filhotes', rating: null }),
    );
    expect(ausente).toBe(false);
    expect(texto).toBe('vendo filhotes');
  });

  it('12. perfil sem conteudo nao diz que e "avaliacao sem texto"', () => {
    const { texto, ausente } = conteudoDo(item({ origin: 'profile', content: null, rating: null }));
    expect(ausente).toBe(true);
    expect(texto).not.toContain('Avaliação');
  });
});
