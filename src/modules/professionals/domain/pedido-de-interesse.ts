import type { ProblemFieldError } from '../../../shared/http/problem.js';
import { errosDeModeracao } from '../../../shared/texto/moderacao.js';
import { errosDoEnderecoCompleto } from '../../../shared/url/endereco-completo.js';
import type { ConferenciasDeTexto } from '../ports/conferencias-de-texto.js';
import { textoDoConsentimentoDoPedido } from './consentimento-do-pedido-de-interesse.js';
import type { TipoDeEntidade, TipoDeProfissional } from './entrada-do-diretorio.js';

/**
 * O PEDIDO DE INTERESSE do profissional (cliente, 28/11/2026), pelo formulário
 * público de `/para-profissionais`.
 *
 * Os tetos são os de `AdminDirectoryEntryInput`, **copiados dele e não escolhidos
 * aqui**: o formulário pede o mesmo cadastro que a equipe já preenche no painel.
 */
export const MINIMO_DO_NOME = 2;
export const TETO_DO_NOME = 120;
export const MINIMO_DA_APRESENTACAO = 2;
export const TETO_DA_APRESENTACAO = 2000;
export const MINIMO_DA_CIDADE = 2;
export const TETO_DA_CIDADE = 80;
export const MINIMO_DO_BAIRRO = 2;
export const TETO_DO_BAIRRO = 80;
export const MINIMO_DA_RUA = 2;
export const TETO_DA_RUA = 120;
export const MINIMO_DO_NUMERO = 1;
export const TETO_DO_NUMERO = 20;
export const MINIMO_DO_COMPLEMENTO = 1;
export const TETO_DO_COMPLEMENTO = 80;
export const MINIMO_DO_NOME_DE_QUEM_PEDE = 2;
export const TETO_DO_NOME_DE_QUEM_PEDE = 120;
export const MINIMO_DO_EMAIL = 3;
export const TETO_DO_EMAIL = 254;
/** O teto de `DirectoryEntrySiteUrl`: `length('https://') + 253`. */
export const TETO_DO_SITE = 261;

/** O mesmo `CHECK` de `professionals_telefone_formato`, caractere a caractere. */
export const TELEFONE_E164 = /^\+[1-9][0-9]{7,14}$/;

/** O mesmo `CHECK` de `professionals_cep_oito_digitos`. */
export const CEP_DE_OITO_DIGITOS = /^[0-9]{8}$/;

/** A lista fechada das atividades, a MESMA de `professionals.kinds`. */
export const ATIVIDADES_CONHECIDAS: readonly TipoDeProfissional[] = [
  'vet',
  'groomer',
  'walker',
  'sitter',
  'trainer',
  'clinic',
  'store',
  'hospital',
  'boarding',
  'daycare',
];

/** O teto DE FATO é o tamanho da lista fechada, e não um número redondo. */
export const TETO_DE_ATIVIDADES = ATIVIDADES_CONHECIDAS.length;

/** `DirectoryInterestSubmitterRole` do contrato. */
export type PapelDeQuemPede = 'owner' | 'manager' | 'staff' | 'other';

const PAPEIS_CONHECIDOS: readonly PapelDeQuemPede[] = ['owner', 'manager', 'staff', 'other'];

/** `DirectoryInterestSubmitter` do contrato. */
export interface QuemPede {
  readonly name: string;
  readonly email: string;
  readonly role?: PapelDeQuemPede;
}

/** `DirectoryInterestConsent` do contrato. */
export interface ConsentimentoDoCorpo {
  /** Só `true` existe no contrato: não consentir se diz não mandando o pedido. */
  readonly accepted: true;
  readonly consent_version: string;
}

/** `DirectoryInterestRequestInput` do contrato. */
export interface CorpoDoPedidoDeInteresse {
  readonly display_name: string;
  readonly kinds: readonly TipoDeProfissional[];
  readonly entity_kind?: TipoDeEntidade;
  readonly about?: string;
  readonly postal_code?: string;
  readonly street?: string;
  readonly street_number?: string;
  readonly complement?: string;
  readonly neighborhood?: string;
  readonly city: string;
  readonly state: string;
  readonly phone_e164: string;
  readonly site_url?: string;
  readonly submitter: QuemPede;
  readonly consent: ConsentimentoDoCorpo;
}

