import type { AtorAdministrativo } from '../../audit/ports/trilha-administrativa.js';
import type { Clock } from '../../../shared/time/clock.js';
import type {
  ContatoNaFila,
  InteresseNaFila,
  MotivoDoContato,
  PaginaDeContatos,
  PaginaDeInteresses,
  RecadosDoSite,
  SituacaoDoRecado,
} from '../ports/recados-do-site.js';

const TETO_DA_PAGINA = 100;
const PAGINA_MINIMA = 1;

function pagina(valor: number): number {
  return Math.max(PAGINA_MINIMA, Math.trunc(valor));
}

function limite(valor: number): number {
  return Math.min(TETO_DA_PAGINA, Math.max(1, Math.trunc(valor)));
}

export interface FilaDeRecadosAdministrativa {
  listarContatos(
    situacao: SituacaoDoRecado,
    motivo: MotivoDoContato | undefined,
    pag: number,
    lim: number,
  ): Promise<PaginaDeContatos>;
  listarInteresses(situacao: SituacaoDoRecado, pag: number, lim: number): Promise<PaginaDeInteresses>;
  /** `undefined` quando o `ref` nao existe -- a rota traduz para 404. */
  atenderContato(ator: AtorAdministrativo, ref: string): Promise<ContatoNaFila | undefined>;
  atenderInteresse(ator: AtorAdministrativo, ref: string): Promise<InteresseNaFila | undefined>;
}

export function criarFilaDeRecadosService(
  recados: RecadosDoSite,
  relogio: Clock,
): FilaDeRecadosAdministrativa {
  return {
    listarContatos(
      situacao: SituacaoDoRecado,
      motivo: MotivoDoContato | undefined,
      pag: number,
      lim: number,
    ): Promise<PaginaDeContatos> {
      return recados.listarContatos(situacao, motivo, pagina(pag), limite(lim));
    },

    listarInteresses(
      situacao: SituacaoDoRecado,
      pag: number,
      lim: number,
    ): Promise<PaginaDeInteresses> {
      return recados.listarInteresses(situacao, pagina(pag), limite(lim));
    },

    atenderContato(ator: AtorAdministrativo, ref: string): Promise<ContatoNaFila | undefined> {
      return recados.marcarContatoAtendido(ator, ref, relogio.now());
    },

    atenderInteresse(ator: AtorAdministrativo, ref: string): Promise<InteresseNaFila | undefined> {
      return recados.marcarInteresseAtendido(ator, ref, relogio.now());
    },
  };
}
