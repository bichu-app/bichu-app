import { problemas } from '../../../shared/http/errors.js';
import type { ProblemFieldError } from '../../../shared/http/problem.js';
import { errosDeModeracao } from '../../../shared/texto/moderacao.js';
import { errosDoEnderecoCompleto } from '../../../shared/url/endereco-completo.js';
import type { Clock } from '../../../shared/time/clock.js';
import type {
  MotivoDoContato,
  RecadosDoSite,
  ReciboDoRecado,
  TipoDeContatoDoNegocio,
} from '../ports/recados-do-site.js';

/** Os tetos, COPIADOS do contrato (`ContactMessageInput`, `EstablishmentInterestInput`). */
const TETO_DO_NOME = 120;
const TETO_DA_MENSAGEM = 4000;
const TETO_DO_EMAIL = 254;
const TETO_DO_CONTATO = 120;
const TETO_DO_RECADO = 280;
const TETO_DA_CIDADE = 80;
const TETO_DO_BAIRRO = 80;
const PISO = 2;
const PISO_DO_EMAIL = 3;
const PISO_DO_CONTATO = 3;

/**
 * As conferencias de texto que vem do modulo de rede, injetadas aqui pela raiz
 * de composicao -- as mesmas de `suggestDirectoryEntry`, para o nome do negocio
 * recusar contato e controle bidirecional pela MESMA regua.
 */
export interface ConferenciasDeTextoDoSite {
  errosDeTextoDeUsuario(
    campo: string,
    valor: string,
    minimo: number,
    maximo: number,
  ): ProblemFieldError[];
  handleDoInstagram(valor: string): string | null;
}

/** O corpo de `submitContactMessage`, como a rota o entrega. */
export interface CorpoDoContato {
  reason: MotivoDoContato;
  name: string;
  email: string;
  message: string;
}

/** O corpo de `submitEstablishmentInterest`. */
export interface CorpoDoInteresse {
  display_name: string;
  kind: string;
  entity_kind?: string;
  city: string;
  state: string;
  neighborhood?: string;
  postal_code?: string;
  public_contact: { kind: TipoDeContatoDoNegocio; value: string };
  contact_email: string;
  note?: string;
}

export interface RecadosDoSiteService {
  registrarContato(corpo: CorpoDoContato): Promise<ReciboDoRecado>;
  registrarInteresse(corpo: CorpoDoInteresse): Promise<ReciboDoRecado>;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function erroDeTamanho(
  valor: string,
  campo: string,
  minimo: number,
  maximo: number,
): ProblemFieldError | undefined {
  if (valor.length < minimo) {
    return { field: campo, code: 'too_short', message: 'Escreva um pouco mais: tem de sobrar texto depois dos espacos.' };
  }
  if (valor.length > maximo) {
    return { field: campo, code: 'too_long', message: `Encurte para no maximo ${String(maximo)} caracteres.` };
  }
  return undefined;
}

function erroDeEmail(valor: string, campo: string): ProblemFieldError | undefined {
  if (valor.length < PISO_DO_EMAIL || valor.length > TETO_DO_EMAIL || !EMAIL.test(valor)) {
    return { field: campo, code: 'email_invalid', message: 'Escreva um e-mail valido, assim: nome@exemplo.com.' };
  }
  return undefined;
}

function errosDoContato(
  contato: { kind: TipoDeContatoDoNegocio; value: string },
  conferencias: ConferenciasDeTextoDoSite,
): ProblemFieldError[] {
  const campo = 'public_contact.value';
  const valor = contato.value.trim();
  const tamanho = erroDeTamanho(valor, campo, PISO_DO_CONTATO, TETO_DO_CONTATO);
  if (tamanho !== undefined) return [tamanho];
  if (contato.kind === 'website') {
    return errosDoEnderecoCompleto(campo, valor, { prefixo: 'public_contact', teto: TETO_DO_CONTATO });
  }
  if (!valor.startsWith('@') || conferencias.handleDoInstagram(valor) === null) {
    return [
      {
        field: campo,
        code: 'public_contact_instagram_invalid',
        message: 'Escreva o perfil do Instagram com @, assim: @bichu.app.',
      },
    ];
  }
  return [];
}

export function criarRecadosDoSiteService(
  recados: RecadosDoSite,
  conferencias: ConferenciasDeTextoDoSite,
  relogio: Clock,
): RecadosDoSiteService {
  return {
    async registrarContato(corpo: CorpoDoContato): Promise<ReciboDoRecado> {
      const nome = corpo.name.trim();
      const email = corpo.email.trim().toLowerCase();
      const mensagem = corpo.message.trim();

      const erros: ProblemFieldError[] = [];
      const eNome = erroDeTamanho(nome, 'name', PISO, TETO_DO_NOME);
      if (eNome !== undefined) erros.push(eNome);
      const eEmail = erroDeEmail(email, 'email');
      if (eEmail !== undefined) erros.push(eEmail);
      const eMensagem = erroDeTamanho(mensagem, 'message', PISO, TETO_DA_MENSAGEM);
      if (eMensagem !== undefined) erros.push(eMensagem);

      if (erros.length > 0) throw problemas.validacao(erros);

      return recados.registrarContato(
        { motivo: corpo.reason, nome, email, mensagem },
        relogio.now(),
      );
    },

    async registrarInteresse(corpo: CorpoDoInteresse): Promise<ReciboDoRecado> {
      const nome = corpo.display_name.trim();
      const cidade = corpo.city.trim();
      const uf = corpo.state.trim();
      const email = corpo.contact_email.trim().toLowerCase();
      const bairro = corpo.neighborhood?.trim();
      const cep = corpo.postal_code?.trim();
      const recado = corpo.note?.trim();

      const erros: ProblemFieldError[] = [
        ...conferencias.errosDeTextoDeUsuario('display_name', nome, PISO, TETO_DO_NOME),
        ...errosDeModeracao('display_name', nome),
        ...erroDeTamanhoLista(cidade, 'city', PISO, TETO_DA_CIDADE),
        ...(bairro === undefined ? [] : erroDeTamanhoLista(bairro, 'neighborhood', PISO, TETO_DO_BAIRRO)),
        ...(recado === undefined
          ? []
          : [
              ...conferencias.errosDeTextoDeUsuario('note', recado, PISO, TETO_DO_RECADO),
              ...errosDeModeracao('note', recado),
            ]),
        ...errosDoContato(corpo.public_contact, conferencias),
      ];
      const eEmail = erroDeEmail(email, 'contact_email');
      if (eEmail !== undefined) erros.push(eEmail);

      if (erros.length > 0) throw problemas.validacao(erros);

      return recados.registrarInteresse(
        {
          nome,
          atividade: corpo.kind,
          tipoDeEntidade: corpo.entity_kind ?? 'professional',
          cidade,
          uf,
          contatoTipo: corpo.public_contact.kind,
          contatoValor: corpo.public_contact.value.trim(),
          contatoEmail: email,
          ...(bairro === undefined ? {} : { bairro }),
          ...(cep === undefined ? {} : { cep }),
          ...(recado === undefined ? {} : { recado }),
        },
        relogio.now(),
      );
    },
  };
}

function erroDeTamanhoLista(
  valor: string,
  campo: string,
  minimo: number,
  maximo: number,
): ProblemFieldError[] {
  const erro = erroDeTamanho(valor, campo, minimo, maximo);
  return erro === undefined ? [] : [erro];
}