function errosDeTamanhoOpcional(
  campo: string,
  valor: string | undefined,
  minimo: number,
  maximo: number,
  conferencias: ConferenciasDeTexto,
): ProblemFieldError[] {
  if (valor === undefined) return [];
  return conferencias.errosDeTextoDeUsuario(campo, valor, minimo, maximo);
}

/**
 * As ATIVIDADES: de 1 a 10, sem repetida, e todas da lista fechada.
 *
 * `uniqueItems` do schema já recusa `[vet, vet]` antes de chegar aqui, e esta
 * conferência existe de propósito mesmo assim, pelo motivo que
 * `AdminDirectoryEntryInput.kinds` escreve: o `CHECK` do banco **não alcança
 * unicidade de item**, porque `CHECK` não aceita subconsulta. Então o único lugar
 * onde essa regra pode viver é aqui, e o schema é a primeira linha e não a única.
 */
function errosDasAtividades(kinds: readonly TipoDeProfissional[]): ProblemFieldError[] {
  if (kinds.length === 0) {
    return [{ field: 'kinds', code: 'required', message: 'Marque pelo menos uma atividade.' }];
  }
  if (kinds.length > TETO_DE_ATIVIDADES) {
    return [{ field: 'kinds', code: 'maximum' }];
  }
  const desconhecida = kinds.find((k) => !ATIVIDADES_CONHECIDAS.includes(k));
  if (desconhecida !== undefined) {
    return [{ field: 'kinds', code: 'enum' }];
  }
  if (new Set(kinds).size !== kinds.length) {
    return [{ field: 'kinds', code: 'duplicate_kind' }];
  }
  return [];
}

/**
 * O CONSENTIMENTO. Versão desconhecida é erro de campo, e não um aviso: gravar
 * "consentiu" sem saber o que a pessoa leu é gravar nada.
 */
function errosDoConsentimento(consentimento: ConsentimentoDoCorpo): ProblemFieldError[] {
  if (consentimento.accepted !== true) {
    return [{ field: 'consent.accepted', code: 'enum' }];
  }
  if (textoDoConsentimentoDoPedido(consentimento.consent_version) === undefined) {
    return [
      {
        field: 'consent.consent_version',
        code: 'unknown_consent_version',
        message: 'Recarregue a página e marque a confirmação outra vez.',
      },
    ];
  }
  return [];
}

/**
 * Todos os erros de campo do corpo, **de uma vez**: a tela marca os campos juntos
 * em vez de um por rodada, que é o que o formulário público faz no resumo de
 * erros do topo.
 */
