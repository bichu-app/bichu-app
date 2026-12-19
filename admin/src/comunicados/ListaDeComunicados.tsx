import { useCallback } from 'react';
import { Link } from 'react-router';

import { Banner, EstadoVazio, LinhasCarregando } from '../componentes/basicos.tsx';
import { Icone } from '../componentes/Icone.tsx';
import { useAvisoDaNavegacao, useListaPaginada } from '../componentes/lista.ts';
import { CabecalhoDaPagina, CarregarMais, Tabela } from '../componentes/pagina.tsx';
import { useSessao } from '../sessao/ProvedorDeSessao.tsx';
import estilos from './comunicados.module.css';
import { plural, POR_PAGINA, quandoFoi, type Comunicado } from './dominio.ts';
import { CAMINHO_DO_NOVO } from './rotas.tsx';

const CHAVE = 'comunicados';

/** O REGISTRO PERMANENTE dos comunicados disparados. */
export default function ListaDeComunicados() {
  const { api } = useSessao();
  const [aviso, fecharAviso] = useAvisoDaNavegacao();

  const buscar = useCallback(
    async (pagina: number, sinal: AbortSignal) => {
      const { data } = await api.GET('/admin/broadcasts', {
        params: { query: { page: pagina, limit: POR_PAGINA } },
        signal: sinal,
      });
      return data ? { itens: data.items, total: data.total } : undefined;
    },
    [api],
  );
  const { estado, carregarMais, recarregar } = useListaPaginada<Comunicado>(CHAVE, buscar);

  const cabecalho = (
    <CabecalhoDaPagina
      titulo="Comunicados"
      descricao="A mensagem que vai para a caixa de notificações de todo mundo. Há um teto de comunicados por dia, e um comunicado disparado não pode ser desfeito, editado nem apagado."
      acoes={
        <Link className="btn pri" to={CAMINHO_DO_NOVO} data-cy="comunicado-novo">
          <Icone nome="add" tamanho="s20" />
          Novo comunicado
        </Link>
      }
    />
  );
  const banner = aviso && (
    <Banner tipo="ok" aoFechar={fecharAviso}>
      {aviso}
    </Banner>
  );

  if (estado.fase === 'pronto' && estado.total === 0) {
    return (
      <>
        {cabecalho}
        {banner}
        <EstadoVazio
          titulo="Nenhum comunicado disparado"
          corpo="Quando um comunicado for disparado, ele fica registrado aqui para sempre: o texto, quem mandou e quantas caixas ele alcançou."
          acao="Novo comunicado"
          destino={CAMINHO_DO_NOVO}
        />
      </>
    );
  }

  let contagem = '';
  if (estado.fase === 'pronto') {
    contagem =
      estado.itens.length < estado.total
        ? `Mostrando ${estado.itens.length} de ${estado.total} ${plural(estado.total, 'comunicado', 'comunicados')}`
        : `${estado.total} ${plural(estado.total, 'comunicado', 'comunicados')}`;
  }

  return (
    <>
      {cabecalho}
      {banner}
      {estado.fase === 'erro' && (
        <Banner
          tipo="erro"
          acao={
            <button type="button" className="btn ghost sm" onClick={recarregar}>
              Atualizar
            </button>
          }
        >
          Não conseguimos carregar os comunicados.
        </Banner>
      )}
      {estado.fase !== 'erro' && (
        <div className={estilos.cabDaSecao}>
          <h2 className={estilos.tituloDaSecao}>Histórico</h2>
          {estado.fase === 'pronto' && (
            <p className="barra-contagem" aria-live="polite">
              {contagem}
            </p>
          )}
        </div>
      )}
      {estado.fase !== 'erro' && (
        <Tabela
          legenda="Comunicados disparados"
          ocupada={estado.fase === 'carregando'}
          colunas={[
            { rotulo: 'Comunicado' },
            { rotulo: 'Enviado por', classe: estilos.colQuem ?? '' },
            { rotulo: 'Alcance', classe: estilos.colCaixas ?? '' },
            { rotulo: 'Disparado em', classe: estilos.colQuando ?? '' },
          ]}
        >
          {estado.fase === 'carregando' ? (
            <LinhasCarregando linhas={5} colunas={[estilos.colQuem ?? '', estilos.colCaixas ?? '', estilos.colQuando ?? '']} />
          ) : (
            estado.itens.map((c) => (
              <tr key={c.ref} data-cy="comunicado-linha" data-ref={c.ref}>
                <th scope="row">
                  <span className={estilos.tituloDaLinha}>{c.title}</span>
                  <span className={estilos.trecho}>{c.body}</span>
                </th>
                <td>{c.dispatched_by}</td>
                <td>
                  <span>{c.recipients_total.toLocaleString('pt-BR')}</span> {plural(c.recipients_total, 'caixa', 'caixas')}
                </td>
                <td>{quandoFoi(c.dispatched_at)}</td>
              </tr>
            ))
          )}
        </Tabela>
      )}
      {estado.fase === 'pronto' && estado.itens.length < estado.total && (
        <CarregarMais aoCarregar={carregarMais} carregando={estado.carregandoMais} />
      )}
    </>
  );
}
