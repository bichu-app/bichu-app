/**
 * Pecas de linha das FILAS na skin de 19/12/2026. So layout: nenhuma busca
 * dado, decide regra ou chama a API. A casca da fila (cabecalho, tabela, vazio,
 * `Carregar mais`) continua em `componentes/casca-de-fila.tsx`; aqui mora o que
 * vai DENTRO da linha.
 *
 * Candidatas a componente compartilhado (`componentes/pagina.tsx` e
 * `theme/componentes.css`) quando a fase das filas for mesclada: `Etiqueta`,
 * `Andamento` e `AcoesDaLinha` servem a qualquer lista.
 */
import type { ReactNode } from 'react';

import estilos from './filas.module.css';

/** O texto principal da celula que nomeia a linha. */
export function Principal({ children }: { children: ReactNode }) {
  return <span className={estilos.principal}>{children}</span>;
}

/** Uma linha de apoio dentro da celula: endereco, relato, data, quem atendeu. */
export function Apoio({ children, dataCy }: { children: ReactNode; dataCy?: string }) {
  return (
    <span className={estilos.apoio} {...(dataCy ? { 'data-cy': dataCy } : {})}>
      {children}
    </span>
  );
}

/** Etiqueta de tipo ou origem, em carmim suave. Nao e status: status e `Selo`. */
export function Etiqueta({ children }: { children: ReactNode }) {
  return <span className={estilos.etiqueta}>{children}</span>;
}

/**
 * Os botoes da linha, a direita e lado a lado. `quebra` deixa os botoes
 * descerem para a linha de baixo quando os rotulos sao longos.
 */
export function AcoesDaLinha({ children, quebra = false }: { children: ReactNode; quebra?: boolean }) {
  return <div className={quebra ? `${estilos.acoes} ${estilos.quebra}` : estilos.acoes}>{children}</div>;
}

/** A celula que nomeia a linha com texto longo (o endereco): largura minima. */
export function Larga({ children }: { children: ReactNode }) {
  return <div className={estilos.larga}>{children}</div>;
}

/**
 * Andamento em passos. Os passos ate o `atual` (inclusive) aparecem feitos; o
 * `atual` leva `aria-current="step"`. Sem `atual` (pedido recusado, por
 * exemplo) quem chama nao desenha o andamento.
 */
export function Andamento({
  rotulo,
  passos,
  atual,
}: {
  /** O nome da lista para leitor de tela. */
  rotulo: string;
  passos: readonly { chave: string; rotulo: string }[];
  atual: string;
}) {
  const indiceAtual = passos.findIndex((p) => p.chave === atual);
  return (
    <ol className={estilos.andamento} aria-label={rotulo}>
      {passos.map((p, i) => (
        <li
          key={p.chave}
          className={i <= indiceAtual ? `${estilos.passo} ${estilos.feito}` : estilos.passo}
          {...(i === indiceAtual ? { 'aria-current': 'step' as const } : {})}
        >
          {p.rotulo}
        </li>
      ))}
    </ol>
  );
}

/** O grupo das abas dos Recados: pinta a aba selecionada como a pilula marcada. */
export const CLASSE_DAS_ABAS = estilos.abas;
/** O corpo do dialogo com mais de um paragrafo. */
export const CLASSE_DO_CORPO_DO_DIALOGO = estilos.corpoDoDialogo;
/** A classe que poe a miniatura a esquerda do texto, na celula do conteudo. */
export const CLASSE_DA_MINIATURA = estilos.miniatura;
/** O recipiente que segura a miniatura flutuante dentro da celula. */
export const CLASSE_DO_CONTEUDO = estilos.conteudo;
