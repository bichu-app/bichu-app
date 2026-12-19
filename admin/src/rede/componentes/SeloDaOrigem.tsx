import { Icone, type NomeDoIcone } from '../../componentes/Icone.tsx';
import { ORIGENS, type Origem } from '../dominio/lista.ts';

const ICONE: Record<Origem, NomeDoIcone> = {
  admin: 'check',
  community: 'groups',
};

/**
 * QUEM CADASTROU o evento (decisao do cliente de 19/12/2026): "Equipe" para o
 * que nasceu no painel, "Comunidade" para o que uma conta propos no app. O
 * mesmo `.selo` neutro do painel nas duas, porque a origem e informacao e nao
 * estado: a cor da linha continua sendo a do status, ao lado.
 *
 * Nao diz QUEM da comunidade: o autor nunca sai do servidor (ADR-0025 secao 3).
 */
export function SeloDaOrigem({ origem }: { origem: Origem }) {
  return (
    <span className="selo rasc t-overline" data-cy={`origem-${origem}`}>
      <Icone nome={ICONE[origem]} tamanho="s16" />
      {ORIGENS[origem]}
    </span>
  );
}
