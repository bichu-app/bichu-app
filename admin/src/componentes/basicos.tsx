import { useId, useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { Icone, type NomeDoIcone } from './Icone.tsx';

type TipoDeBanner = 'erro' | 'alerta' | 'info' | 'ok';

const ICONE_DO_BANNER: Record<TipoDeBanner, NomeDoIcone> = { erro: 'error', alerta: 'warning', info: 'info', ok: 'check' };

/** Banner (secao 11.6). Erro e `role="alert"`; o resto e `status`. */
export function Banner({
  tipo,
  titulo,
  children,
  acao,
  aoFechar,
  id,
  className,
  dataCy,
}: {
  tipo: TipoDeBanner;
  titulo?: ReactNode;
  children?: ReactNode;
  acao?: ReactNode;
  aoFechar?: () => void;
  id?: string;
  className?: string;
  /** Gancho do teste de ponta a ponta de hml (Cypress). */
  dataCy?: string;
}) {
  return (
    <div
      data-cy={dataCy ?? `banner-${tipo}`}
      className={`banner ${tipo}${className ? ` ${className}` : ''}`}
      role={tipo === 'erro' ? 'alert' : 'status'}
      {...(id ? { id } : {})}
      tabIndex={id ? -1 : undefined}
    >
      <Icone nome={ICONE_DO_BANNER[tipo]} />
      <div className="bt">
        {titulo && <span className="t-title">{titulo}</span>}
        {children && <span className="t-body-sm">{children}</span>}
      </div>
      {(acao || aoFechar) && (
        <div className="acts">
          {acao}
          {aoFechar && (
            <button type="button" className="ibtn" aria-label="Fechar aviso" onClick={aoFechar}>
              <Icone nome="close" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export type TipoDeSelo = 'publicado' | 'rascunho' | 'retirado' | 'vencido' | 'ativo' | 'inativo' | 'ativa' | 'inativa';

/**
 * O selo de cada estado nos quatro tons da skin de 19/12/2026: verde
 * (`pub`), manteiga (`venc`), goiaba (`ret`) e cinza (`rasc`). O texto e o
 * sinal; a cor so reforca (SC 1.4.1). Selo com outro texto: `SeloDeStatus`.
 */
const SELOS: Record<TipoDeSelo, [string, string]> = {
  publicado: ['pub', 'Publicado'],
  rascunho: ['rasc', 'Rascunho'],
  retirado: ['ret', 'Retirado'],
  vencido: ['venc', 'Preço vencido'],
  ativo: ['pub', 'Ativo'],
  inativo: ['rasc', 'Inativo'],
  ativa: ['pub', 'Ativa'],
  inativa: ['rasc', 'Inativa'],
};

export function Selo({ tipo }: { tipo: TipoDeSelo }) {
  const [classe, rotulo] = SELOS[tipo];
  return <span className={`selo ${classe}`}>{rotulo}</span>;
}

/**
 * O rotulo de campo com o asterisco de obrigatorio em carmim.
 *
 * O texto continua o mesmo ("Nome *"): o asterisco so ganha um `span` para a
 * cor, e o nome acessivel do campo nao muda.
 */
export function Rotulo({ texto }: { texto: string }) {
  if (!texto.endsWith(' *')) return <>{texto}</>;
  return (
    <>
      {texto.slice(0, -1)}
      <span className="obrigatorio">*</span>
    </>
  );
}

/**
 * Estado vazio (secao 11.10): a lista nao tem nenhum registro, sem busca nem
 * filtro.
 */
export function EstadoVazio({ titulo, corpo, acao, destino }: { titulo: string; corpo: string; acao: string; destino: string }) {
  return (
    <div className="vazio">
      <div className="moldura" aria-hidden="true">
        <Icone nome="image" />
      </div>
      <h2 className="t-title-lg">{titulo}</h2>
      <p className="t-body c-sec">{corpo}</p>
      <Link className="btn sec" to={destino}>
        {acao}
      </Link>
    </div>
  );
}

/** Uma linha de carregamento da tabela (`BO/Linha · carregando`). */
export function LinhasCarregando({ linhas, colunas }: { linhas: number; colunas: string[] }) {
  return (
    <>
      {Array.from({ length: linhas }, (_, i) => (
        <tr key={i} aria-hidden="true">
          <td>
            <div className="prod">
              <span className="thumb" />
              <span className="tx" style={{ gap: 'var(--bichu-space-2)', width: '60%' }}>
                <span className="skel" style={{ width: '80%' }} />
                <span className="skel" style={{ width: '50%' }} />
              </span>
            </div>
          </td>
          {colunas.map((c) => (
            <td key={c} className={c}>
              <span className="skel" style={{ width: '60%' }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** Campo de senha com o olho (secao 11.2.1). */
export function CampoDeSenha({
  id,
  rotulo,
  valor,
  aoMudar,
  erro,
  ajuda,
  desabilitado,
  somenteLeitura,
  autoFoco,
  referencia,
  dataCy,
}: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  erro?: string | undefined;
  ajuda?: string | undefined;
  dataCy?: string;
  desabilitado?: boolean;
  somenteLeitura?: boolean;
  autoFoco?: boolean;
  referencia?: React.Ref<HTMLInputElement>;
}) {
  const [visivel, setVisivel] = useState(false);
  const idDaAjuda = `${id}-ajuda`;
  return (
    <div className={erro ? 'field err' : 'field'}>
      <label htmlFor={id}>
        <Rotulo texto={rotulo} />
      </label>
      <div className="pw">
        <input
          ref={referencia}
          className="input"
          id={id}
          data-cy={dataCy ?? id}
          type={visivel ? 'text' : 'password'}
          autoComplete="current-password"
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          disabled={desabilitado}
          readOnly={somenteLeitura}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro || ajuda ? idDaAjuda : undefined}
          {...(autoFoco ? { 'data-foco-inicial': true } : {})}
        />
        <button
          type="button"
          className="ibtn"
          aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
          aria-pressed={visivel}
          onClick={() => setVisivel((v) => !v)}
          disabled={desabilitado}
        >
          <Icone nome={visivel ? 'hide' : 'eye'} />
        </button>
      </div>
      {erro ? (
        <span className="help err" id={idDaAjuda} aria-live="polite">
          <Icone nome="error" tamanho="s20" />
          {erro}
        </span>
      ) : (
        ajuda && (
          <span className="help" id={idDaAjuda}>
            {ajuda}
          </span>
        )
      )}
    </div>
  );
}

/** Campo de texto com rotulo, ajuda e erro ligados por `aria-describedby`. */
export function CampoDeTexto({
  id,
  rotulo,
  valor,
  aoMudar,
  erro,
  ajuda,
  contador,
  maximo,
  tipo = 'text',
  modoDeEntrada,
  autoComplete,
  somenteLeitura,
  autoFoco,
  referencia,
  dataCy,
  aoSair,
  semCorrecao,
  comoFica,
  linhas,
}: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  erro?: string | undefined;
  ajuda?: string | undefined;
  dataCy?: string;
  contador?: boolean;
  maximo?: number;
  /**
   * `tel` entrou em 17/10/2026 com o primeiro campo de telefone do painel (diretorio
   * de `Perto`).
   */
  tipo?: 'text' | 'email' | 'url' | 'date' | 'number' | 'tel';
  /**
   * `tel` oferece o teclado de discagem no celular, com o `+` que o numero de fora
   * do Brasil precisa.
   */
  modoDeEntrada?: 'decimal' | 'numeric' | 'url' | 'text' | 'email' | 'tel';
  autoComplete?: string;
  somenteLeitura?: boolean;
  autoFoco?: boolean;
  /** So do campo de uma linha: nenhuma area de texto da tela precisa de `ref`. */
  referencia?: React.Ref<HTMLInputElement>;
  /** Conferencia **ao sair do campo**. */
  aoSair?: () => void;
  /** Desliga correcao automatica, maiuscula automatica e corretor ortografico. */
  semCorrecao?: boolean;
  /**
   * Uma linha viva abaixo do campo com a forma final do que foi digitado ("Fica R$
   * 1.234,56.").
   */
  comoFica?: string;
  /**
   * Com `linhas`, o campo e uma AREA DE TEXTO dessa altura inicial, e nao um campo
   * de uma linha: a pessoa escreve em paragrafos e a quebra de linha vai no valor
   * (pedido do cliente de 17/10/2026, sobre a "Descricao" do produto).
   */
  linhas?: number;
}) {
  const idDaAjuda = `${id}-ajuda`;
  const idDoContador = `${id}-contador`;
  const idDoComoFica = `${id}-como-fica`;
  const descritores = [erro || ajuda ? idDaAjuda : undefined, comoFica ? idDoComoFica : undefined, contador ? idDoContador : undefined]
    .filter(Boolean)
    .join(' ');
  const comuns = {
    className: linhas === undefined ? 'input' : 'input area-de-texto',
    id,
    'data-cy': dataCy ?? id,
    value: valor,
    onChange: (e: { target: { value: string } }) => aoMudar(e.target.value),
    readOnly: somenteLeitura,
    'aria-invalid': erro ? true : undefined,
    'aria-describedby': descritores || undefined,
    ...(aoSair ? { onBlur: aoSair } : {}),
    ...(maximo ? { maxLength: maximo } : {}),
    ...(autoComplete ? { autoComplete } : {}),
    ...(semCorrecao ? { autoCapitalize: 'none' as const, autoCorrect: 'off' as const, spellCheck: false } : {}),
    ...(autoFoco ? { 'data-foco-inicial': true } : {}),
  };
  return (
    <div className={erro ? 'field err' : 'field'}>
      <label htmlFor={id}>
        <Rotulo texto={rotulo} />
      </label>
      {linhas === undefined ? (
        <input
          ref={referencia}
          type={tipo}
          {...(modoDeEntrada ? { inputMode: modoDeEntrada } : {})}
          {...comuns}
        />
      ) : (
        <textarea rows={linhas} {...comuns} />
      )}
      {(erro || ajuda || (contador && maximo)) && (
        <div className="dica-linha">
          {erro ? (
            <span className="help err" id={idDaAjuda}>
              <Icone nome="error" tamanho="s20" />
              {erro}
            </span>
          ) : (
            ajuda && (
              <span className="help" id={idDaAjuda}>
                {ajuda}
              </span>
            )
          )}
          {contador && maximo && (
            <span className="help contador" id={idDoContador}>
              {valor.length}/{maximo}
            </span>
          )}
        </div>
      )}
      {comoFica !== undefined && (
        <span className="help" id={idDoComoFica} aria-live="polite">
          {comoFica}
        </span>
      )}
    </div>
  );
}

/** Mensagem de erro de um grupo (fieldset, galeria, seletor). */
export function ErroDoCampo({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span className="help err" id={id}>
      <Icone nome="error" tamanho="s20" />
      {children}
    </span>
  );
}

/**
 * Resumo de erros no topo do formulario (3.13): um link por campo, e o foco vai
 * para o resumo quando ele aparece.
 */
export function ResumoDeErros({
  titulo,
  erros,
  referencia,
}: {
  titulo: string;
  erros: { campo: string; rotulo: string }[];
  referencia: React.Ref<HTMLDivElement>;
}) {
  const id = useId();
  return (
    <div ref={referencia} className="banner erro" role="alert" tabIndex={-1} aria-labelledby={id}>
      <Icone nome="error" />
      <div className="bt">
        <span className="t-title" id={id}>
          {titulo}
        </span>
        <span className="links t-body-sm">
          {erros.map((e) => (
            <a
              key={e.campo}
              className="link"
              href={`#${e.campo}`}
              onClick={(ev) => {
                ev.preventDefault();
                document.getElementById(e.campo)?.focus();
              }}
            >
              {e.rotulo}
            </a>
          ))}
        </span>
      </div>
    </div>
  );
}
