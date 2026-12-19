import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { Banner } from '../componentes/basicos.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { Icone, MarcaDaNavegacao, type NomeDoIcone } from '../componentes/Icone.tsx';
import { MenuDeAcoes } from '../componentes/MenuDeAcoes.tsx';
import { iniciais } from '../componentes/pagina.tsx';
import { useIndicacoesPendentes } from '../diretorio/fila.ts';
import { useDenunciasPendentes } from '../moderacao/fila.ts';
import { useDuvidasPendentes } from '../ajuda/fila.ts';
import { useRecadosPendentes } from '../recados/fila.ts';
import { useSessao } from '../sessao/ProvedorDeSessao.tsx';

interface ItemDaNavegacao {
  para: string;
  rotulo: string;
  icone: NomeDoIcone;
  sub?: boolean;
  ativo: (caminho: string) => boolean;
}

const eSubDaLoja = (c: string) => c.startsWith('/loja/parceiros') || c.startsWith('/loja/tags');

const ehSubDoPerto = (c: string) => c.startsWith('/perto/indicacoes');

/**
 * O menu em tres grupos, na ordem do handoff de 19/12/2026. Toda tela que o
 * painel tem esta aqui; tela nova entra no grupo que lhe cabe.
 */
const GRUPOS: { titulo: string; itens: ItemDaNavegacao[] }[] = [
  {
    titulo: 'Conteúdo do app',
    itens: [
      { para: '/loja', rotulo: 'Loja', icone: 'sacola', ativo: (c) => (c === '/loja' || c.startsWith('/loja/')) && !eSubDaLoja(c) },
      { para: '/loja/parceiros', rotulo: 'Parceiros', icone: 'open', sub: true, ativo: (c) => c.startsWith('/loja/parceiros') },
      { para: '/loja/tags', rotulo: 'Tags', icone: 'etiqueta', sub: true, ativo: (c) => c.startsWith('/loja/tags') },
      { para: '/rede', rotulo: 'Rede', icone: 'comunidade', ativo: (c) => c === '/rede' || c.startsWith('/rede/') },
      { para: '/perto', rotulo: 'Perto', icone: 'pino', ativo: (c) => c === '/perto' || c.startsWith('/perto/') && !ehSubDoPerto(c) },
      { para: '/perto/indicacoes', rotulo: 'Indicações', icone: 'estrela', sub: true, ativo: (c) => c.startsWith('/perto/indicacoes') },
    ],
  },
  {
    titulo: 'Filas',
    itens: [
      { para: '/plaquinhas', rotulo: 'Plaquinhas', icone: 'plaquinha', ativo: (c) => c === '/plaquinhas' || c.startsWith('/plaquinhas/') },
      { para: '/moderacao', rotulo: 'Moderação', icone: 'escudo', ativo: (c) => c === '/moderacao' || c.startsWith('/moderacao/') },
      { para: '/perdidos', rotulo: 'Perdidos e achados', icone: 'lupa', ativo: (c) => c === '/perdidos' || c.startsWith('/perdidos/') },
      { para: '/ajuda', rotulo: 'Ajuda', icone: 'ajuda', ativo: (c) => c === '/ajuda' || c.startsWith('/ajuda/') },
      { para: '/recados', rotulo: 'Recados do site', icone: 'balao', ativo: (c) => c === '/recados' || c.startsWith('/recados/') },
    ],
  },
  {
    titulo: 'Comunicação e contas',
    itens: [
      { para: '/comunicados', rotulo: 'Comunicados', icone: 'megafone', ativo: (c) => c === '/comunicados' || c.startsWith('/comunicados/') },
      {
        para: '/contas-em-exclusao',
        rotulo: 'Contas em exclusão',
        icone: 'lixeira',
        ativo: (c) => c === '/contas-em-exclusao' || c.startsWith('/contas-em-exclusao/'),
      },
    ],
  },
];

/** Id de DOM do titulo do grupo: sem espaco nem acento. */
function idDoGrupo(titulo: string): string {
  return `nav-grupo-${titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')}`;
}

function avisoDoItem(
  para: string,
  indicacoes: number | undefined,
  denuncias: number | undefined,
  duvidas: number | undefined,
  recados: number | undefined,
): number | undefined {
  if (para === '/perto/indicacoes') return indicacoes ? indicacoes : undefined;
  if (para === '/moderacao') return denuncias ? denuncias : undefined;
  if (para === '/ajuda') return duvidas ? duvidas : undefined;
  if (para === '/recados') return recados ? recados : undefined;
  return undefined;
}

/**
 * A casca de toda tela autenticada: menu lateral fixo de 248 em tres grupos
 * (skin de 19/12/2026), que vira trilho de icones abaixo de 1024; o rodape
 * mostra so o nome de exibicao (BO-1) e abre o menu da conta.
 *
 * O contador de pendencias usa SO o que a casca ja buscava (indicacoes,
 * denuncias, duvidas e recados); item sem essa contagem fica sem contador.
 */
