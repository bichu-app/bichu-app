/**
 * A tela da fila de moderacao, montada com as rotas de verdade, com as tres
 * origens que o app passou a enviar (perfil, foto e publicacao).
 *
 * | mexa em | reprova |
 * |---|---|
 * | mostrar Remover/Descartar em toda origem | `perfil, foto e publicacao nao oferecem decisao` |
 * | tirar `eDecidivel` da linha | `perfil, foto e publicacao nao oferecem decisao` |
 * | esconder os botoes tambem da avaliacao | `a avaliacao continua com as duas acoes` |
 * | tirar um motivo de `MOTIVOS` | `o motivo sai em portugues` |
 * | citar o `content` da foto | `a chave da foto nao aparece` |
 */
import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { Esquemas } from '../../src/api/cliente.ts';
import { criarRotas } from '../../src/rotas.tsx';
import { pagina } from '../apoio/massa.ts';
import { criarServidorFalso, json, SESSAO, type Resposta, type Rota } from '../apoio/servidor-falso.ts';

type Item = Esquemas['AdminModerationItem'];

function denuncia(extra: Partial<Item> = {}): Item {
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
    first_reported_at: '2026-12-18T12:00:00.000Z',
    last_reported_at: '2026-12-18T12:00:00.000Z',
    content_removed: false,
    resolution: null,
    resolution_reason: null,
    resolved_at: null,
    ...extra,
  };
}

function paginaDaFila(itens: Item[]) {
  return { ...pagina(itens), pending_total: itens.length };
}

function montar(rotas: Record<string, Rota | Resposta>) {
  const servidor = criarServidorFalso({ 'GET /admin/session': json(200, SESSAO), ...rotas });
  const router = createMemoryRouter(
    criarRotas({ fetch: servidor.fetch, navegarParaFora: vi.fn() }),
    { initialEntries: ['/moderacao'] },
  );
  render(<RouterProvider router={router} />);
  return { servidor };
}

const PERFIL = denuncia({
  origin: 'profile',
  target_ref: 'perfil-ref-1',
  subject: 'Marina',
  content: 'Marina',
  rating: null,
  reason: 'pet_ransom_scam',
  reasons: ['pet_ransom_scam'],
});
const FOTO = denuncia({
  origin: 'photo',
  target_ref: 'img/abc123',
  subject: 'Joana',
  content: 'img/abc123',
  rating: null,
  reason: 'i_am_in_it',
  reasons: ['i_am_in_it'],
});
const PUBLICACAO = denuncia({
  origin: 'publication',
  target_ref: 'pub-ref-1',
  subject: 'Carlos',
  content: 'vendo filhotes',
  rating: null,
  reason: 'scam_or_animal_sale',
  reasons: ['scam_or_animal_sale'],
});

async function linhas(): Promise<HTMLElement[]> {
  await screen.findByText('Marina', { selector: 'span' });
  return Array.from(document.querySelectorAll<HTMLElement>('[data-cy="linha-da-denuncia"]'));
}

describe('`Moderação` com as denúncias de perfil, foto e publicação', () => {
  it('perfil, foto e publicacao nao oferecem decisao, e a tela diz por que', async () => {
    montar({
      'GET /admin/moderation/reports': json(
        200,
        paginaDaFila([PERFIL, FOTO, PUBLICACAO, denuncia()]),
      ),
    });
    const [perfil, foto, publicacao] = await linhas();
    for (const linha of [perfil!, foto!, publicacao!]) {
      const dentro = within(linha);
      expect(
        dentro.queryByRole('button', { name: /Remover conteúdo|Descartar denúncia/ }),
        'REPROVA: o servidor responde 400 `origin_not_supported` a estas origens, e o ' +
          'clique terminava em "Esta denúncia já foi decidida".',
      ).toBeNull();
      expect(linha.querySelector('[data-cy="sem-decisao-no-painel"]')).not.toBeNull();
    }
  });

  it('a avaliacao continua com as duas acoes (contrapeso)', async () => {
    montar({
      'GET /admin/moderation/reports': json(200, paginaDaFila([PERFIL, denuncia()])),
    });
    const todas = await linhas();
    const avaliacao = within(todas[1]!);
    expect(avaliacao.getByRole('button', { name: 'Remover conteúdo' })).toBeInTheDocument();
    expect(avaliacao.getByRole('button', { name: 'Descartar denúncia' })).toBeInTheDocument();
    expect(todas[1]!.querySelector('[data-cy="sem-decisao-no-painel"]')).toBeNull();
  });

  it('o motivo sai em portugues, e nao como o codigo do banco', async () => {
    montar({
      'GET /admin/moderation/reports': json(200, paginaDaFila([PERFIL, FOTO, PUBLICACAO])),
    });
    await linhas();
    const corpo = document.body.textContent ?? '';
    for (const codigo of ['pet_ransom_scam', 'i_am_in_it', 'scam_or_animal_sale']) {
      expect(corpo, codigo).not.toContain(codigo);
    }
    expect(screen.getByText('Golpe ou cobrança para devolver um pet')).toBeInTheDocument();
    expect(screen.getByText('Golpe, cobrança ou venda de animal')).toBeInTheDocument();
  });

  it('a chave da foto nao aparece como texto denunciado', async () => {
    montar({ 'GET /admin/moderation/reports': json(200, paginaDaFila([PERFIL, FOTO])) });
    const [, foto] = await linhas();
    expect(foto!.textContent).not.toContain('“img/abc123”');
    expect(foto!.textContent).toContain('O painel ainda não mostra a foto denunciada');
  });
});
