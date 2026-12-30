import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { criarRotas } from '../src/rotas.tsx';
import { item, pagina, parceiro, tag } from './apoio/massa.ts';
import { criarServidorFalso, json, problema, SESSAO, type Resposta, type Rota } from './apoio/servidor-falso.ts';

function montar(caminho: string, rotas: Record<string, Rota | Resposta>) {
  const servidor = criarServidorFalso({ 'GET /admin/session': json(200, SESSAO), ...rotas });
  const router = createMemoryRouter(criarRotas({ fetch: servidor.fetch, navegarParaFora: vi.fn() }), { initialEntries: [caminho] });
  render(<RouterProvider router={router} />);
  return { servidor, router };
}

const ITENS = [
  item(),
  item({
    slug: 'arranhador-sisal',
    title: 'Arranhador de sisal para gatos',
    category: 'toy',
    species: ['cat'],
    price: { amount: 7490, currency: 'BRL', checked_at: '2026-08-12', valid_until: '2026-09-11' },
    price_status: 'vencido',
    version: 7,
  }),
  item({ slug: 'coleira', title: 'Coleira refletiva', category: 'accessory', species: ['dog', 'cat'], price: null, price_status: 'sem_preco', publication_state: 'draft' }),
];

describe('3 · Loja: lista', () => {
  it('mostra preco, selo, contagem e ordena por "Atualizados por ultimo" por padrao', async () => {
    const { servidor } = montar('/loja', { 'GET /admin/store/items': json(200, { ...pagina(ITENS), effective_sort: 'atualizado' }) });
    expect(await screen.findByText('3 produtos')).toBeInTheDocument();
    const linhas = screen.getAllByRole('row').slice(1);
    expect(within(linhas[0]!).getByText('R$ 189,90')).toBeInTheDocument();
    expect(within(linhas[0]!).getByText('consultado em 15/09/2026')).toBeInTheDocument();
    expect(within(linhas[1]!).getByText('Preço vencido')).toBeInTheDocument();
    expect(within(linhas[1]!).getByText('Publicado')).toBeInTheDocument();
    expect(within(linhas[2]!).getByText('Sem preço de referência')).toBeInTheDocument();
    expect(within(linhas[2]!).getByText('Rascunho')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mais ações para Coleira refletiva' })).toBeInTheDocument();
    const q = servidor.requisicoes.find((r) => r.caminho === '/admin/store/items')!.busca;
    expect(q.get('sort')).toBe('atualizado');
    expect(q.get('limit')).toBe('20');
  });

  it('3.3 vazia: estado vazio com Novo produto, e a barra some', async () => {
    montar('/loja', { 'GET /admin/store/items': json(200, { ...pagina([]), effective_sort: 'atualizado' }) });
    expect(await screen.findByText('A Loja ainda não tem produtos')).toBeInTheDocument();
    expect(screen.getByText('Cadastre o primeiro. Ele aparece no app quando for publicado.')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Buscar pelo nome do produto')).toBeNull();
  });

  it('filtros na URL: Retirados, Preco vencido e "Preco vencido primeiro"', async () => {
    const { servidor, router } = montar('/loja?filtro=vencido&ordem=validade&q=ra%C3%A7%C3%A3o', {
      'GET /admin/store/items': json(200, { ...pagina([ITENS[1]!]), effective_sort: 'validade' }),
    });
    expect(await screen.findByText('1 produto com “ração” em Preço vencido')).toBeInTheDocument();
    let q = servidor.requisicoes.find((r) => r.caminho === '/admin/store/items')!.busca;
    expect(q.get('price_status')).toBe('vencido');
    expect(q.get('publication_state')).toBeNull();
    expect(q.get('sort')).toBe('validade');
    expect(q.get('q')).toBe('ração');

    fireEvent.click(screen.getByRole('radio', { name: 'Retirados' }));
    await waitFor(() => expect(router.state.location.search).toContain('filtro=retired'));
    await waitFor(() => {
      q = servidor.requisicoes.filter((r) => r.caminho === '/admin/store/items').at(-1)!.busca;
      expect(q.get('publication_state')).toBe('retired');
    });
    expect(q.get('price_status')).toBeNull();
    expect(screen.getByRole('button', { name: 'Limpar busca e filtro' })).toBeInTheDocument();
  });

  it('ordem "Seleção do Bichu": pede sort=curadoria e cada linha mostra a ordem do produto', async () => {
    const { servidor } = montar('/loja?ordem=curadoria', {
      'GET /admin/store/items': json(200, { ...pagina([item({ sort_order: 2 }), { ...ITENS[1]!, sort_order: 10 }]), effective_sort: 'curadoria' }),
    });
    expect(await screen.findByText('2 produtos')).toBeInTheDocument();
    const q = servidor.requisicoes.find((r) => r.caminho === '/admin/store/items')!.busca;
    expect(q.get('sort')).toBe('curadoria');
    expect(screen.getByRole('combobox', { name: /Ordenar/ })).toHaveValue('curadoria');
    const linhas = screen.getAllByRole('row').slice(1);
    expect(within(linhas[0]!).getByText(/· Ordem 2$/)).toBeInTheDocument();
    expect(within(linhas[1]!).getByText(/· Ordem 10$/)).toBeInTheDocument();
  });

  it('sem resultado diz o que falta e o botao diz o que limpa', async () => {
    montar('/loja?filtro=vencido', { 'GET /admin/store/items': json(200, { ...pagina([]), effective_sort: 'atualizado' }) });
    expect(await screen.findByText('Nenhum produto em Preço vencido.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Limpar filtro' }).length).toBeGreaterThan(0);
  });

  it('erro ao carregar: banner com Atualizar, que recarrega a lista', async () => {
    let falhar = true;
    montar('/loja', {
      'GET /admin/store/items': () => (falhar ? problema(500, 'internal') : json(200, { ...pagina(ITENS), effective_sort: 'atualizado' })),
    });
    expect(await screen.findByText('Não conseguimos carregar os produtos.')).toBeInTheDocument();
    falhar = false;
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
    expect(await screen.findByText('3 produtos')).toBeInTheDocument();
  });

  it('Renovar consulta pede o preco de novo e manda centavos com a data de hoje', async () => {
    const { servidor } = montar('/loja', {
      'GET /admin/store/items': json(200, { ...pagina(ITENS), effective_sort: 'atualizado' }),
      'PATCH /admin/store/items/{itemSlug}': ({ corpo }) => json(200, item({ slug: 'arranhador-sisal', title: 'Arranhador de sisal para gatos', ...(corpo as object), version: 8 })),
    });
    await screen.findByText('3 produtos');
    fireEvent.click(screen.getByRole('button', { name: 'Renovar consulta' }));
    const dialogo = screen.getByRole('alertdialog', { name: 'Renovar a consulta de preço' });
    const campo = within(dialogo).getByLabelText('Preço (R$)');
    expect(campo).toHaveValue('74,90');
    expect(campo).toHaveFocus();
    fireEvent.change(campo, { target: { value: 'abc' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Renovar' }));
    expect(campo).toHaveAccessibleDescription('Informe o preço em reais, por exemplo 89,90.');
    fireEvent.change(campo, { target: { value: '79,90' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Renovar' }));
    expect(await screen.findByText('Alterações salvas.')).toBeInTheDocument();
    const patch = servidor.requisicoes.find((r) => r.metodo === 'PATCH')!;
    expect(patch.cabecalhos.get('If-Match')).toBe('"7"');
    const corpo = patch.corpo as { price: { amount: number; currency: string; checked_at: string } };
    expect(corpo.price.amount).toBe(7990);
    expect(corpo.price.currency).toBe('BRL');
    expect(corpo.price.checked_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('menu do rascunho publica com If-Match', async () => {
    const { servidor } = montar('/loja', {
      'GET /admin/store/items': json(200, { ...pagina(ITENS), effective_sort: 'atualizado' }),
      'PUT /admin/store/items/{itemSlug}/publication': json(200, item({ slug: 'coleira', title: 'Coleira refletiva', publication_state: 'published' })),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Mais ações para Coleira refletiva' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Editar', 'Publicar']);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Publicar' }));
    expect(await screen.findByText('Produto publicado. Ele já aparece na Loja do app.')).toBeInTheDocument();
    expect(servidor.requisicoes.find((r) => r.metodo === 'PUT')?.caminho).toBe('/admin/store/items/coleira/publication');
  });
});

describe('5 · Parceiros', () => {
  it('lista e cadastra: o identificador sai do nome e vai no corpo (slug obrigatorio no contrato)', async () => {
    const { servidor } = montar('/loja/parceiros', {
      'GET /admin/store/partners': json(200, pagina([parceiro(), parceiro({ slug: 'emporio-focinho', name: 'Empório Focinho', active: false, item_count: 0 })])),
      'POST /admin/store/partners': json(201, parceiro({ slug: 'casa-do-bicho-lapa' })),
    });
    expect(await screen.findByText('2 parceiros')).toBeInTheDocument();
    expect(screen.getByText('Inativo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Novo parceiro' }));
    fireEvent.change(await screen.findByLabelText('Nome *'), { target: { value: 'Casa do Bicho Lapa' } });
    expect(screen.getByLabelText('Identificador *')).toHaveValue('casa-do-bicho-lapa');
    // **O SENTIDO DESTE CASO INVERTEU EM 17/10.** Ate entao o campo pedia o
    // nome pelado e RECUSAVA a URL completa; o padrao do cliente e o oposto,
    // e e o nome pelado que para agora.
    fireEvent.change(screen.getByLabelText('Site do parceiro *'), { target: { value: 'casadobicholapa.com.br' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar parceiro' }));
    // A frase DESCREVE o padrao em vez de exemplificar com um host, e isso e
    // decisao registrada em `src/endereco/enderecos.ts` ("Sem exemplo com
    // host: o site do parceiro nao tem um host de terceiro que caiba em
    // configuracao"). `MENSAGEM_DO_SITE` e um mapa estatico de `code` para
    // texto: nao ha de onde sair o host do parceiro -- e aqui o exemplo
    // antigo trazia o de OUTRO parceiro, nao o que esta sendo cadastrado.
    expect(await screen.findByLabelText('Site do parceiro *')).toHaveAccessibleDescription(
      'Escreva o endereço completo do site, começando com https://.',
    );
    // A barra final e aceita e descartada: e o que o navegador mostra ao
    // copiar um endereco, e recusa-la seria o rigor que travou o cliente hoje.
    fireEvent.change(screen.getByLabelText('Site do parceiro *'), { target: { value: 'https://casadobicholapa.com.br/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar parceiro' }));
    await waitFor(() => expect(servidor.requisicoes.some((r) => r.metodo === 'POST')).toBe(true));
    expect(servidor.requisicoes.find((r) => r.metodo === 'POST')?.corpo).toEqual({
      slug: 'casa-do-bicho-lapa',
      name: 'Casa do Bicho Lapa',
      site_url: 'https://casadobicholapa.com.br/',
      sort_order: 0,
    });
  });

  // ISCA -- em `endereco/enderecos.ts`, em `mensagemDoSite`, devolva
  // `MENSAGEM_DO_SITE[code]` logo no comeco. O `http://` volta a receber a
  // frase do endereco sem esquema, e o `https://.` a frase do espaco; os
  // dois reprovam.
  it('o site do parceiro recusa pelo MOTIVO, e nao por `code`: dois deles cobrem dois motivos', async () => {
    montar('/loja/parceiros/novo', { 'POST /admin/store/partners': json(201, parceiro()) });
    const campo = await screen.findByLabelText('Site do parceiro *');
    // Sem esquema nenhum: a frase ENSINA o padrao.
    fireEvent.change(campo, { target: { value: 'casadobicholapa.com.br' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar parceiro' }));
    expect(campo).toHaveAccessibleDescription('Escreva o endereço completo do site, começando com https://.');

    // Com `http://` a pessoa JA escreveu um esquema, so nao o certo: mandar
    // "escreva o endereço completo" responderia outra pergunta. E a mesma
    // distincao que o servidor faz no ponto da recusa
    // (`errosDoEnderecoCompleto`), e que o `code` sozinho nao carrega.
    fireEvent.change(campo, { target: { value: 'http://casadobicholapa.com.br' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar parceiro' }));
    expect(campo).toHaveAccessibleDescription('Troque http:// por https://.');

    // O outro `code` dividido: `site_url_invalid` e espaco no meio OU host
    // nenhum. `https://.` nao tem espaco algum -- dizer "não pode ter espaço"
    // mandaria a pessoa procurar o que nao existe.
    fireEvent.change(campo, { target: { value: 'casa do bicho.com.br' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar parceiro' }));
    expect(campo).toHaveAccessibleDescription('Confira o endereço: ele não pode ter espaço.');

    fireEvent.change(campo, { target: { value: 'https://.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar parceiro' }));
    expect(campo).toHaveAccessibleDescription('Escreva o endereço completo do site, começando com https://.');

    // E as outras recusas continuam com o motivo real, cada uma a sua.
    for (const [site, frase] of [
      ['https://u:s@casadobicholapa.com.br', 'Tire o usuário e a senha do endereço.'],
      ['https://203.0.113.5', 'Use o endereço do site, e não um número de IP.'],
      ['https://servidor.local', 'O endereço precisa ser de um site público.'],
    ] as const) {
      fireEvent.change(campo, { target: { value: site } });
      fireEvent.click(screen.getByRole('button', { name: 'Cadastrar parceiro' }));
      expect(campo).toHaveAccessibleDescription(frase);
    }
  });

  it('edita mandando so o que mudou, com If-Match', async () => {
    const { servidor } = montar('/loja/parceiros/pet-center-aurora', {
      'GET /admin/store/partners/{partnerSlug}': json(200, parceiro(), { ETag: '"3"' }),
      'PATCH /admin/store/partners/{partnerSlug}': json(200, parceiro({ active: false })),
      'GET /admin/store/partners': json(200, pagina([parceiro()])),
    });
    fireEvent.click(await screen.findByLabelText('Inativo'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(servidor.requisicoes.some((r) => r.metodo === 'PATCH')).toBe(true));
    const patch = servidor.requisicoes.find((r) => r.metodo === 'PATCH')!;
    expect(patch.corpo).toEqual({ active: false });
    expect(patch.cabecalhos.get('If-Match')).toBe('"3"');
  });
});

describe('ISCA: cada campo do parceiro entra no PATCH; sem mudança, "Nada mudou"', () => {
  const rotas = () => ({
    'GET /admin/store/partners/{partnerSlug}': json(200, parceiro(), { ETag: '"3"' }),
    'PATCH /admin/store/partners/{partnerSlug}': json(200, parceiro()),
    'GET /admin/store/partners': json(200, pagina([parceiro()])),
  });
  const casos: Array<[string, () => void, Record<string, unknown>]> = [
    ['nome', () => fireEvent.change(screen.getByLabelText('Nome *'), { target: { value: 'Pet Center Aurora Lapa' } }), { name: 'Pet Center Aurora Lapa' }],
    ['identificador', () => fireEvent.change(screen.getByLabelText('Identificador *'), { target: { value: 'aurora-lapa' } }), { slug: 'aurora-lapa' }],
    ['site', () => fireEvent.change(screen.getByLabelText('Site do parceiro *'), { target: { value: 'https://aurora.com.br' } }), { site_url: 'https://aurora.com.br' }],
    ['ordem', () => fireEvent.change(screen.getByLabelText('Ordem na Loja'), { target: { value: '5' } }), { sort_order: 5 }],
    ['situação', () => fireEvent.click(screen.getByLabelText('Inativo')), { active: false }],
  ];
  it.each(casos)('%s', async (_nome, editar, esperado) => {
    const { servidor } = montar('/loja/parceiros/pet-center-aurora', rotas());
    await screen.findByLabelText('Nome *');
    editar();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(servidor.requisicoes.some((r) => r.metodo === 'PATCH')).toBe(true));
    expect(servidor.requisicoes.find((r) => r.metodo === 'PATCH')?.corpo).toMatchObject(esperado);
  });

  it('salvar sem mudar nada não envia e diz "Nada mudou", e não "Alterações salvas"', async () => {
    const { servidor } = montar('/loja/parceiros/pet-center-aurora', rotas());
    await screen.findByLabelText('Nome *');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(await screen.findByText('Nada mudou. Altere algum campo antes de salvar.')).toBeInTheDocument();
    expect(screen.queryByText('Alterações salvas.')).toBeNull();
    expect(servidor.requisicoes.some((r) => r.metodo === 'PATCH')).toBe(false);
  });
});

describe('6 · Tags', () => {
  it('conta ativas e inativas, desativa e renomeia pelo contrato', async () => {
    const ativas = [tag('adulto', { item_count: 3 }), tag('filhote')];
    const { servidor } = montar('/loja/tags', {
      'GET /admin/store/tags': ({ busca }) => {
        if (busca.get('limit') === '1') return json(200, { ...pagina([]), total: busca.get('active') === 'true' ? 2 : 1 });
        return json(200, pagina([...ativas, tag('sem grãos', { active: false, item_count: 0 })]));
      },
      'PATCH /admin/store/tags/{tagSlug}': ({ corpo }) => json(200, { ...tag('adulto', { item_count: 3 }), ...(corpo as object), version: 2 }),
    });
    expect(await screen.findByText('2 de 40 tags ativas · 1 inativa')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Desativar a tag adulto' }));
    expect(await screen.findByText(/Tag “adulto” desativada\. Ela some do app/)).toBeInTheDocument();
    let patch = servidor.requisicoes.filter((r) => r.metodo === 'PATCH').at(-1)!;
    expect(patch.corpo).toEqual({ active: false });
    expect(patch.cabecalhos.get('If-Match')).toBe('"1"');

    fireEvent.click(screen.getByRole('button', { name: 'Renomear a tag filhote' }));
    const dialogo = screen.getByRole('alertdialog', { name: 'Renomear a tag “filhote”' });
    fireEvent.change(within(dialogo).getByLabelText('Nome da tag'), { target: { value: 'x' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Renomear' }));
    expect(within(dialogo).getByLabelText('Nome da tag')).toHaveAccessibleDescription('Use de 2 a 24 caracteres.');
    fireEvent.change(within(dialogo).getByLabelText('Nome da tag'), { target: { value: 'Filhotes' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Renomear' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    patch = servidor.requisicoes.filter((r) => r.metodo === 'PATCH').at(-1)!;
    expect(patch.caminho).toBe('/admin/store/tags/filhote');
    expect(patch.corpo).toEqual({ label: 'Filhotes' });
  });

  it('com 40 ativas, Criar tag fica inativo e o banner explica', async () => {
    montar('/loja/tags', {
      'GET /admin/store/tags': ({ busca }) =>
        busca.get('limit') === '1' ? json(200, { ...pagina([]), total: busca.get('active') === 'true' ? 40 : 0 }) : json(200, pagina([tag('adulto')])),
    });
    expect(await screen.findByText('Há 40 tags ativas, o limite. Para criar outra, desative uma que não é usada.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar tag' })).toBeDisabled();
  });
});
