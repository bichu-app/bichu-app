import { problemas } from '../../../shared/http/errors.js';
import type { ProblemFieldError } from '../../../shared/http/problem.js';
import { errosDeModeracao } from '../../../shared/texto/moderacao.js';
import { errosDoEnderecoCompleto } from '../../../shared/url/endereco-completo.js';
import type { Clock } from '../../../shared/time/clock.js';
import {
  NOTA_MINIMA_DO_CAPTCHA_ADMINISTRATIVO,
  type VerificadorDeCaptcha,
} from '../../admin-access/ports/verificador-de-captcha.js';
import type { AvisoDeRecado } from '../ports/aviso-de-recado.js';
import type {
  MotivoDoContato,
  RecadosDoSite,
  ReciboDoRecado,
  TipoDeContatoDoNegocio,
} from '../ports/recados-do-site.js';

/**
 * O rotulo de cada motivo, para o assunto e o corpo do aviso por e-mail. Lista
 * FECHADA, a mesma de `ContactReason` no contrato e a mesma que o painel mostra.
 */
const ROTULO_DO_MOTIVO: Record<MotivoDoContato, string> = {
  lost_pet: 'Perdi meu pet',
  found_pet: 'Achei um pet',
  collar_tag: 'Plaquinha da coleira',
  account_access: 'Conta e acesso',
  professional_interest: 'Sou profissional e quero entrar',
  report_something: 'Denunciar algo',
  privacy_data: 'Privacidade e meus dados',
  other: 'Outro assunto',
};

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

/**
 * As acoes do reCAPTCHA, uma por formulario. A MESMA string que a pagina do
 * site declara ao colher o token (`web/src/dominio/desafio-do-site.ts`): token
 * colhido para uma nao vale na outra, nem no login do painel (`admin_login`).
 */
export const ACAO_DO_CAPTCHA_DO_CONTATO = 'site_contact';
export const ACAO_DO_CAPTCHA_DO_INTERESSE = 'site_establishment_interest';

/**
 * O desafio anti-robo dos dois formularios (cliente, 19/12/2026, ADR-0034
 * emenda 1): o MESMO verificador do login do painel, o mesmo limiar, e o host
 * do site (`WEB_BASE_URL`) como o unico em que o token vale.
 */
export interface DesafioDoSite {
  readonly verificador: VerificadorDeCaptcha;
  /** O host da pagina do formulario, sem esquema e sem porta. Ex.: `bichu.app`. */
  readonly hostDoSite: string;
  /** Recusa registrada no log, sem dado da pessoa: so o formulario e a nota. */
  readonly registrarRecusa?: (dados: { formulario: string; nota: number | null }) => void;
}