export function errosDoPedidoDeInteresse(
  corpo: CorpoDoPedidoDeInteresse,
  conferencias: ConferenciasDeTexto,
): ProblemFieldError[] {
  const erros: ProblemFieldError[] = [
    ...conferencias.errosDeTextoDeUsuario(
      'display_name',
      corpo.display_name,
      MINIMO_DO_NOME,
      TETO_DO_NOME,
    ),
    ...errosDeModeracao('display_name', corpo.display_name),
    ...errosDasAtividades(corpo.kinds),
    ...errosDeTamanhoOpcional(
      'about',
      corpo.about,
      MINIMO_DA_APRESENTACAO,
      TETO_DA_APRESENTACAO,
      conferencias,
    ),
    ...(corpo.about === undefined ? [] : errosDeModeracao('about', corpo.about)),
    ...conferencias.errosDeTextoDeUsuario(
      'city',
      corpo.city,
      MINIMO_DA_CIDADE,
      TETO_DA_CIDADE,
    ),
    ...errosDeTamanhoOpcional(
      'neighborhood',
      corpo.neighborhood,
      MINIMO_DO_BAIRRO,
      TETO_DO_BAIRRO,
      conferencias,
    ),
    ...errosDeTamanhoOpcional('street', corpo.street, MINIMO_DA_RUA, TETO_DA_RUA, conferencias),
    ...errosDeTamanhoOpcional(
      'street_number',
      corpo.street_number,
      MINIMO_DO_NUMERO,
      TETO_DO_NUMERO,
      conferencias,
    ),
    ...errosDeTamanhoOpcional(
      'complement',
      corpo.complement,
      MINIMO_DO_COMPLEMENTO,
      TETO_DO_COMPLEMENTO,
      conferencias,
    ),
    ...conferencias.errosDeTextoDeUsuario(
      'submitter.name',
      corpo.submitter.name,
      MINIMO_DO_NOME_DE_QUEM_PEDE,
      TETO_DO_NOME_DE_QUEM_PEDE,
    ),
    ...errosDoConsentimento(corpo.consent),
  ];

  // A UF, duas letras. `city` e `state` NAO passam pela moderacao, pelo mesmo
  // juizo de falso positivo da indicacao: nome de cidade nao e texto livre.
  if (corpo.state.trim().length !== 2) {
    erros.push({ field: 'state', code: 'length', message: 'A UF tem duas letras.' });
  }

  if (!TELEFONE_E164.test(corpo.phone_e164.trim())) {
    erros.push({
      field: 'phone_e164',
      code: 'phone_invalid',
      message: 'Escreva o telefone com o código do país, assim: +5511999999999.',
    });
  }

  if (corpo.postal_code !== undefined && !CEP_DE_OITO_DIGITOS.test(corpo.postal_code.trim())) {
    erros.push({ field: 'postal_code', code: 'pattern', message: 'O CEP tem oito dígitos.' });
  }

  // O e-mail de quem pede. **Sem regex propria**: a conferencia de formato que o
  // contrato declara (`format: email`) e a do schema, e uma segunda definicao
  // aqui divergiria dela. O que este arquivo cobra e o que o schema nao cobra:
  // tamanho e a presenca de um `@` com algo dos dois lados.
  const email = corpo.submitter.email.trim();
  const partes = email.split('@');
  if (
    email.length < MINIMO_DO_EMAIL ||
    email.length > TETO_DO_EMAIL ||
    partes.length !== 2 ||
    partes[0] === '' ||
    (partes[1] ?? '') === ''
  ) {
    erros.push({ field: 'submitter.email', code: 'email_invalid' });
  }

  if (
    corpo.submitter.role !== undefined &&
    !PAPEIS_CONHECIDOS.includes(corpo.submitter.role)
  ) {
    erros.push({ field: 'submitter.role', code: 'enum' });
  }

  if (corpo.site_url !== undefined) {
    erros.push(
      ...errosDoEnderecoCompleto('site_url', corpo.site_url.trim(), {
        prefixo: 'site_url',
        teto: TETO_DO_SITE,
      }),
    );
  }

  return erros;
}

/** O recibo, como `DirectoryInterestRequestReceipt` o declara. */
export interface ReciboDoPedidoDeInteresse {
  /**
   * O identificador opaco. **Não é o `id`** (ADR-0010 item 6): 128 bits em
   * base64url, que não carregam o instante de criação dentro.
   */
  readonly reference: string;
  /** A credencial deste pedido, em claro, e a ÚNICA vez que ela existe assim. */
  readonly interest_token: string;
  readonly interest_token_expires_at: string;
  /** Sempre `pending` nesta operação: nada aqui aprova nada. */
  readonly state: 'pending';
  readonly created_at: string;
}

export function projetarReciboDoPedido(gravado: {
  readonly ref: string;
  readonly token: string;
  readonly tokenExpiraEm: Date;
  readonly createdAt: Date;
}): ReciboDoPedidoDeInteresse {
  return {
    reference: gravado.ref,
    interest_token: gravado.token,
    interest_token_expires_at: gravado.tokenExpiraEm.toISOString(),
    state: 'pending',
    created_at: gravado.createdAt.toISOString(),
  };
}

/** `DirectoryInterestImageState` do contrato. */
export type EstadoDaVagaDeImagem = 'absent' | 'processing';

/** `DirectoryInterestImagesView` do contrato. */
export interface VagasDeImagemProjetadas {
  readonly logo: EstadoDaVagaDeImagem;
  readonly photo: EstadoDaVagaDeImagem;
}

/**
 * O estado das duas vagas, e **nada mais**: nunca uma URL, nem quando a derivada
 * ficar pronta. Nada que o pedido carrega aparece para ninguém antes de a equipe
 * aprovar, e devolver um endereço faria a tela parecer publicação.
 *
 * Não há `ready` nem `rejected` nesta projeção, e a ausência é deliberada: quem
 * preencheu o formulário não tem para onde levar essa informação. Quem precisa do
 * estado real da imagem é a fila do painel, e ela lê a esteira direto.
 */
export function projetarVagasDeImagem(pedido: {
  readonly logoImageId: string | null;
  readonly photoImageId: string | null;
}): VagasDeImagemProjetadas {
  return {
    logo: pedido.logoImageId === null ? 'absent' : 'processing',
    photo: pedido.photoImageId === null ? 'absent' : 'processing',
  };
}
