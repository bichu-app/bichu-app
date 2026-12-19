/**
 * A tela da fila de moderacao, montada com as rotas de verdade, com as tres
 * origens da comunidade (perfil, foto e publicacao), que o painel passou a
 * DECIDIR em 19/12/2026 (decisao do cliente, itens 3 e 4).
 *
 * | mexa em | reprova |
 * |---|---|
 * | voltar a esconder Remover/Descartar de alguma origem | `as cinco origens oferecem as duas acoes` |
 * | tirar a foto da linha | `quem modera ve a foto` |
 * | mandar a remocao do perfil sem artefato | `o perfil pede o artefato` |
 * | mandar `artifact` fora do perfil | `a foto e removida sem artefato` |
 * | nao codificar a barra da chave da foto | `a foto e removida sem artefato` |
 * | tirar um motivo de `MOTIVOS` | `o motivo sai em portugues` |
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
    photo_url: null,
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
  return { servidor, usuario: userEvent.setup() };
}

const URL_DA_FOTO = 'https://midia.exemplo.invalid/user-photo/card/abc123.webp';
const URL_DA_FOTO_DO_PERFIL = 'https://midia.exemplo.invalid/user-photo/card/perfil1.webp';

const PERFIL = denuncia({
  origin: 'profile',
  target_ref: 'perfil-ref-0000000000001',
  subject: 'Marina',
  content: 'Marina · @marina-pet',
  rating: null,
  reason: 'pet_ransom_scam',
  reasons: ['pet_ransom_scam'],
  photo_url: URL_DA_FOTO_DO_PERFIL,
});
const FOTO = denuncia({
  origin: 'photo',
  target_ref: 'user-photo/card/abc123.webp',
  subject: 'Joana',
  content: 'user-photo/card/abc123.webp',
  rating: null,
  reason: 'i_am_in_it',
  reasons: ['i_am_in_it'],
  photo_url: URL_DA_FOTO,
});
const PUBLICACAO = denuncia({
  origin: 'publication',
  target_ref: 'pub-ref-00000000000000001',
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

describe('`Moderação` decide perfil, foto e publicação', () => {
  it('as cinco origens oferecem as duas acoes', async () => {
    montar({
      'GET /admin/moderation/reports': json(
        200,
        paginaDaFila([PERFIL, FOTO, PUBLICACAO, denuncia()]),
      ),
    });
    for (const linha of await linhas()) {
      const dentro = within(linha);
      expect(dentro.getByRole('button', { name: 'Remover conteúdo' })).toBeInTheDocument();
      expect(dentro.getByRole('button', { name: 'Descartar denúncia' })).toBeInTheDocument();
    }
  });

  it('quem modera ve a foto, e a chave nunca aparece como texto denunciado', async () => {
    montar({ 'GET /admin/moderation/reports': json(200, paginaDaFila([PERFIL, FOTO])) });
    const [perfil, foto] = await linhas();
    const imagem = within(foto!).getByRole('img', { name: 'Foto denunciada de Joana' });
    expect(imagem).toHaveAttribute('src', URL_DA_FOTO);
    expect(foto!.textContent).not.toContain('“user-photo/card/abc123.webp”');
    expect(within(perfil!).getByRole('img', { name: 'Foto do perfil de Marina' })).toHaveAttribute(
      'src',
      URL_DA_FOTO_DO_PERFIL,
    );
  });

  it('CONTRAPESO: a publicacao, que nao tem foto, nao ganha imagem', async () => {
    montar({ 'GET /admin/moderation/reports': json(200, paginaDaFila([PERFIL, PUBLICACAO])) });
    const [, publicacao] = await linhas();
    expect(within(publicacao!).queryByRole('img')).toBeNull();
  });

  it('o perfil pede o artefato, e manda o escolhido junto com o motivo', async () => {
    const { servidor, usuario } = montar({
      'GET /admin/moderation/reports': json(200, paginaDaFila([PERFIL])),
      'POST /admin/moderation/reports/{origin}/{targetRef}/removal': json(200, {
        ...PERFIL,
        content_removed: true,
        resolution: 'content_removed',
      }),
    });
    const [perfil] = await linhas();
    await usuario.click(within(perfil!).getByRole('button', { name: 'Remover conteúdo' }));

    const dialogo = await screen.findByRole('alertdialog');
    await usuario.type(within(dialogo).getByLabelText('Motivo da decisão *'), 'Golpe de resgate.');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Remover conteúdo' }));
    expect(within(dialogo).getByText('Escolha o que sai do ar.')).toBeInTheDocument();
    expect(
      servidor.requisicoes.filter((r) => r.metodo === 'POST'),
      'REPROVA: a remocao do perfil saiu sem artefato, e o servidor responderia 400.',
    ).toEqual([]);

    await usuario.click(within(dialogo).getByRole('radio', { name: 'Apelido (@)' }));
    await usuario.click(within(dialogo).getByRole('button', { name: 'Remover conteúdo' }));

    await screen.findByText(/Apelido \(@\) de Marina removido do ar/);
    const post = servidor.requisicoes.find((r) => r.metodo === 'POST');
    expect(post?.caminho).toBe('/admin/moderation/reports/profile/perfil-ref-0000000000001/removal');
    expect(post?.corpo).toEqual({ reason: 'Golpe de resgate.', artifact: 'handle' });
  });

  it('a foto e removida sem artefato, com a barra da chave codificada no caminho', async () => {
    const { servidor, usuario } = montar({
      'GET /admin/moderation/reports': json(200, paginaDaFila([PERFIL, FOTO])),
      'POST /admin/moderation/reports/{origin}/{targetRef}/removal': json(200, {
        ...FOTO,
        content_removed: true,
        resolution: 'content_removed',
      }),
    });
    const [, foto] = await linhas();
    await usuario.click(within(foto!).getByRole('button', { name: 'Remover conteúdo' }));
    const dialogo = await screen.findByRole('alertdialog');
    expect(within(dialogo).queryByRole('radio')).toBeNull();
    expect(within(dialogo).getByRole('img', { name: 'Foto denunciada de Joana' })).toBeInTheDocument();
    await usuario.type(within(dialogo).getByLabelText('Motivo da decisão *'), 'Pessoa na foto sem autorizar.');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Remover conteúdo' }));

    await screen.findByText(/Conteúdo de Joana removido do ar/);
    const post = servidor.requisicoes.find((r) => r.metodo === 'POST');
    expect(post?.caminho).toBe(
      '/admin/moderation/reports/photo/user-photo%2Fcard%2Fabc123.webp/removal',
    );
    expect(post?.corpo).toEqual({ reason: 'Pessoa na foto sem autorizar.' });
  });

  it('descartar a publicacao manda so o motivo, e para a rota de descarte', async () => {
    const { servidor, usuario } = montar({
      'GET /admin/moderation/reports': json(200, paginaDaFila([PERFIL, PUBLICACAO])),
      'POST /admin/moderation/reports/{origin}/{targetRef}/dismissal': json(200, {
        ...PUBLICACAO,
        resolution: 'dismissed',
      }),
    });
    const [, publicacao] = await linhas();
    await usuario.click(within(publicacao!).getByRole('button', { name: 'Descartar denúncia' }));
    const dialogo = await screen.findByRole('alertdialog');
    await usuario.type(within(dialogo).getByLabelText('Motivo da decisão *'), 'Anuncio de adocao, sem venda.');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Descartar denúncia' }));

    await screen.findByText(/Denúncia sobre Carlos descartada/);
    const post = servidor.requisicoes.find((r) => r.metodo === 'POST');
    expect(post?.caminho).toBe('/admin/moderation/reports/publication/pub-ref-00000000000000001/dismissal');
    expect(post?.corpo).toEqual({ reason: 'Anuncio de adocao, sem venda.' });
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
});