export interface RecadosDoSiteService {
  /**
   * `tokenDoDesafio` e o `X-Captcha-Token` da requisicao. Ausente, a recusa e
   * a mesma de token invalido: esquecer de repassa-lo fecha a porta, e nunca a
   * abre.
   */
  registrarContato(corpo: CorpoDoContato, tokenDoDesafio?: string): Promise<ReciboDoRecado>;
  registrarInteresse(corpo: CorpoDoInteresse, tokenDoDesafio?: string): Promise<ReciboDoRecado>;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * O TAMANHO EM CARACTERES, que e a regua do contrato e do banco.
 *
 * `valor.length` conta unidades UTF-16, e um caractere fora do plano basico (um
 * emoji) vale DUAS. O `minLength`/`maxLength` do contrato conta caracteres (o
 * Ajv do Fastify usa `ucs2length`), e o `CHECK` do banco tambem (`char_length`).
 * Medir aqui em unidades fazia este servico discordar dos dois, nos dois
 * sentidos, e os dois foram medidos por HTTP em 13/12/2026:
 *
 * - no PISO: `" \u{1F600} "` passava pelo contrato (tres caracteres), virava UM
 *   caractere no aparo, valia 2 aqui, passava, e o `CHECK` recusava -- `500`
 *   em vez de `400`;
 * - no TETO: um nome de 120 emojis, que o contrato e o banco aceitam, valia
 *   240 aqui e era recusado com `too_long`.
 *
 * E a mesma conta de `errosDeTexto` (rede), que ja mede `display_name` e
 * `note` deste formulario: `[...valor].length` itera por caractere.
 */
function tamanhoEmCaracteres(valor: string): number {
  return [...valor].length;
}

function erroDeTamanho(
  valor: string,
  campo: string,
  minimo: number,
  maximo: number,
): ProblemFieldError | undefined {
  const tamanho = tamanhoEmCaracteres(valor);
  if (tamanho < minimo) {
    return { field: campo, code: 'too_short', message: 'Escreva um pouco mais: tem de sobrar texto depois dos espacos.' };
  }
  if (tamanho > maximo) {
    return { field: campo, code: 'too_long', message: `Encurte para no maximo ${String(maximo)} caracteres.` };
  }
  return undefined;
}

function erroDeEmail(valor: string, campo: string): ProblemFieldError | undefined {
  const tamanho = tamanhoEmCaracteres(valor);
  if (tamanho < PISO_DO_EMAIL || tamanho > TETO_DO_EMAIL || !EMAIL.test(valor)) {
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
    // SEM `teto` aqui, de proposito: o tamanho ja foi conferido na linha de
    // cima, em caracteres. `errosDoEnderecoCompleto` mede o teto dele em
    // unidades UTF-16, e passar 120 de novo recusaria com outro codigo o
    // endereco de 120 caracteres que o contrato e o banco aceitam.
    return errosDoEnderecoCompleto(campo, valor, { prefixo: 'public_contact' });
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
  aviso: AvisoDeRecado,
  desafio: DesafioDoSite,
): RecadosDoSiteService {
  /**
   * PRIMEIRO o desafio, antes de conferir campo e muito antes de gravar: e a
   * ordem do login do painel. Robo nao recebe a lista dos campos que errou, e
   * recado sem pessoa confirmada nao chega ao banco nem a caixa da equipe.
   */
  async function exigirPessoa(token: string | undefined, acao: string, formulario: string): Promise<void> {
    const nota = await desafio.verificador.avaliar(token, acao, desafio.hostDoSite);
    if (nota === undefined || nota < NOTA_MINIMA_DO_CAPTCHA_ADMINISTRATIVO) {
      desafio.registrarRecusa?.({ formulario, nota: nota ?? null });
      throw problemas.envioDoSiteNaoConfirmado();
    }
  }

  return {
    async registrarContato(corpo: CorpoDoContato, tokenDoDesafio?: string): Promise<ReciboDoRecado> {
      await exigirPessoa(tokenDoDesafio, ACAO_DO_CAPTCHA_DO_CONTATO, 'contato');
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

      // ENFILEIRA PRIMEIRO. O aviso vem depois e e melhor-esforco: se cair, o
      // recado ja esta gravado e nao se perde (ver `AvisoDeRecado`).
      const recibo = await recados.registrarContato(
        { motivo: corpo.reason, nome, email, mensagem },
        relogio.now(),
      );
      await aviso.avisar({
        assunto: `Novo contato: ${ROTULO_DO_MOTIVO[corpo.reason]}`,
        linhas: [
          `Motivo: ${ROTULO_DO_MOTIVO[corpo.reason]}`,
          `Nome: ${nome}`,
          `E-mail para responder: ${email}`,
          '',
          mensagem,
        ],
      });
      return recibo;
    },

    async registrarInteresse(corpo: CorpoDoInteresse, tokenDoDesafio?: string): Promise<ReciboDoRecado> {
      await exigirPessoa(tokenDoDesafio, ACAO_DO_CAPTCHA_DO_INTERESSE, 'interesse');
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

      const contatoValor = corpo.public_contact.value.trim();
      const recibo = await recados.registrarInteresse(
        {
          nome,
          atividade: corpo.kind,
          tipoDeEntidade: corpo.entity_kind ?? 'professional',
          cidade,
          uf,
          contatoTipo: corpo.public_contact.kind,
          contatoValor,
          contatoEmail: email,
          ...(bairro === undefined ? {} : { bairro }),
          ...(cep === undefined ? {} : { cep }),
          ...(recado === undefined ? {} : { recado }),
        },
        relogio.now(),
      );
      const onde = `${bairro === undefined ? '' : `${bairro}, `}${cidade}/${uf}${
        cep === undefined ? '' : ` (CEP ${cep})`
      }`;
      const canal = corpo.public_contact.kind === 'instagram' ? 'Instagram' : 'Site';
      await aviso.avisar({
        assunto: `Novo interesse de estabelecimento: ${nome}`,
        linhas: [
          `Negócio: ${nome}`,
          `Tipo: ${corpo.kind}`,
          `Onde: ${onde}`,
          `${canal}: ${contatoValor}`,
          `E-mail para responder: ${email}`,
          ...(recado === undefined ? [] : ['', `Recado: ${recado}`]),
        ],
      });
      return recibo;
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
