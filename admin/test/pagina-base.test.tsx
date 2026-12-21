/**
 * As pecas de base da skin de 19/12/2026 (handoff do backoffice): o menu em
 * tres grupos com `aria-current`, a tabela com `th scope`, o cartao "Situacao"
 * e o foco visivel. O visual e do CSS; aqui fica o que a acessibilidade exige.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { Rotulo } from '../src/componentes/basicos.tsx';
import { CabecalhoDaPagina, CartaoDeSecao, CartaoSituacao, iniciais, SeloDeStatus, Tabela } from '../src/componentes/pagina.tsx';
import { criarRotas } from '../src/rotas.tsx';
import { criarServidorFalso, json, SESSAO } from './apoio/servidor-falso.ts';

const LISTA_VAZIA = { items: [], page: 1, limit: 20, total: 0, effective_sort: 'atualizado' };

function montar(caminho: string, extra: Record<string, ReturnType<typeof json>> = {}) {
  const servidor = criarServidorFalso({
    'GET /admin/session': json(200, SESSAO),
    'GET /admin/store/items': json(200, LISTA_VAZIA),
    'GET /admin/store/tags': json(200, { ...LISTA_VAZIA, effective_sort: 'nome' }),
    ...extra,
  });
  const router = createMemoryRouter(criarRotas({ fetch: servidor.fetch, navegarParaFora: vi.fn() }), { initialEntries: [caminho] });
  render(<RouterProvider router={router} />);
  return { router };
}

const GRUPOS: [string, string[]][] = [
  ['Conteúdo do app', ['Loja', 'Parceiros', 'Tags', 'Rede', 'Perto', 'Indicações']],
  ['Filas', ['Plaquinhas', 'Moderação', 'Perdidos e achados', 'Ajuda', 'Recados do site']],
  ['Comunicação e contas', ['Comunicados', 'Contas em exclusão']],
];

describe('menu lateral em tres grupos', () => {
  it('toda tela do painel esta num grupo nomeado, na ordem do handoff', async () => {
    montar('/loja');
    const nav = await screen.findByRole('navigation', { name: 'Seções' });
    const grupos = within(nav).getAllByRole('group');
    expect(grupos.map((g) => g.getAttribute('aria-labelledby') && document.getElementById(g.getAttribute('aria-labelledby')!)?.textContent)).toEqual(
      GRUPOS.map(([t]) => t),
    );
    GRUPOS.forEach(([titulo, itens]) => {
      const grupo = within(nav).getByRole('group', { name: titulo });
      expect(within(grupo).getAllByRole('link').map((l) => l.textContent)).toEqual(itens);
    });
  });

  it('so o item da tela aberta leva `aria-current="page"`, e o subitem ganha do pai', async () => {
    montar('/loja/tags');
    const nav = await screen.findByRole('navigation', { name: 'Seções' });
    await waitFor(() => expect(within(nav).getByRole('link', { name: 'Tags' })).toHaveAttribute('aria-current', 'page'));
    const atuais = within(nav)
      .getAllByRole('link')
      .filter((l) => l.getAttribute('aria-current') === 'page');
    expect(atuais.map((l) => l.textContent)).toEqual(['Tags']);
    expect(within(nav).getByRole('link', { name: 'Loja' })).not.toHaveAttribute('aria-current');
  });

  it('o contador de pendencias entra no nome acessivel; o numero visivel fica escondido do leitor', async () => {
    montar('/loja', {
      'GET /admin/site-contact-messages': json(200, { ...LISTA_VAZIA, pending_total: 2 }),
      'GET /admin/site-establishment-interest': json(200, { ...LISTA_VAZIA, pending_total: 1 }),
    });
    const nav = await screen.findByRole('navigation', { name: 'Seções' });
    const recados = await within(nav).findByRole('link', { name: 'Recados do site (3)' });
    const contador = recados.querySelector('.nav-contador');
    expect(contador).toHaveTextContent('3');
    expect(contador).toHaveAttribute('aria-hidden', 'true');
    // Plaquinhas nao tem contagem que a casca ja busque: fica sem contador.
    expect(within(nav).getByRole('link', { name: 'Plaquinhas' }).querySelector('.nav-contador')).toBeNull();
  });
});

describe('pecas de pagina', () => {
  it('a Tabela poe `scope="col"` em todo cabecalho e a legenda para leitor de tela', () => {
    render(
      <Tabela
        legenda="Itens de teste"
        colunas={[{ rotulo: 'Item' }, { rotulo: 'Situação', classe: 'w-status' }, { rotulo: 'Ações', oculto: true }]}
      >
        <tr>
          <th scope="row">Primeiro</th>
          <td>Ativo</td>
          <td />
        </tr>
      </Tabela>,
    );
    const tabela = screen.getByRole('table', { name: 'Itens de teste' });
    const cabecalhos = within(tabela).getAllByRole('columnheader');
    expect(cabecalhos).toHaveLength(3);
    for (const th of cabecalhos) expect(th).toHaveAttribute('scope', 'col');
    expect(within(tabela).getByRole('rowheader', { name: 'Primeiro' })).toHaveAttribute('scope', 'row');
  });

  it('as listas da Loja nomeiam cada linha com `th scope="row"`', async () => {
    montar('/loja/tags', {
      'GET /admin/store/tags': json(200, {
        items: [{ slug: 'tag-de-teste', label: 'Tag de teste', active: true, item_count: 0, version: 1 }],
        page: 1,
        limit: 20,
        total: 1,
        effective_sort: 'nome',
      }),
    });
    const tabela = await screen.findByRole('table', { name: 'Tags' });
    const linha = await within(tabela).findByRole('rowheader', { name: 'Tag de teste' });
    expect(linha).toHaveAttribute('scope', 'row');
    for (const th of within(tabela).getAllByRole('columnheader')) expect(th).toHaveAttribute('scope', 'col');
  });

  it('o cabecalho da pagina tem um h1, a descricao e o Voltar como link', () => {
    render(
      <MemoryRouter>
        <CabecalhoDaPagina titulo="Título" descricao="Descrição da tela." voltar={{ para: '/loja', rotulo: 'Voltar para a Loja' }} acoes={<button type="button">Ação</button>} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Título' })).toBeInTheDocument();
    expect(screen.getByText('Descrição da tela.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar para a Loja' })).toHaveAttribute('href', '/loja');
    expect(screen.getByRole('button', { name: 'Ação' })).toBeInTheDocument();
  });

  it('o cartao de secao e uma regiao nomeada pelo proprio titulo', () => {
    render(
      <CartaoDeSecao titulo="Sobre o item">
        <span>campo</span>
      </CartaoDeSecao>,
    );
    expect(screen.getByRole('region', { name: 'Sobre o item' })).toHaveTextContent('campo');
  });

  it('o cartao Situacao lista o que falta e some com a lista quando nao falta nada', () => {
    const { rerender } = render(
      <CartaoSituacao selo={<SeloDeStatus tom="cinza">Rascunho</SeloDeStatus>} faltas={['Nome', 'Categoria']} acoes={<button type="button">Publicar</button>} nota="Nota." />,
    );
    const cartao = screen.getByRole('complementary', { name: 'Situação' });
    expect(within(cartao).getByText('Para publicar, falta preencher:')).toBeInTheDocument();
    expect(within(cartao).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Nome', 'Categoria']);
    rerender(<CartaoSituacao faltas={[]} acoes={<button type="button">Publicar</button>} />);
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('o asterisco de obrigatorio muda de cor sem mudar o nome acessivel do campo', () => {
    render(
      <>
        <label htmlFor="campo">
          <Rotulo texto="Nome *" />
        </label>
        <input id="campo" />
      </>,
    );
    expect(screen.getByLabelText('Nome *')).toBeInTheDocument();
    expect(document.querySelector('.obrigatorio')).toHaveTextContent('*');
  });

  it('iniciais: primeira e ultima palavra, em caixa alta', () => {
    expect(iniciais('Casa do Bicho')).toBe('CB');
    expect(iniciais('loja')).toBe('L');
    expect(iniciais('  ')).toBe('');
  });
});

describe('foco visivel', () => {
  const css = (arquivo: string) => readFileSync(path.resolve(import.meta.dirname, '../src/theme', arquivo), 'utf8');

  it('todo elemento focavel ganha o anel de foco do tema', () => {
    const base = css('base.css');
    expect(base).toMatch(/:focus-visible\s*\{\s*outline:\s*var\(--bichu-focus-width\) solid var\(--bichu-cor-focus-ring\);/);
  });

  it('quem tira o contorno do campo devolve o anel no recipiente', () => {
    const componentes = css('componentes.css');
    // Cada regra que zera `outline` tem de ter, no mesmo arquivo, a regra que
    // desenha o anel em volta (o recipiente com `:focus-within` ou `:has`).
    const devolucoes: Record<string, RegExp> = {
      '.busca input': /\.busca:focus-within\s*\{[^}]*outline:\s*var\(--bichu-focus-width\)/,
      '.ordem select': /\.ordem:focus-within\s*\{[^}]*outline:\s*var\(--bichu-focus-width\)/,
      '.check:has(input:focus-visible) input': /\.check:has\(input:focus-visible\)\s*\{[^}]*outline:\s*var\(--bichu-focus-width\)/,
    };
    const zeradas = [...componentes.matchAll(/([^{}]+)\{[^}]*outline:\s*(?:none|0)\s*;[^}]*\}/g)].map((m) => m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim());
    expect(zeradas.sort()).toEqual(Object.keys(devolucoes).sort());
    for (const regra of Object.values(devolucoes)) expect(componentes).toMatch(regra);
  });
});
