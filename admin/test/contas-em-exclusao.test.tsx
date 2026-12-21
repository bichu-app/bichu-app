/**
 * CONTAS EM EXCLUSAO no painel (decisao do cliente de 19/12/2026): a lista das
 * contas que pediram para sair, as contagens e a ultima rodada do expurgo.
 *
 * | mexa em | reprova |
 * |---|---|
 * | tirar o item do menu | `o menu leva para a tela` |
 * | mostrar a rodada simulada como real | `a simulação fala no condicional` |
 * | esconder passo com linha, ou mostrar passo zerado | `a simulação fala no condicional` |
 * | mandar `state` com "Todas" | `o filtro vira state no contrato` |
 * | trocar "Conta excluída" pelo apelido antigo | `a lápide não tem nome` |
 * | pôr botão de reativar ou expurgar | `só leitura` |
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { Esquemas } from '../src/api/cliente.ts';
import { criarRotas } from '../src/rotas.tsx';
import { pagina } from './apoio/massa.ts';
import { criarServidorFalso, json, problema, SESSAO, type RequisicaoGravada, type Resposta, type Rota } from './apoio/servidor-falso.ts';

const DIA = 24 * 60 * 60 * 1000;

function conta(extra: Partial<Esquemas['AdminAccountDeletion']> = {}): Esquemas['AdminAccountDeletion'] {
  const pedida = Date.now() - 3 * DIA;
  return {
    handle: 'tutora_da_mel',
    requested_at: new Date(pedida).toISOString(),
    purge_due_at: new Date(pedida + 30 * DIA).toISOString(),
    purged_at: null,
    ...extra,
  };
}

function estado(extra: Partial<Esquemas['AdminAccountPurgeStatus']> = {}): Esquemas['AdminAccountPurgeStatus'] {
  return { enabled: false, counts: { waiting: 4, due: 1, purged: 2 }, last_run: null, ...extra };
}

const RODADA_SIMULADA: Esquemas['AdminAccountPurgeRun'] = {
  mode: 'dry_run',
  started_at: '2026-12-19T15:00:00Z',
  finished_at: '2026-12-19T15:00:02Z',
  examined: 1,
  purged: 1,
  failed: 0,
  objects: 3,
  steps: [
    { step: 'handles.pet:apagar', rows: 0 },
    { step: 'pet_photos:apagar', rows: 3 },
    { step: 'users:lapide', rows: 1 },
  ],
};

function montar(caminho: string, rotas: Record<string, Rota | Resposta>) {
  const servidor = criarServidorFalso({ 'GET /admin/session': json(200, SESSAO), ...rotas });
  const router = createMemoryRouter(criarRotas({ fetch: servidor.fetch, navegarParaFora: vi.fn() }), { initialEntries: [caminho] });
  render(<RouterProvider router={router} />);
  return { servidor, router, usuario: userEvent.setup() };
}

const listas = (r: RequisicaoGravada[]) => r.filter((x) => x.metodo === 'GET' && x.caminho === '/admin/account-deletions');

describe('Contas em exclusão (19/12/2026)', () => {
  it('o menu leva para a tela', async () => {
    const { router, usuario } = montar('/rede', {
      'GET /admin/network/events': json(200, pagina([])),
      'GET /admin/account-deletions': json(200, pagina([conta()])),
      'GET /admin/account-purge': json(200, estado()),
    });
    await usuario.click(await screen.findByRole('link', { name: 'Contas em exclusão' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/contas-em-exclusao'));
    expect(await screen.findByRole('heading', { name: 'Contas em exclusão', level: 1 })).toBeInTheDocument();
  });

  it('a lista mostra apelido, pedido, previsão e situação, e nada que identifique além do apelido', async () => {
    montar('/contas-em-exclusao', {
      'GET /admin/account-deletions': json(200, pagina([conta()])),
      'GET /admin/account-purge': json(200, estado()),
    });
    const linha = (await screen.findByText('@tutora_da_mel')).closest('tr');
    if (!linha) throw new Error('linha nao encontrada');
    expect(within(linha).getByText('Dentro do prazo')).toBeInTheDocument();
    expect(within(linha).getAllByText(/\d{2}\/\d{2}\/\d{4}/)).toHaveLength(2);
    expect(screen.getByRole('columnheader', { name: 'Expurgo previsto' })).toBeInTheDocument();
  });

  it('a lápide não tem nome, e a expurgada diz quando', async () => {
    montar('/contas-em-exclusao', {
      'GET /admin/account-deletions': json(
        200,
        pagina([conta({ handle: null, purged_at: '2026-12-10T12:00:00Z', requested_at: '2026-11-01T12:00:00Z', purge_due_at: '2026-12-01T12:00:00Z' })]),
      ),
      'GET /admin/account-purge': json(200, estado()),
    });
    const linha = (await screen.findByText('Conta excluída')).closest('tr');
    if (!linha) throw new Error('linha nao encontrada');
    expect(within(linha).getByText('Expurgada')).toBeInTheDocument();
    expect(within(linha).getByText(/em 10\/12\/2026/)).toBeInTheDocument();
  });

  it('o prazo vencido com o expurgo em simulação diz que nada sai', async () => {
    const pedida = Date.now() - 40 * DIA;
    montar('/contas-em-exclusao', {
      'GET /admin/account-deletions': json(
        200,
        pagina([conta({ requested_at: new Date(pedida).toISOString(), purge_due_at: new Date(pedida + 30 * DIA).toISOString() })]),
      ),
      'GET /admin/account-purge': json(200, estado()),
    });
    expect(await screen.findByText('Em simulação')).toBeInTheDocument();
    expect(await screen.findByText('Prazo vencido: o expurgo está em simulação')).toBeInTheDocument();
  });

  it('o filtro vira state no contrato, e "Todas" não manda nada', async () => {
    const { servidor, usuario } = montar('/contas-em-exclusao', {
      'GET /admin/account-deletions': json(200, pagina([conta()])),
      'GET /admin/account-purge': json(200, estado()),
    });
    await screen.findByText('@tutora_da_mel');
    expect(listas(servidor.requisicoes).at(-1)?.busca.has('state')).toBe(false);
    await usuario.click(screen.getByRole('radio', { name: 'Expurgadas' }));
    await waitFor(() => expect(listas(servidor.requisicoes).at(-1)?.busca.get('state')).toBe('purged'));
    await usuario.click(screen.getByRole('radio', { name: 'Aguardando o expurgo' }));
    await waitFor(() => expect(listas(servidor.requisicoes).at(-1)?.busca.get('state')).toBe('pending'));
  });

  it('as contagens e o modo do expurgo aparecem', async () => {
    montar('/contas-em-exclusao', {
      'GET /admin/account-deletions': json(200, pagina([])),
      'GET /admin/account-purge': json(200, estado({ enabled: true, counts: { waiting: 7, due: 2, purged: 11 } })),
    });
    expect(await screen.findByText('Ligado')).toBeInTheDocument();
    // As contagens sao cartoes numa lista (visual de 19/12/2026): cada item diz
    // o rotulo e o numero, nesta ordem, para o leitor de tela.
    const contagens = screen.getByRole('list', { name: 'Contas em exclusão por situação' });
    const itens = within(contagens).getAllByRole('listitem');
    expect(itens).toHaveLength(3);
    expect(itens[0]).toHaveTextContent(/^Pediram há menos de 30 dias 7$/);
    expect(itens[1]).toHaveTextContent(/^Prazo vencido, ainda não expurgadas 2$/);
    expect(itens[2]).toHaveTextContent(/^Expurgadas 11$/);
    expect(screen.getByText(/O expurgo ainda não rodou/)).toBeInTheDocument();
  });

  it('a simulação fala no condicional, e só os tipos com registro aparecem', async () => {
    montar('/contas-em-exclusao', {
      'GET /admin/account-deletions': json(200, pagina([])),
      'GET /admin/account-purge': json(200, estado({ last_run: RODADA_SIMULADA })),
    });
    const resumo = await screen.findByText(/Última rodada/);
    expect(resumo.closest('p')).toHaveTextContent('em simulação: 1 conta examinada; 1 seria expurgada, 3 arquivos seriam apagados, 0 falhas.');
    const passos = screen.getByRole('table', { name: 'O que a última rodada apagaria, por tipo' });
    expect(within(passos).getByRole('row', { name: /Fotos de pet seriam apagadas 3/ })).toBeInTheDocument();
    expect(within(passos).getByRole('row', { name: /Dados da conta seriam esvaziadas \(lápide\) 1/ })).toBeInTheDocument();
    expect(within(passos).queryByText('Apelidos')).toBeNull();
  });

  it('a rodada real fala no passado', async () => {
    montar('/contas-em-exclusao', {
      'GET /admin/account-deletions': json(200, pagina([])),
      'GET /admin/account-purge': json(200, estado({ enabled: true, last_run: { ...RODADA_SIMULADA, mode: 'live' } })),
    });
    const resumo = await screen.findByText(/Última rodada/);
    expect(resumo.closest('p')).toHaveTextContent('para valer: 1 conta examinada; 1 expurgada, 3 arquivos apagados, 0 falhas.');
    expect(screen.getByRole('table', { name: 'O que a última rodada apagou, por tipo' })).toBeInTheDocument();
  });

  it('só leitura: nenhum botão de reativar, expurgar ou apagar, e nenhuma escrita sai', async () => {
    const { servidor } = montar('/contas-em-exclusao', {
      'GET /admin/account-deletions': json(200, pagina([conta()])),
      'GET /admin/account-purge': json(200, estado({ last_run: RODADA_SIMULADA })),
    });
    await screen.findByText('@tutora_da_mel');
    for (const nome of [/reativar/i, /expurgar/i, /apagar/i, /excluir/i]) {
      expect(screen.queryByRole('button', { name: nome })).toBeNull();
    }
    expect(servidor.requisicoes.filter((r) => r.metodo !== 'GET')).toHaveLength(0);
  });

  it('a falha do estado não derruba a lista, e tentar de novo recarrega', async () => {
    let falhar = true;
    const { usuario } = montar('/contas-em-exclusao', {
      'GET /admin/account-deletions': json(200, pagina([conta()])),
      'GET /admin/account-purge': () => (falhar ? problema(500, 'internal') : json(200, estado())),
    });
    expect(await screen.findByText('Não conseguimos carregar o estado do expurgo.')).toBeInTheDocument();
    expect(screen.getByText('@tutora_da_mel')).toBeInTheDocument();
    falhar = false;
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Em simulação')).toBeInTheDocument();
  });
});
