import { Link } from 'react-router';

import { CabecalhoDaPagina } from '../componentes/pagina.tsx';

/** Rota que o painel nao conhece. */
export default function NaoEncontrada() {
  return (
    <>
      <CabecalhoDaPagina titulo="Página não encontrada" descricao="Este endereço não existe no backoffice." />
      <div>
        <Link className="btn sec" to="/loja">
          Ir para a Loja
        </Link>
      </div>
    </>
  );
}
