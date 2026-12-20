import { useEffect, useState, type ReactNode } from 'react';

import { Banner, EstadoVazio, LinhasCarregando } from './basicos.tsx';
import type { EstadoDaLista } from './lista.ts';

/**
 * O que a casca LE do estado da lista -- e nunca os itens em si.
 *
 * `EstadoDaLista<T>` entra aqui direto: `T[]` serve como `readonly unknown[]`, e
 * `carregandoMais` e opcional porque so a fase `pronto` o tem. A casca nao e
 * generica em `T` porque nao desenha linha nenhuma: quem desenha a linha e a
 * fila, que e quem conhece o dominio.
 */
export interface EstadoVistoPelaCasca {
  fase: EstadoDaLista<unknown>['fase'];
  itens: readonly unknown[];
  total: number;
  carregandoMais?: boolean;
}

/**
 * O cabecalho que abre toda fila: o titulo e o que a tela faz, em prosa. Na
 * skin de 19/12/2026 e o mesmo cabecalho de pagina das listas (`pghead`, titulo
 * carmim): a prosa vem como paragrafos, por isso nao passa pelo
 * `CabecalhoDaPagina`, que embrulha a descricao num `<p>` so.
 */
export function CabecalhoDaFila({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <header className="pghead">
      <div>
        <h1 className="t-headline">{titulo}</h1>
        {children}
      </div>
    </header>
  );
}

/**
 * O par de banners da fila: o sucesso da ultima acao, com `Fechar`, e a falha
 * da linha, sem.
 *
 * Os dois moram em estado LOCAL da tela -- e e isso que separa a fila da lista
 * de cadastro, onde o aviso vem da navegacao (`useAvisoDaNavegacao`). A falha
 * nao oferece `Fechar` porque ela sai sozinha na proxima tentativa.
 */
export function AvisosDaFila({
  aviso,
  aoFecharAviso,
  falha,
}: {
  aviso: string | undefined;
  aoFecharAviso: () => void;
  falha: string | undefined;
}) {
  return (
    <>
      {aviso !== undefined && (
        <Banner tipo="ok" aoFechar={aoFecharAviso}>
          {aviso}
        </Banner>
      )}
      {falha !== undefined && <Banner tipo="erro">{falha}</Banner>}
    </>
  );
}

/**
 * A carga que falhou, com `Tentar de novo`.
 *
 * A guarda da fase mora DENTRO: era ela, repetida nas tres filas, que decidia
 * se o banner aparecia, e deixa-la fora seria manter a copia na linha de cima.
 * O texto nao e parametro porque as tres diziam a MESMA frase.
 */
export function ErroDaFila({
  estado,
  aoTentarDeNovo,
}: {
  estado: EstadoVistoPelaCasca;
  aoTentarDeNovo: () => void;
}) {
  if (estado.fase !== 'erro') return null;
  return (
    <Banner
      tipo="erro"
      acao={
        <button type="button" className="btn ghost sm" onClick={aoTentarDeNovo}>
          Tentar de novo
        </button>
      }
    >
      Não conseguimos carregar a fila.
    </Banner>
  );
}

/**
 * A tabela da fila: o cabecalho tirado de `colunas` e o esqueleto de carga.
 *
 * A chave do `<th>` leva o indice porque a coluna de acoes de uma das filas tem
 * rotulo vazio, e duas colunas vazias dariam chave repetida. As linhas entram
 * como `children`: a casca nao conhece o dominio e nao desenha linha.
 *
 * `colunas` SERVE A DOIS USOS COM CONTRATOS DIFERENTES, e e por isso que o
 * `.slice(1)` abaixo mora aqui:
 *
 * - o CABECALHO quer a lista inteira -- um `<th>` por coluna;
 * - `LinhasCarregando` desenha UMA CELULA FIXA (a da identidade, com miniatura
 *   e duas tarjas) e MAIS uma por entrada de `colunas`, entao ela quer so as
 *   colunas DEPOIS da primeira.
 *
 * Passar a lista inteira aos dois dava um esqueleto com uma celula a mais que o
 * cabecalho, e a tabela saltava na troca do esqueleto pelo dado (corrigido em
 * 01/11/2026; o defeito vinha da refatoracao da casca).
 *
 * O CONSERTO E AQUI, e nao nos outros dois lugares onde ele caberia:
 *
 * - NAO em `LinhasCarregando`: o contrato dela esta certo, e a familia LISTA
 *   (8 telas) ja lhe passa o recorte certo. Mexer na peca moveria 8 telas
 *   corretas para consertar 3;
 * - NAO nos tres pontos de chamada: eles entregam UMA lista que esta casca usa
 *   para os DOIS usos. Recortar la tiraria a primeira coluna do CABECALHO
 *   tambem -- trocaria este defeito por um pior.
 *
 * Esta casca e o unico lugar que conhece os dois usos, entao e dela a traducao
 * entre os dois contratos. O numero esta preso em
 * `admin/test/casca-de-fila.test.tsx`, no caso `o esqueleto so aparece
 * carregando`.
 */
