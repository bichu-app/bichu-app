/**
 * AS ATIVIDADES DA INDICACAO NA FILA DO PAINEL (cliente, 30/12/2026, cartao
 * PERTO): um lugar pode ter mais de uma atividade, e a indicacao do aplicativo
 * passou a mandar a lista (`kinds`). Quem revisa precisa ver TODAS antes de
 * aprovar, porque a aprovacao as leva todas para a entrada do diretorio -- e o
 * servidor que copia a lista (`criarEntradaDaIndicacao`), o painel nao manda
 * atividade nenhuma no corpo da aprovacao.
 *
 * DESLIGAR PARA VER REPROVAR: em `fila.ts`, faca `atividadesDa` devolver so
 * `ATIVIDADES[i.kind]`, que e o que a linha mostrava antes. Medido em
 * 30/12/2026: 4 dos 5 casos reprovam (as duas linhas, o dialogo de varias e o
 * de `atividadesDa`); o singular continua verde, porque uma atividade so e
 * igual nos dois jeitos.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { Esquemas } from '../../src/api/cliente.ts';
import { atividadesDa } from '../../src/diretorio/fila.ts';
import { criarRotas } from '../../src/rotas.tsx';
import { criarServidorFalso, json, SESSAO, type Resposta } from '../apoio/servidor-falso.ts';

type Indicacao = Esquemas['AdminDirectorySuggestion'];

function indicacao(extra: Partial<Indicacao> = {}): Indicacao {
  return {
    reference: 'Ab12Cd34Ef56Gh78Ij90Kl',
    display_name: 'Clínica Pata Amiga',
    kind: 'vet',
    kinds: ['vet', 'groomer'],
    entity_kind: 'professional',
    city: 'São Paulo',
    state: 'SP',
    neighborhood: 'Pinheiros',
    public_contact: { kind: 'phone', value: '+5511955550100' },
    note: null,
    review_status: 'pending',
    created_at: '2026-12-30T12:00:00.000Z',
    decided_at: null,
    decline_reason: null,
    entry_slug: null,
    logo_url: null,
    photo_urls: [],
    photos_total: 0,
    ...extra,
  };
}

function pagina(i: Indicacao): Resposta {
  return json(200, { items: [i], total: 1, page: 1, limit: 50, pending_total: 1 });
}

function montar(i: Indicacao) {
  const servidor = criarServidorFalso({
    'GET /admin/session': json(200, SESSAO),
    'GET /admin/directory/suggestions': pagina(i),
  });
  const router = createMemoryRouter(criarRotas({ fetch: servidor.fetch, navegarParaFora: vi.fn() }), {
    initialEntries: ['/perto/indicacoes'],
  });
  render(<RouterProvider router={router} />);
}

async function linhaDaFila(): Promise<HTMLElement> {
  await screen.findByText('Clínica Pata Amiga');
  const el = document.querySelector<HTMLElement>('[data-cy="indicacao-linha"]');
  if (el === null) throw new Error('a linha da fila não foi desenhada');
  return el;
}

describe('as atividades da indicação na fila', () => {
  it('a linha mostra TODAS as atividades, na ordem de quem indicou', async () => {
    montar(indicacao());
    const linha = await linhaDaFila();
    expect(linha.textContent).toContain('Veterinário, Banho e tosa');
  });

  it('três atividades aparecem as três', async () => {
    montar(indicacao({ kinds: ['vet', 'groomer', 'store'] }));
    const linha = await linhaDaFila();
    expect(linha.textContent).toContain('Veterinário, Banho e tosa, Loja');
  });

  it('o diálogo de aprovar diz quais atividades a entrada vai levar', async () => {
    montar(indicacao());
    fireEvent.click(
      await screen.findByRole('button', { name: 'Aprovar a indicação de Clínica Pata Amiga' }),
    );
    const dialogo = await screen.findByRole('alertdialog');
    const bloco = dialogo.querySelector('[data-cy="atividades-da-aprovacao"]');
    expect(bloco?.textContent).toBe('Atividades indicadas: Veterinário, Banho e tosa.');
  });

  it('uma atividade só fala no singular', async () => {
    montar(indicacao({ kind: 'clinic', kinds: ['clinic'] }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Aprovar a indicação de Clínica Pata Amiga' }),
    );
    const dialogo = await screen.findByRole('alertdialog');
    const bloco = dialogo.querySelector('[data-cy="atividades-da-aprovacao"]');
    expect(bloco?.textContent).toBe('Atividade indicada: Clínica.');
  });

  it('`atividadesDa` le `kinds`, e nao `kind`', () => {
    expect(atividadesDa(indicacao({ kind: 'vet', kinds: ['vet', 'daycare'] }))).toBe(
      'Veterinário, Creche',
    );
  });
});