export function Casca() {
  const { nome, avisoDoTeto, sair, sairDeTodas, api } = useSessao();
  const indicacoesPendentes = useIndicacoesPendentes(api);
  const denunciasPendentes = useDenunciasPendentes(api);
  const duvidasPendentes = useDuvidasPendentes(api);
  const recadosPendentes = useRecadosPendentes(api);
  const { pathname } = useLocation();
  const [confirmarTodas, setConfirmarTodas] = useState(false);
  const [saindoDeTodas, setSaindoDeTodas] = useState(false);
  const [falhaAoSair, setFalhaAoSair] = useState(false);

  return (
    <div className="app">
      <nav className="nav" aria-label="Seções">
        <div className="marca">
          <MarcaDaNavegacao />
          <span className="t-overline c-sec">Backoffice</span>
        </div>
        <div className="nav-grupos">
          {GRUPOS.map((grupo) => (
            <div key={grupo.titulo} role="group" aria-labelledby={idDoGrupo(grupo.titulo)}>
              <span className="nav-grupo-titulo" id={idDoGrupo(grupo.titulo)}>
                {grupo.titulo}
              </span>
              <ul>
                {grupo.itens.map((item) => {
                  const ativo = item.ativo(pathname);
                  const aviso = avisoDoItem(
                    item.para,
                    indicacoesPendentes,
                    denunciasPendentes,
                    duvidasPendentes,
                    recadosPendentes,
                  );
                  const rotulo = aviso === undefined ? item.rotulo : `${item.rotulo} (${aviso})`;
                  return (
                    <li key={item.para}>
                      <Link
                        to={item.para}
                        className={item.sub ? 'navitem sub' : 'navitem'}
                        aria-current={ativo ? 'page' : undefined}
                        data-cy={`nav-${item.rotulo.toLowerCase()}`}
                        title={rotulo}
                      >
                        <Icone nome={item.icone} />
                        <span className="rot">
                          {item.rotulo}
                          {aviso !== undefined && (
                            <>
                              {' '}
                              <span className="sr">({aviso})</span>
                            </>
                          )}
                        </span>
                        {aviso !== undefined && (
                          <span className="nav-contador" aria-hidden="true">
                            {aviso}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <div className="conta">
          <div className="conta-menu-wrap">
            <MenuDeAcoes
              rotuloDoBotao={`Conta de ${nome}`}
              titulo={`Conta de ${nome}`}
              classeDoBotao="ident ident-btn"
              classeDoMenu="menu menu-conta"
              conteudoDoBotao={
                <>
                  <span className="avatar" aria-hidden="true">
                    {iniciais(nome)}
                  </span>
                  <span className="nm">{nome}</span>
                  <Icone nome="expand" tamanho="s20" />
                </>
              }
              itens={[
                { rotulo: 'Sair', icone: 'logout', aoEscolher: () => void sair() },
                { rotulo: 'Sair de todas as sessões', icone: 'logout', aoEscolher: () => setConfirmarTodas(true) },
              ]}
            />
          </div>
          <button type="button" className="ibtn" data-cy="sair" title="Sair" aria-label="Sair" onClick={() => void sair()}>
            <Icone nome="logout" />
          </button>
        </div>
      </nav>
      <main className="main" id="conteudo">
        <Banner tipo="info" className="estreita">
          Esta janela é estreita para o backoffice. Aumente a janela do navegador ou use um computador.
        </Banner>
        {avisoDoTeto && (
          <Banner tipo="alerta">Sua sessão termina em 10 minutos. Salve o que estiver fazendo; depois, entre de novo.</Banner>
        )}
        <Outlet />
      </main>
      {confirmarTodas && (
        <Dialogo titulo="Sair de todas as sessões?" aoFechar={saindoDeTodas ? undefined : () => setConfirmarTodas(false)}>
          <p className="t-body c-sec">
            Encerra o backoffice em todos os navegadores e computadores em que você entrou, inclusive neste. Depois, é preciso
            entrar de novo.
          </p>
          {falhaAoSair && (
            <Banner tipo="erro">Não conseguimos falar com o servidor. Confira a internet e tente de novo.</Banner>
          )}
          <div className="acoes">
            <button type="button" className="btn sec" data-foco-inicial onClick={() => setConfirmarTodas(false)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn pri"
              aria-busy={saindoDeTodas || undefined}
              onClick={() => {
                setSaindoDeTodas(true);
                setFalhaAoSair(false);
                sairDeTodas().catch(() => {
                  setFalhaAoSair(true);
                  setSaindoDeTodas(false);
                });
              }}
            >
              {saindoDeTodas && <span className="spin" aria-hidden="true" />}
              Sair de todas
            </button>
          </div>
        </Dialogo>
      )}
    </div>
  );
}
