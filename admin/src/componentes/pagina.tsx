/**
 * As pecas de pagina da skin de 19/12/2026 (handoff do backoffice). Cada uma e
 * so layout: nenhuma busca dado, decide regra ou chama a API. O guia de uso
 * esta em `admin/COMPONENTES.md`.
 */
import { useId, type ReactNode } from 'react';

import { VoltarPara } from './casca-de-formulario.tsx';
import { Icone } from './Icone.tsx';

export { Rotulo } from './basicos.tsx';

/**
 * Cabecalho de pagina: o Voltar (nos formularios), o titulo carmim, a
 * descricao e as acoes a direita.
 */
export function CabecalhoDaPagina({
  titulo,
  descricao,
  acoes,
  voltar,
}: {
  titulo: ReactNode;
  descricao?: ReactNode;
  acoes?: ReactNode;
  /** `Voltar para X`, acima do titulo. */
  voltar?: { para: string; rotulo: string };
}) {
  return (
    <header className="pghead">
      <div>
        {voltar && (
          <VoltarPara para={voltar.para}>{voltar.rotulo}</VoltarPara>
        )}
        <h1 className="t-headline">{titulo}</h1>
        {descricao !== undefined && <p>{descricao}</p>}
      </div>
      {acoes && <div className="pg-acoes">{acoes}</div>}
    </header>
  );
}

/** Uma coluna da `Tabela`. */
export interface ColunaDaTabela {
  rotulo: string;
  /** Classe de largura (`w-preco`, `w-status`, `w-upd`, `w-acts`...). */
  classe?: string;
  /** O rotulo so para leitor de tela (a coluna de acoes). */
  oculto?: boolean;
}

/**
 * Tabela com um `thead` (`th scope="col"`) e legenda para leitor de tela. As
 * linhas vem como filhos; a primeira celula de cada linha deve ser
 * `<th scope="row">` quando nomeia a linha.
 */
export function Tabela({
  legenda,
  colunas,
  ocupada = false,
  children,
}: {
  legenda: string;
  colunas: ColunaDaTabela[];
  ocupada?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="tabwrap">
      <table aria-busy={ocupada || undefined}>
        <caption className="sr">{legenda}</caption>
        <thead>
          <tr>
            {colunas.map((c) => (
              <th key={c.rotulo} scope="col" {...(c.classe ? { className: c.classe } : {})}>
                {c.oculto ? <span className="sr">{c.rotulo}</span> : c.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export type TomDoSelo = 'verde' | 'manteiga' | 'goiaba' | 'cinza';

const CLASSE_DO_TOM: Record<TomDoSelo, string> = { verde: 'pub', manteiga: 'venc', goiaba: 'ret', cinza: 'rasc' };

/**
 * Selo de status em quatro tons: verde (publicado, no ar, ok), manteiga
 * (agendado, na fila, atencao), goiaba (retirado, cancelado, recusado) e cinza
 * (rascunho, inativo). O texto e o sinal; a cor so reforca.
 */
export function SeloDeStatus({ tom, children }: { tom: TomDoSelo; children: ReactNode }) {
  return <span className={`selo ${CLASSE_DO_TOM[tom]}`}>{children}</span>;
}

/**
 * Cartao de secao de formulario: titulo, descricao e os campos numa grade de
 * duas colunas. Campo que ocupa a linha inteira leva a classe `inteira`.
 */
export function CartaoDeSecao({
  titulo,
  descricao,
  children,
  grade = true,
}: {
  titulo: string;
  descricao?: ReactNode;
  children: ReactNode;
  /** `false` empilha os filhos sem a grade de duas colunas. */
  grade?: boolean;
}) {
  const id = useId();
  return (
    <section className="cartao-secao" aria-labelledby={id}>
      <div className="cartao-secao-cab">
        <h2 id={id}>{titulo}</h2>
        {descricao !== undefined && <p>{descricao}</p>}
      </div>
      {grade ? <div className="grade2">{children}</div> : children}
    </section>
  );
}

/**
 * Cartao "Situacao", ao lado do formulario: o selo do estado, a lista do que
 * falta para publicar e as acoes (publicar, salvar). A lista vem pronta de quem
 * usa: o cartao nao decide o que falta.
 */
export function CartaoSituacao({
  selo,
  tituloDaFalta = 'Para publicar, falta preencher:',
  faltas,
  acoes,
  nota,
  dataCyDaFalta,
}: {
  selo?: ReactNode;
  tituloDaFalta?: string;
  /** Vazia ou ausente: a lista nao aparece. */
  faltas?: readonly string[] | undefined;
  acoes: ReactNode;
  nota?: ReactNode;
  dataCyDaFalta?: string;
}) {
  const id = useId();
  return (
    <aside className="situacao" aria-labelledby={id}>
      <div className="situacao-cab">
        <h2 id={id}>Situação</h2>
        {selo}
      </div>
      {faltas && faltas.length > 0 && (
        <div className="situacao-falta" {...(dataCyDaFalta ? { 'data-cy': dataCyDaFalta } : {})}>
          <p className="situacao-falta-titulo">{tituloDaFalta}</p>
          <ul>
            {faltas.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="situacao-acoes">{acoes}</div>
      {nota !== undefined && <p className="situacao-nota">{nota}</p>}
    </aside>
  );
}

/** Caixa de marcar ou radio em pilula. O `input` nativo fica dentro do rotulo. */
export function OpcaoEmPilula({
  tipo = 'checkbox',
  rotulo,
  marcada,
  aoMudar,
  nome,
  id,
  dataCy,
  desabilitada,
}: {
  tipo?: 'checkbox' | 'radio';
  rotulo: ReactNode;
  marcada: boolean;
  aoMudar: (marcada: boolean) => void;
  nome?: string;
  id?: string;
  dataCy?: string;
  desabilitada?: boolean;
}) {
  return (
    <label className="check">
      <input
        type={tipo}
        checked={marcada}
        disabled={desabilitada}
        onChange={(e) => aoMudar(e.target.checked)}
        {...(nome ? { name: nome } : {})}
        {...(id ? { id } : {})}
        {...(dataCy ? { 'data-cy': dataCy } : {})}
      />
      <span>{rotulo}</span>
    </label>
  );
}

/** O `Carregar mais` embaixo da lista, centrado. */
export function CarregarMais({
  aoCarregar,
  carregando = false,
}: {
  aoCarregar: () => void;
  carregando?: boolean;
}) {
  return (
    <div className="rodape-lista">
      <button type="button" className="btn ghost" onClick={aoCarregar} aria-busy={carregando || undefined}>
        {carregando && <span className="spin" aria-hidden="true" />}
        Carregar mais
      </button>
    </div>
  );
}

/**
 * Aviso fixo da tela (info em faixa neutra, atencao em manteiga). Diferente do
 * `Banner`, nao e regiao viva: e texto de apoio que ja nasce na tela, e o
 * leitor de tela o le na ordem, sem anunciar.
 */
export function Aviso({ tipo = 'info', children, id }: { tipo?: 'info' | 'atencao'; children: ReactNode; id?: string }) {
  return (
    <div className={tipo === 'info' ? 'banner info aviso' : 'banner alerta aviso'} {...(id ? { id } : {})}>
      <Icone nome={tipo === 'info' ? 'info' : 'warning'} />
      <div className="bt">
        <span className="t-body-sm">{children}</span>
      </div>
    </div>
  );
}

/** As iniciais de um nome (a primeira e a ultima palavra), para avatar e miniatura sem imagem. */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const primeira = partes[0]?.[0] ?? '';
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? '') : '';
  return (primeira + ultima).toUpperCase();
}
