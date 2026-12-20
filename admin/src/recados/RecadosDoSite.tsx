import { useState } from 'react';

import { CabecalhoDaFila } from '../componentes/casca-de-fila.tsx';
import { Icone } from '../componentes/Icone.tsx';
import { Aviso } from '../componentes/pagina.tsx';
import { CLASSE_DAS_ABAS } from '../filas/pecas.tsx';
import FilaDeContatos from './FilaDeContatos.tsx';
import FilaDeInteresses from './FilaDeInteresses.tsx';
import { ROTULO_DA_ABA_PRINCIPAL, type AbaDoRecado } from './fila.ts';

const ABAS: readonly AbaDoRecado[] = ['contato', 'estabelecimento'];

/**
 * Os dois formulários públicos do site numa seção só (ADR-0034), com duas abas:
 * as mensagens de contato e os pedidos de estabelecimento. Cada aba é uma fila
 * no mesmo desenho da `FilaDeAjuda`, com situação `Na fila`/`Atendidos`.
 */
export default function RecadosDoSite() {
  const [aba, setAba] = useState<AbaDoRecado>('contato');

  return (
    <>
      <CabecalhoDaFila titulo="Recados do site">
        <p className="t-body c-sec">
          O que chega pelos formulários públicos do site, da entrada mais nova para a mais
          velha. Nada é enviado quando um recado chega: ele espera aqui. Marcar como atendido{' '}
          <strong>não apaga nada</strong>: o recado muda de aba e continua guardado até o
          prazo de retenção (ADR-0034).
        </p>
      </CabecalhoDaFila>

      <Aviso tipo="info">
        Estes formulários são de quem <strong>não tem conta</strong>, então a tela mostra o
        nome e o e-mail de quem escreveu: é o único jeito de responder.
      </Aviso>

      <div className={`chips ${CLASSE_DAS_ABAS ?? ''}`}>
        <div className="chips-grupo" role="tablist" aria-label="Formulário do site">
          {ABAS.map((a) => (
            <button
              key={a}
              type="button"
              className="chip"
              role="tab"
              aria-selected={aba === a}
              data-cy={`aba-${a}`}
              onClick={() => setAba(a)}
            >
              {aba === a && <Icone nome="tick" tamanho="s16" />}
              {ROTULO_DA_ABA_PRINCIPAL[a]}
            </button>
          ))}
        </div>
      </div>

      {aba === 'contato' ? <FilaDeContatos /> : <FilaDeInteresses />}
    </>
  );
}
