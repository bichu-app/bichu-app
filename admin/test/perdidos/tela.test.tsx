/**
 * A tela "Perdidos e achados" (cliente, 19/12/2026), montada com as rotas de
 * verdade e um servidor falso na forma de `api/openapi.yaml`.
 *
 * | mexa em | reprova |
 * |---|---|
 * | tirar o `state` da consulta | `abre nos casos no ar` |
 * | mandar a busca so no cliente | `a busca vai ao servidor` |
 * | mostrar Encerrar em caso encerrado | `caso encerrado nao oferece Encerrar` |
 * | mandar o encerramento sem motivo | `sem motivo, nada sai` |
 * | mandar `outcome` no aviso de achado | `o aviso encerra so com motivo` |
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { Esquemas } from '../../src/api/cliente.ts';
import { criarRotas } from '../../src/rotas.tsx';
import { pagina } from '../apoio/massa.ts';
import { criarServidorFalso, json, SESSAO, type Resposta, type Rota } from '../apoio/servidor-falso.ts';

type Caso = Esquemas['AdminLostCase'];
type Achado = Esquemas['AdminFoundReport'];

function caso(extra: Partial<Caso> = {}): Caso {
  return {
    id: '018f3a2b-0000-7000-8000-0000000000c1',
    status: 'open',
    pet: { name: 'Bidu', species: 'dog' },
    owner_handle: 'marina-rocha',
    area_label: 'Savassi, Belo Horizonte',
    has_location: true,
    description: 'Coleira vermelha, atende por Bidu.',
    share_to_public_list: true,
    last_seen_at: '2026-12-18T10:00:00.000Z',
    opened_at: '2026-12-18T11:00:00.000Z',
    closed_at: null,
    reopen_deadline: null,
    resolution: null,
    ...extra,
  };
}

function achado(extra: Partial<Achado> = {}): Achado {
  return {
    id: '018f3a2b-0000-7000-8000-0000000000f1',
    origin: 'stray_report',
    status: 'open',
    pet: null,
    species: 'cat',
    size: 'P',
    area_label: 'Centro, Curitiba',
    has_location: true,
    has_photo: false,
    reporter_handle: null,
    owner_handle: null,
    found_at: '2026-12-18T10:00:00.000Z',
    created_at: '2026-12-18T11:00:00.000Z',
    ...extra,
  };
}

const ENCERRADO = caso({
  id: '018f3a2b-0000-7000-8000-0000000000c2',
  status: 'closed_reunited',
  pet: { name: 'Mel', species: 'cat' },
  closed_at: '2026-12-18T12:00:00.000Z',
  resolution: { outcome: 'reunited', reunion_channel: 'tag_scan', note: null },
});

function montar(rotas: Record<string, Rota | Resposta>, entrada = '/perdidos') {
  const servidor = criarServidorFalso({ 'GET /admin/session': json(200, SESSAO), ...rotas });
  const router = createMemoryRouter(criarRotas({ fetch: servidor.fetch, navegarParaFora: vi.fn() }), {
    initialEntries: [entrada],
  });
  render(<RouterProvider router={router} />);
  return { servidor };
}

function linhas(seletor: string): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-cy="${seletor}"]`));
}

describe('`Perdidos e achados`', () => {
  it('abre nos casos no ar, e caso encerrado nao oferece Encerrar', async () => {
    const { servidor } = montar({ 'GET /admin/lost-cases': json(200, pagina([caso(), ENCERRADO])) });
    await screen.findByText('Bidu', { selector: 'span' });
    const pedido = servidor.requisicoes.find((r) => r.caminho === '/admin/lost-cases');
    expect(pedido?.busca.get('state')).toBe('open');
    expect(pedido?.busca.get('q')).toBeNull();

    const [aberto, fechado] = linhas('linha-do-caso');
    expect(within(aberto!).getByText('@marina-rocha')).toBeInTheDocument();
    expect(within(aberto!).getByRole('button', { name: 'Encerrar' })).toBeInTheDocument();
    expect(within(fechado!).queryByRole('button', { name: 'Encerrar' })).toBeNull();
    expect(within(fechado!).getByText('Encontrado')).toBeInTheDocument();
  });

  it('a busca vai ao servidor, com o termo como foi digitado', async () => {
    const { servidor } = montar(
      { 'GET /admin/lost-cases': json(200, pagina([caso()])) },
      '/perdidos?busca=%40marina',
    );
    await screen.findByText('Bidu', { selector: 'span' });
    const pedido = servidor.requisicoes.find((r) => r.caminho === '/admin/lost-cases');
    expect(pedido?.busca.get('q')).toBe('@marina');
  });

  it('encerra o caso com desfecho e motivo, e recarrega a lista', async () => {
    const usuario = userEvent.setup();
    let encerrado = false;
    const { servidor } = montar({
      'GET /admin/lost-cases': () =>
        json(200, pagina(encerrado ? [] : [caso()])),
      'POST /admin/lost-cases/{caseId}/closure': () => {
        encerrado = true;
        return json(
          200,
          caso({
            status: 'closed_not_found',
            closed_at: '2026-12-19T12:00:00.000Z',
            resolution: { outcome: 'not_found', reunion_channel: null, note: 'Encerrado pela equipe do bichu.' },
          }),
        );
      },
    });
    await screen.findByText('Bidu', { selector: 'span' });
    await usuario.click(screen.getByRole('button', { name: 'Encerrar' }));
    const dialogo = await screen.findByRole('alertdialog');
    expect(within(dialogo).getByText(/Ninguém é avisado/)).toBeInTheDocument();
    await usuario.selectOptions(within(dialogo).getByLabelText('Desfecho *'), 'not_found');
    await usuario.type(within(dialogo).getByLabelText('Motivo do encerramento *'), 'aviso de teste');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Encerrar caso' }));

    await screen.findByText('Caso de Bidu encerrado: Encerrado sem encontrar.');
    const post = servidor.requisicoes.find((r) => r.metodo === 'POST');
    expect(post?.caminho).toBe('/admin/lost-cases/018f3a2b-0000-7000-8000-0000000000c1/closure');
    expect(post?.corpo).toEqual({ outcome: 'not_found', reason: 'aviso de teste' });
    await waitFor(() => expect(linhas('linha-do-caso')).toHaveLength(0));
  });

  it('sem motivo, nada sai', async () => {
    const usuario = userEvent.setup();
    const { servidor } = montar({ 'GET /admin/lost-cases': json(200, pagina([caso()])) });
    await screen.findByText('Bidu', { selector: 'span' });
    await usuario.click(screen.getByRole('button', { name: 'Encerrar' }));
    const dialogo = await screen.findByRole('alertdialog');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Encerrar caso' }));
    expect(within(dialogo).getByText('Escreva o motivo do encerramento.')).toBeInTheDocument();
    expect(servidor.requisicoes.some((r) => r.metodo === 'POST')).toBe(false);
  });

  it('o detalhe le a rota do caso e nao mostra coordenada', async () => {
    const usuario = userEvent.setup();
    const { servidor } = montar({
      'GET /admin/lost-cases': json(200, pagina([caso()])),
      'GET /admin/lost-cases/{caseId}': json(200, caso()),
    });
    await screen.findByText('Bidu', { selector: 'span' });
    await usuario.click(screen.getByRole('button', { name: 'Ver' }));
    await screen.findByText('“Coleira vermelha, atende por Bidu.”');
    expect(
      servidor.requisicoes.some((r) => r.caminho === '/admin/lost-cases/018f3a2b-0000-7000-8000-0000000000c1'),
    ).toBe(true);
    expect(screen.getByText('sim, não mostrado aqui')).toBeInTheDocument();
  });

  it('o aviso de achado encerra so com motivo', async () => {
    const usuario = userEvent.setup();
    const { servidor } = montar(
      {
        'GET /admin/found-reports': json(200, pagina([achado()])),
        'POST /admin/found-reports/{foundReportId}/closure': json(200, achado({ status: 'closed' })),
      },
      '/perdidos?tipo=achados',
    );
    await screen.findByText('Achado avulso', { selector: 'span' });
    const [linha] = linhas('linha-do-achado');
    expect(within(linha!).getByText('achador sem conta')).toBeInTheDocument();
    expect(within(linha!).getByText('Gato · porte P')).toBeInTheDocument();

    await usuario.click(within(linha!).getByRole('button', { name: 'Encerrar' }));
    const dialogo = await screen.findByRole('alertdialog');
    expect(within(dialogo).queryByLabelText('Desfecho *')).toBeNull();
    await usuario.type(within(dialogo).getByLabelText('Motivo do encerramento *'), 'aviso de teste');
    await usuario.click(within(dialogo).getByRole('button', { name: 'Encerrar aviso' }));

    await screen.findByText('Aviso de achado encerrado (Gato · porte P).');
    const post = servidor.requisicoes.find((r) => r.metodo === 'POST');
    expect(post?.caminho).toBe('/admin/found-reports/018f3a2b-0000-7000-8000-0000000000f1/closure');
    expect(post?.corpo).toEqual({ reason: 'aviso de teste' });
  });

  it('o menu leva a tela', async () => {
    montar({ 'GET /admin/lost-cases': json(200, pagina([])) });
    const item = await screen.findByRole('link', { name: 'Perdidos e achados' });
    expect(item).toHaveAttribute('href', '/perdidos');
    expect(item).toHaveAttribute('aria-current', 'page');
  });
});
