/**
 * A tela da fila de plaquinhas, montada com as rotas de verdade: o endereco para
 * gravar o chip NFC (decisao do cliente, 19/12/2026).
 *
 * | mexa em | reprova |
 * |---|---|
 * | mostrar o botao em pedido que o servidor recusa | `so o pedido aceito e nao despachado oferece gravar` |
 * | revelar ao abrir o dialogo, sem o segundo clique | `abrir nao revela; so o botao de dentro chama a rota` |
 * | esquecer o token anti-CSRF | `abrir nao revela; so o botao de dentro chama a rota` |
 * | guardar o endereco fora do dialogo | `fechar descarta o endereco` |
 * | trocar a mensagem do `no_active_tag` pela generica | `sem plaquinha ativa, a tela diz o que fazer` |
 *
 * O endereco daqui e sintetico: nao e de pet de ninguem.
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { Esquemas } from '../../src/api/cliente.ts';
import { criarRotas } from '../../src/rotas.tsx';
import { pagina } from '../apoio/massa.ts';
import { criarServidorFalso, json, problema, SESSAO, type Resposta, type Rota } from '../apoio/servidor-falso.ts';

type Pedido = Esquemas['AdminCollarTagRequest'];

const ENDERECO = 'https://site.bichu.test/t/ABCD0123EFGH4567';

function pedidoDe(extra: Partial<Pedido> = {}): Pedido {
  return {
    ref: 'yjJwZ3hBc0RmR2hKa0xtTg',
    pet: { display_name: 'Bidu', species: 'dog' },
    delivery_address: {
      recipient_name: 'Mariana Destinataria',
      recipient_phone: '+5511987654321',
      postal_code: '01311000',
      street: 'Avenida Paulista Ficticia',
      street_number: '1578B',
      complement: null,
      neighborhood: 'Bela Vista Inventada',
      city: 'Sao Paulo dos Testes',
      state: 'SP',
    },
    notes: null,
    status: 'fulfilled',
    requested_at: '2026-12-18T12:00:00.000Z',
    decided_at: '2026-12-18T13:00:00.000Z',
    delivery_state: 'requested',
    tracking_code: null,
    shipped_at: null,
    delivered_at: null,
    ...extra,
  };
}

const PRONTO = pedidoDe();
const EM_TRANSPORTE = pedidoDe({
  ref: 'bmFvRXhpc3RlRXN0ZVJlZkFx',
  pet: { display_name: 'Mel', species: 'cat' },
  delivery_state: 'in_transit',
  shipped_at: '2026-12-18T14:00:00.000Z',
});

function montar(rotas: Record<string, Rota | Resposta>) {
  const servidor = criarServidorFalso({ 'GET /admin/session': json(200, SESSAO), ...rotas });
  const router = createMemoryRouter(
    criarRotas({ fetch: servidor.fetch, navegarParaFora: vi.fn() }),
    { initialEntries: ['/plaquinhas?status=fulfilled'] },
  );
  render(<RouterProvider router={router} />);
  return { servidor, usuario: userEvent.setup() };
}

async function linhaDe(nome: string): Promise<HTMLElement> {
  const celula = await screen.findByText(new RegExp(`^${nome} ·`));
  const linha = celula.closest<HTMLElement>('[data-cy="linha-do-pedido"]');
  if (linha === null) throw new Error(`a linha de ${nome} nao foi achada`);
  return linha;
}

const REVELAR = 'POST /admin/tag-requests/{requestRef}/tag-url-disclosure';

describe('`Plaquinhas`: o endereco para gravar o chip', () => {
  it('so o pedido aceito e nao despachado oferece gravar', async () => {
    montar({ 'GET /admin/tag-requests': json(200, pagina([PRONTO, EM_TRANSPORTE])) });
    const pronto = await linhaDe('Bidu');
    const emTransporte = await linhaDe('Mel');
    expect(within(pronto).getByRole('button', { name: 'Mostrar endereço para gravar' })).toBeInTheDocument();
    expect(
      within(emTransporte).queryByRole('button', { name: 'Mostrar endereço para gravar' }),
      'REPROVA: o pedido ja saiu, e o servidor responde 400 a ele.',
    ).toBeNull();
  });

  it('abrir nao revela; so o botao de dentro chama a rota, com o token anti-CSRF', async () => {
    const { servidor, usuario } = montar({
      'GET /admin/tag-requests': json(200, pagina([PRONTO])),
      [REVELAR]: json(200, { url: ENDERECO, code_suffix: '4567' }),
    });
    await usuario.click(
      within(await linhaDe('Bidu')).getByRole('button', { name: 'Mostrar endereço para gravar' }),
    );
    const dialogo = await screen.findByRole('alertdialog');
    const revelacoes = () => servidor.requisicoes.filter((r) => r.caminho.endsWith('/tag-url-disclosure'));
    expect(revelacoes(), 'REPROVA: abrir o dialogo ja revelou o codigo, sem o segundo clique.').toHaveLength(0);
    expect(within(dialogo).queryByDisplayValue(ENDERECO)).toBeNull();

    await usuario.click(within(dialogo).getByRole('button', { name: 'Mostrar endereço' }));
    const campo = await within(dialogo).findByLabelText('Endereço para gravar no chip');
    expect(campo).toHaveValue(ENDERECO);
    expect(within(dialogo).getByText(/Final do código: 4567/)).toBeInTheDocument();

    const [chamada] = revelacoes();
    expect(chamada?.metodo).toBe('POST');
    expect(chamada?.caminho).toBe(`/admin/tag-requests/${PRONTO.ref}/tag-url-disclosure`);
    expect(chamada?.cabecalhos.get('x-csrf-token')).toBe(SESSAO.csrf_token);
    expect(revelacoes()).toHaveLength(1);
  });

  it('copiar leva o endereco inteiro para a area de transferencia', async () => {
    const { usuario } = montar({
      'GET /admin/tag-requests': json(200, pagina([PRONTO])),
      [REVELAR]: json(200, { url: ENDERECO, code_suffix: '4567' }),
    });
    await usuario.click(
      within(await linhaDe('Bidu')).getByRole('button', { name: 'Mostrar endereço para gravar' }),
    );
    const dialogo = await screen.findByRole('alertdialog');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Mostrar endereço' }));
    await usuario.click(await within(dialogo).findByRole('button', { name: 'Copiar endereço' }));
    expect(await navigator.clipboard.readText()).toBe(ENDERECO);
    expect(within(dialogo).getByText('Endereço copiado.')).toBeInTheDocument();
  });

  it('fechar descarta o endereco: ele nao fica na fila nem volta ao reabrir', async () => {
    const { usuario, servidor } = montar({
      'GET /admin/tag-requests': json(200, pagina([PRONTO])),
      [REVELAR]: json(200, { url: ENDERECO, code_suffix: '4567' }),
    });
    const abrir = async () =>
      usuario.click(
        within(await linhaDe('Bidu')).getByRole('button', { name: 'Mostrar endereço para gravar' }),
      );
    await abrir();
    let dialogo = await screen.findByRole('alertdialog');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Mostrar endereço' }));
    await within(dialogo).findByLabelText('Endereço para gravar no chip');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Fechar' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.body.textContent ?? '').not.toContain(ENDERECO);
    expect(screen.queryByDisplayValue(ENDERECO)).toBeNull();

    await abrir();
    dialogo = await screen.findByRole('alertdialog');
    expect(
      within(dialogo).queryByDisplayValue(ENDERECO),
      'REPROVA: reabrir mostrou o endereco sem nova chamada, e sem nova linha de trilha.',
    ).toBeNull();
    expect(servidor.requisicoes.filter((r) => r.caminho.endsWith('/tag-url-disclosure'))).toHaveLength(1);
  });

  it('sem plaquinha ativa, a tela diz o que fazer', async () => {
    const { usuario } = montar({
      'GET /admin/tag-requests': json(200, pagina([PRONTO])),
      [REVELAR]: problema(400, 'validation-failed', {
        errors: [{ field: 'pet', code: 'no_active_tag', message: 'O tutor não tem plaquinha ativa para este pet.' }],
      }),
    });
    await usuario.click(
      within(await linhaDe('Bidu')).getByRole('button', { name: 'Mostrar endereço para gravar' }),
    );
    const dialogo = await screen.findByRole('alertdialog');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Mostrar endereço' }));
    expect(
      await within(dialogo).findByText(/O tutor não tem plaquinha ativa para este pet/),
    ).toBeInTheDocument();
    expect(within(dialogo).queryByLabelText('Endereço para gravar no chip')).toBeNull();
  });
});
