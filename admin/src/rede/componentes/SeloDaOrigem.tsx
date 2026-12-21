import { ORIGENS, type Origem } from '../dominio/lista.ts';
import estilos from '../rede.module.css';

/**
 * QUEM CADASTROU o evento (decisao do cliente de 19/12/2026): "Equipe" para o
 * que nasceu no painel, "Comunidade" para o que uma conta propos no app. No
 * visual de 19/12/2026 a Equipe vai em carmim suave e a Comunidade em manteiga,
 * como no handoff. O texto e o sinal; a cor so reforca.
 *
 * Nao diz QUEM da comunidade: o autor nunca sai do servidor (ADR-0025 secao 3).
 */
export function SeloDaOrigem({ origem }: { origem: Origem }) {
  const tom = origem === 'admin' ? estilos.origemEquipe : estilos.origemComunidade;
  return (
    <span className={`selo ${tom ?? ''}`} data-cy={`origem-${origem}`}>
      {ORIGENS[origem]}
    </span>
  );
}