export function TabelaDaFila({
  colunas,
  estado,
  legenda,
  children,
}: {
  colunas: string[];
  estado: EstadoVistoPelaCasca;
  /** O nome da tabela para leitor de tela (`caption`), como na `Tabela` das listas. */
  legenda?: string;
  children: ReactNode;
}) {
  return (
    <div className="tabwrap">
      <table className="tabela" aria-busy={estado.fase === 'carregando' || undefined}>
        {legenda !== undefined && <caption className="sr">{legenda}</caption>}
        <thead>
          <tr>
            {colunas.map((c, i) => (
              <th key={`${c}#${String(i)}`} scope="col" {...(eColunaDeAcoes(c, i, colunas) ? { className: 'w-acts' } : {})}>
                {eColunaDeAcoes(c, i, colunas) ? <span className="sr">Ações</span> : c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {estado.fase === 'carregando' && <LinhasCarregando linhas={5} colunas={colunas.slice(1)} />}
          {children}
        </tbody>
      </table>
    </div>
  );
}

/**
 * A ultima coluna das filas e a dos botoes: o rotulo `Ações` (ou vazio) fica so
 * para leitor de tela, como no `thead` das listas, e a coluna se alinha a direita.
 */
function eColunaDeAcoes(rotulo: string, indice: number, colunas: readonly string[]): boolean {
  return indice === colunas.length - 1 && (rotulo === 'Ações' || rotulo === '');
}

/**
 * O fim da fila: o estado vazio e o `Carregar mais`.
 *
 * `visiveis` e `estado.itens.length` NAO sao a mesma contagem, e as duas eram
 * usadas lado a lado nas tres copias: o estado vazio olha o que sobrou DEPOIS
 * da busca local (`visiveis`), e o `Carregar mais` olha o que ja veio do
 * servidor (`estado.itens.length`) contra o `total`. Trocar uma pela outra
 * esconde o botao numa busca que nao casou, ou o mostra sem ter o que buscar.
 *
 * `corpoVazio` fica com a fila: e a frase que diz, nas palavras do dominio, por
 * que a aba esta vazia ou que a busca nao casou.
 */
export function RodapeDaFila({
  estado,
  visiveis,
  corpoVazio,
  destino,
  aoCarregarMais,
}: {
  estado: EstadoVistoPelaCasca;
  visiveis: number;
  corpoVazio: string;
  destino: string;
  aoCarregarMais: () => void;
}) {
  if (estado.fase !== 'pronto') return null;
  return (
    <>
      {visiveis === 0 && (
        <EstadoVazio titulo="Nada por aqui" corpo={corpoVazio} acao="Ver a fila" destino={destino} />
      )}
      {estado.itens.length < estado.total && (
        <div className="rodape-lista">
          <button
            type="button"
            className="btn ghost"
            data-cy="carregar-mais"
            aria-busy={estado.carregandoMais || undefined}
            onClick={aoCarregarMais}
          >
            Carregar mais
          </button>
        </div>
      )}
    </>
  );
}

/**
 * A CONTAGEM DO AVISO do item do menu: quantas linhas esperam decisao.
 *
 * O que estava copiado em tres `fila.ts` era isto, e nao a consulta: abrir o
 * `AbortController`, conferir `aborted` antes de gravar, engolir a falha (um
 * aviso de menu que nao carregou nao e erro de tela) e devolver a limpeza. A
 * consulta fica FORA, porque a rota e os parametros sao do contrato de cada
 * fila -- e e o `useCallback` de quem chama que diz quando ela vale de novo.
 *
 * `versao` existe para a tela pedir a contagem outra vez depois de decidir uma
 * linha.
 */
export function usePendentesDaFila(
  buscar: (sinal: AbortSignal) => Promise<number | undefined>,
  versao = 0,
): number | undefined {
  const [pendentes, setPendentes] = useState<number>();

  useEffect(() => {
    const controle = new AbortController();
    void buscar(controle.signal)
      .then((n) => {
        if (!controle.signal.aborted && n !== undefined) setPendentes(n);
      })
      .catch(() => undefined);
    return () => controle.abort();
  }, [buscar, versao]);

  return pendentes;
}

/** A data como o painel a escreve. Era a MESMA funcao em tres `fila.ts`. */
export function dataCurta(iso: string | null | undefined): string {
  if (iso === null || iso === undefined || iso === '') return '—';
  return new Date(iso).toLocaleDateString('pt-BR');
}
