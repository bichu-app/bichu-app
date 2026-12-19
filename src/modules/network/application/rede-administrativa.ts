import { AppError, problemas } from '../../../shared/http/errors.js';
import type { ProblemFieldError } from '../../../shared/http/problem.js';
import { textoDeLugar } from '../../../shared/lugar/texto-de-lugar.js';
import type { Clock, IdGenerator } from '../../../shared/ports/index.js';
import { comoData as comoDataDoRelogio } from '../../../shared/time/clock.js';
import type { OrigemDoEncontro } from '../../../shared/db/schema.js';
import type { AdminAccountId, Instant } from '../../../shared/types/brands.js';
import type { AuditAction, AuditEvent } from '../../audit/ports/audit-log.js';
import {
  comoEtag,
  diferenca,
  encontroAbertoParaDecisao,
  entradaDoCorpo,
  errosDasObservacoes,
  errosDoEndereco,
  errosDoInstagram,
  errosDoLinkDeIngresso,
  handleDoInstagram,
  errosDeTexto,
  errosDoHorario,
  FUSO_PADRAO,
  JANELA_DO_TETO_DA_FILA_EM_MS,
  lerIfMatch,
  mesmaEntrada,
  PORTES,
  podeDecidir,
  pontoMudou,
  projetarAdmissao,
  projetarEncontroAdministrativo,
  projetarPedido,
  retratoDoEncontro,
  slugDoPrivado,
  slugDoTitulo,
  sufixoCurto,
  tempoDoEncontro,
  TAMANHO_MAXIMO_DA_PAGINA_DA_FILA,
  TETO_DE_IMAGENS,
  TETO_DE_LINHAS_DA_FILA_POR_HORA,
  type DecisaoDoPedido,
  type EncontroAdministrativo,
  type EncontroAdministrativoProjetado,
  type EntradaDoCorpo,
  type Lugar,
  type PedidoProjetado,
  type Ponto,
  type PublicacaoAdministrativa,
  type TempoDoEncontro,
  type UnidadeDoValor,
  type Visibilidade,
} from '../domain/escrita-do-encontro.js';
import {
  SlugDoEncontroOcupado,
  type AvisoAosAdministradores,
  type ImagemNaPosicao,
  type MudancaDeEncontro,
  type RedeAdministrativaRepository,
  type TransacaoDaRede,
} from '../ports/rede-administrativa.js';

/** A descricao do encontro (`summary`, "Descricao" no painel). */
export const TETO_DA_DESCRICAO = 200;

/** Quem escreve, para a trilha. */
export interface Autor {
  /** `admin_accounts.id` (ADR-0027 item 20). */
  readonly adminAccountId: AdminAccountId;
  /** Os 8 primeiros bytes, em hex, do hash da sessao (ADR-0027 item 8). */
  readonly sessao: string;
  readonly ip?: string | undefined;
  readonly correlationId?: string | undefined;
}

export interface LugarDoCorpo {
  readonly place_name: string;
  readonly neighborhood: string;
  readonly city: string;
  readonly state: string;
  readonly point?: Ponto | null;
}

export interface ImagemDoCorpo {
  readonly upload_id: string;
  /**
   * **OPCIONAL desde 21/10/2026** (decisao do cliente, dita duas vezes: "pode
   * remover a descricao da imagem").
   */
  readonly alt_text?: string;
}

export interface CorpoDeEncontro {
  readonly slug?: string;
  readonly title: string;
  readonly summary: string;
  readonly place: LugarDoCorpo;
  readonly starts_at: string;
  readonly ends_at?: string;
  readonly time_zone?: string;
  readonly images?: readonly ImagemDoCorpo[];
  readonly accepted_sizes?: readonly string[];
  readonly dog_age?: string;
  readonly vaccination_required?: boolean;
  readonly fenced_off_leash_area?: boolean;
  readonly amenities?: readonly string[];
  readonly visibility?: Visibilidade;
  readonly admission?: EntradaDoCorpo;
  readonly bring_items?: readonly string[];
  readonly notes?: string;
  readonly street_address?: string;
  readonly ticket_url?: string;
  /** A URL COMPLETA do perfil (padrao de 17/10). */
  readonly instagram_url?: string;
}

export interface PatchDeEncontro {
  readonly slug?: string;
  readonly title?: string;
  readonly summary?: string;
  readonly images?: readonly ImagemDoCorpo[];
  readonly accepted_sizes?: readonly string[];
  readonly dog_age?: string;
  readonly vaccination_required?: boolean;
  readonly fenced_off_leash_area?: boolean;
  readonly amenities?: readonly string[];
  readonly bring_items?: readonly string[];
  readonly notes?: string | null;
  readonly ticket_url?: string | null;
  /** A URL COMPLETA do perfil, ou `null` para tirar. */
  readonly instagram_url?: string | null;
}

export interface CorpoDeMudancaDeLugar {
  readonly place?: LugarDoCorpo;
  /**
   * O endereco por extenso. Muda SO por aqui, e nao pelo PATCH: mudar onde o
   * encontro acontece e T11, e esta rota exige reautenticacao, motivo e aviso a
   * todos os administradores.
   */
  readonly street_address?: string | null;
  readonly starts_at?: string;
  readonly ends_at?: string | null;
  readonly time_zone?: string;
  readonly reason: string;
}

export interface CorpoDeCancelamento {
  readonly note: string;
}

export interface CorpoDeMudancaDeAcesso {
  readonly visibility?: Visibilidade;
  readonly admission?: EntradaDoCorpo;
  readonly reason: string;
}

export interface Escrito<T> {
  readonly recurso: T;
  readonly etag: string;
}

export interface PaginaProjetada<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly limit: number;
  readonly total: number;
}

export interface DependenciasDaRedeAdministrativa {
  readonly repositorio: RedeAdministrativaRepository;
  readonly avisos: AvisoAosAdministradores;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  readonly urlDeMidia: (chave: string) => string;
  /** `INSTAGRAM_PROFILE_BASE_URL`, da configuracao. */
  readonly baseDoPerfilDoInstagram?: string | null;
  /** Log estruturado de ocorrencia: aviso que nao saiu, teto da fila estourado. */
  readonly registrarOcorrencia: (dados: Record<string, unknown>, mensagem: string) => void;
}

function slugOcupado(): AppError {
  return new AppError('slug-taken', 'Este endereço já está em uso');
}

function versaoMudou(): AppError {
  return new AppError('precondition-failed', 'Alguém alterou isto antes de você', {
    detail: 'Recarregue para ver a versão atual antes de salvar.',
  });
}

function versaoExigida(ifMatch: string | string[] | undefined): number {
  const lida = lerIfMatch(ifMatch);
  if (lida.tipo === 'ausente') throw new AppError('precondition-required', 'Falta a versão que você leu');
  if (lida.tipo === 'invalida') throw versaoMudou();
  return lida.versao;
}

function recusa(field: string, code: string, message: string): AppError {
  return problemas.validacao([{ field, code, message }]);
}

async function comSlugLivre<T>(escrever: () => Promise<T>): Promise<T> {
  try {
    return await escrever();
  } catch (erro) {
    if (erro instanceof SlugDoEncontroOcupado) throw slugOcupado();
    throw erro;
  }
}

function errosDoLugar(lugar: LugarDoCorpo, prefixo = 'place'): ProblemFieldError[] {
  return [
    ...errosDeTexto(`${prefixo}.place_name`, lugar.place_name, 2, 80),
    ...errosDeTexto(`${prefixo}.neighborhood`, lugar.neighborhood, 2, 60),
    ...errosDeTexto(`${prefixo}.city`, lugar.city, 2, 60),
  ];
}

function lugarDoCorpo(lugar: LugarDoCorpo): Lugar {
  return {
    placeName: lugar.place_name.trim(),
    neighborhood: textoDeLugar(lugar.neighborhood),
    city: textoDeLugar(lugar.city),
    state: textoDeLugar(lugar.state),
    ponto: lugar.point ?? null,
  };
}

function errosDaGaleria(imagens: readonly ImagemDoCorpo[] | undefined): ProblemFieldError[] {
  if (imagens === undefined) return [];
  const erros: ProblemFieldError[] = [];
  if (imagens.length > TETO_DE_IMAGENS) {
    erros.push({ field: 'images', code: 'too_many_images', message: `Até ${String(TETO_DE_IMAGENS)} imagens.` });
  }
  if (new Set(imagens.map((i) => i.upload_id.toLowerCase())).size !== imagens.length) {
    erros.push({ field: 'images', code: 'duplicate_upload', message: 'A mesma imagem apareceu duas vezes.' });
  }
  imagens.forEach((imagem, n) => {
    if (imagem.alt_text === undefined) return;
    erros.push(...errosDeTexto(`images[${String(n)}].alt_text`, imagem.alt_text, 2, 150));
  });
  return erros;
}

function errosDosPortes(portes: readonly string[] | undefined): ProblemFieldError[] {
  if (portes === undefined) return [];
  const validos = portes.every((p) => (PORTES as readonly string[]).includes(p));
  if (portes.length === 0 || !validos || new Set(portes).size !== portes.length) {
    return [{ field: 'accepted_sizes', code: 'sizes_invalid', message: 'De um a quatro portes, sem repetir.' }];
  }
  return [];
}

function comoData(texto: string, campo: string): Date {
  const instante = Date.parse(texto);
  if (Number.isNaN(instante)) throw recusa(campo, 'invalid_date', 'Data e hora inválidas.');
  return comoDataDoRelogio(instante as Instant);
}

function descreverLugar(lugar: Lugar): string {
  return `${lugar.placeName}, ${lugar.neighborhood}, ${lugar.city}/${lugar.state}`;
}

function descreverEntrada(e: EncontroAdministrativo['entrada']): string {
  if (e.tipo === 'free') return 'gratuito';
  const unidade: Record<UnidadeDoValor, string> = {
    per_dog: 'por pet',
    per_pet: 'por pet',
    per_person: 'por humano',
    per_pair: 'por dupla (1 humano + 1 pet)',
    per_two_people: 'por dupla de humanos (2 humanos)',
  };
  return `R$ ${(e.centavos / 100).toFixed(2).replace('.', ',')} ${unidade[e.unidade]}`;
}

export class RedeAdministrativa {
  constructor(private readonly deps: DependenciasDaRedeAdministrativa) {}

  private agora(): Instant {
    return this.deps.clock.now();
  }

  private evento(
    autor: Autor,
    action: AuditAction,
    resourceKind: string,
    resourceId: string | undefined,
    corpo: { before?: Record<string, unknown>; after?: Record<string, unknown>; extra?: Record<string, unknown> },
  ): AuditEvent {
    return {
      actorKind: 'admin',
      actorAdminId: autor.adminAccountId,
      actorIp: autor.ip,
      correlationId: autor.correlationId,
      action,
      resourceKind,
      resourceId,
      before: corpo.before,
      after: corpo.after,
      metadata: { ...(corpo.extra ?? {}), surface: 'admin', session: autor.sessao },
    };
  }

  private escrito(e: EncontroAdministrativo): Escrito<EncontroAdministrativoProjetado> {
    return { recurso: projetarEncontroAdministrativo(e, this.agora(), this.deps.urlDeMidia, this.deps.baseDoPerfilDoInstagram ?? null), etag: comoEtag(e.version) };
  }

  /** Depois do `COMMIT`. A falha fica no log, com a correlacao, e nao desfaz nada. */
  private async avisarAdministradores(autor: Autor, assunto: string, linhas: readonly string[]): Promise<void> {
    try {
      await this.deps.avisos.avisar({ assunto, linhas });
    } catch (erro) {
      this.deps.registrarOcorrencia(
        { evento: 'admin.network_event.notice_failed', correlationId: autor.correlationId, err: String(erro) },
        'aviso aos administradores nao saiu',
      );
    }
  }

  async listarEncontros(recorte: {
    q?: string | undefined;
    publicacao?: PublicacaoAdministrativa | undefined;
    tempo?: TempoDoEncontro | undefined;
    visibilidade?: Visibilidade | undefined;
    origem?: OrigemDoEncontro | undefined;
    city?: string | undefined;
    sort: 'agenda' | 'atualizado';
    page: number;
    limit: number;
  }): Promise<PaginaProjetada<EncontroAdministrativoProjetado> & { effective_sort: 'agenda' | 'atualizado' }> {
    const agora = this.agora();
    const pagina = await this.deps.repositorio.listarEncontros({ ...recorte, agora });
    return {
      items: pagina.itens.map((e) => projetarEncontroAdministrativo(e, agora, this.deps.urlDeMidia, this.deps.baseDoPerfilDoInstagram ?? null)),
      page: recorte.page,
      limit: recorte.limit,
      total: pagina.total,
      effective_sort: recorte.sort,
    };
  }

  async lerEncontro(slug: string): Promise<Escrito<EncontroAdministrativoProjetado>> {
    const encontro = await this.deps.repositorio.encontroPorSlug(slug);
    if (encontro === null) throw problemas.naoEncontrado();
    return this.escrito(encontro);
  }

  /**
   * **Cria em RASCUNHO** (decisao do cliente de 15/11/2026, ADR-0027 item 25):
   * *"preciso que novos eventos cadastrados sejam sempre salvos como Rascunho,
   * para depois eu aprovar manualmente depois"*. Nasce `draft`,
   * `origin = admin`, `published_at` nulo, e **nao aparece no app**.
   *
   * Isto ALTERA o item 12.9 ("criar e publicar"), e so para o painel: o
   * encontro da comunidade continua publicando direto (ADR-0025 emenda 3).
   *
   * **Nao avisa os administradores, e a ausencia e a decisao.** O aviso (D52) e
   * o balde `admin_publication` passaram para `publicarEncontro`: os dois
   * descrevem publicacao, e esta operacao parou de publicar. A validacao do
   * corpo fica INTEIRA aqui -- o rascunho do encontro nasce completo, ao
   * contrario do da `Loja`.
   */
  async criarEncontro(autor: Autor, corpo: CorpoDeEncontro): Promise<Escrito<EncontroAdministrativoProjetado>> {
    const agora = this.agora();
    const visibilidade = corpo.visibility ?? 'public';
    const startsAt = comoData(corpo.starts_at, 'starts_at');
    const endsAt = corpo.ends_at === undefined ? null : comoData(corpo.ends_at, 'ends_at');
    const timeZone = corpo.time_zone ?? FUSO_PADRAO;
    const entrada = entradaDoCorpo(corpo.admission);
    const erros: ProblemFieldError[] = [
      ...errosDeTexto('title', corpo.title, 2, 120),
      ...errosDeTexto('summary', corpo.summary, 2, TETO_DA_DESCRICAO),
      ...errosDoLugar(corpo.place),
      ...errosDoHorario(startsAt, endsAt, timeZone, agora),
      ...errosDaGaleria(corpo.images),
      ...errosDosPortes(corpo.accepted_sizes),
      ...(corpo.notes === undefined ? [] : errosDasObservacoes('notes', corpo.notes)),
      ...(corpo.street_address === undefined ? [] : errosDoEndereco('street_address', corpo.street_address)),
      ...(corpo.ticket_url === undefined ? [] : errosDoLinkDeIngresso('ticket_url', corpo.ticket_url)),
      ...(corpo.instagram_url === undefined ? [] : errosDoInstagram('instagram_url', corpo.instagram_url)),
      ...('erros' in entrada ? entrada.erros : []),
    ];
    if (visibilidade === 'private' && corpo.slug !== undefined) {
      erros.push({
        field: 'slug',
        code: 'private_slug_is_generated',
        message: 'O endereço do encontro privado é gerado pelo servidor.',
      });
    }
    if (erros.length > 0 || 'erros' in entrada) throw problemas.validacao(erros);

    const criado = await this.deps.repositorio.emTransacao(async (tx) => {
      const id = this.deps.ids.uuidv7();
      const inserir = (slug: string) =>
        tx.inserirEncontro({
          id,
          autorDoPainel: autor.adminAccountId,
          slug,
          title: corpo.title.trim(),
          summary: corpo.summary.trim(),
          lugar: lugarDoCorpo(corpo.place),
          startsAt,
          endsAt,
          timeZone,
          visibilidade,
          entrada: entrada.entrada,
          idadeDosCaes: corpo.dog_age ?? 'any',
          vacinacaoExigida: corpo.vaccination_required ?? true,
          areaCercada: corpo.fenced_off_leash_area ?? false,
          observacoes: corpo.notes === undefined ? null : corpo.notes.trim(),
          endereco: corpo.street_address === undefined ? null : corpo.street_address.trim(),
          linkDeIngresso: corpo.ticket_url === undefined ? null : corpo.ticket_url.trim(),
          instagram: corpo.instagram_url === undefined ? null : handleDoInstagram(corpo.instagram_url),
          agora,
        });
      if (visibilidade === 'private') {
        await comSlugLivre(() => inserir(slugDoPrivado(this.deps.ids.random128())));
      } else if (corpo.slug !== undefined) {
        await comSlugLivre(() => inserir(corpo.slug as string));
      } else {
        await this.inserirComSlugDerivado(tx, corpo.title, inserir);
      }

      await tx.substituirPortes(id, corpo.accepted_sizes ?? PORTES);
      if (corpo.amenities !== undefined) await tx.substituirEstrutura(id, corpo.amenities);
      if (corpo.bring_items !== undefined) await tx.substituirParaLevar(id, corpo.bring_items);
      if (corpo.images !== undefined) await this.aplicarGaleria(tx, id, corpo.images, agora);
      const completo = await tx.recarregarEncontro(id);

      await tx.registrarNaTrilha(
        this.evento(autor, 'admin.network_event.created', 'network_event', id, { after: retratoDoEncontro(completo) }),
      );
      return completo;
    });

    // SEM aviso aos administradores. Ver o cabecalho deste metodo: o e-mail de
    // D52 mora em `publicarEncontro` desde 15/11/2026.
    return this.escrito(criado);
  }

  /**
   * **Publica o rascunho** (decisao do cliente de 15/11/2026, ADR-0027 item 25).
   * E a "aprovacao manual" que ele pediu, e e aqui que o encontro passa a
   * aparecer no app.
   *
   * **NAO e idempotente, ao contrario de `publishAdminStoreItem`.** La,
   * republicar responde 200 sem nova linha de trilha, porque a publicacao do
   * item e reversivel e republicar e o caminho de volta. Aqui ela nao e --
   * cancelar nao tem volta --, e publicar dispara e-mail para a equipe inteira.
   * Um 200 silencioso diria a quem opera que a chamada fez algo quando ela nao
   * fez, ou reenviaria o aviso. `published`, `cancelled` e `removed` recusam, os
   * tres com o mesmo `event_not_draft`.
   *
   * **Nao ha recusa por rascunho incompleto.** O rascunho do encontro nasce
   * completo (`criarEncontro` cobra o corpo inteiro), nenhuma coluna de
   * `network_events` foi afrouxada, e por isso nao existe campo que so a
   * publicacao exija -- a regua de cinco campos da `Loja` nao tem analogo aqui.
   * O que a publicacao confere e o RELOGIO: rascunho esquecido ate depois da
   * data nao entra no app como encontro futuro.
   */
  async publicarEncontro(
    autor: Autor,
    slug: string,
    ifMatch: string | string[] | undefined,
  ): Promise<Escrito<EncontroAdministrativoProjetado>> {
    const versao = versaoExigida(ifMatch);
    const agora = this.agora();

    const publicado = await this.deps.repositorio.emTransacao(async (tx) => {
      const atual = await tx.encontroPorSlug(slug);
      if (atual === null) throw problemas.naoEncontrado();
      if (atual.publicacao !== 'draft') {
        throw recusa('publication_status', 'event_not_draft', 'Só encontro em rascunho pode ser publicado.');
      }
      if (tempoDoEncontro(atual, agora) === 'ended') {
        throw recusa('starts_at', 'event_in_past', 'Este rascunho já passou. Não dá para publicar um encontro que terminou.');
      }
      const ok = await tx.atualizarEncontro(
        atual.id,
        versao,
        { publicacao: 'published', publishedAt: comoDataDoRelogio(agora) },
        agora,
      );
      if (!ok) throw versaoMudou();
      const completo = await tx.recarregarEncontro(atual.id);
      await tx.registrarNaTrilha(
        this.evento(autor, 'admin.network_event.published', 'network_event', atual.id, {
          before: { publication_status: 'draft', published_at: null },
          after: { publication_status: 'published', published_at: completo.publishedAt?.toISOString() ?? null },
        }),
      );
      return completo;
    });

    // O aviso de D52, que ate 15/11/2026 saia da criacao. Depois do COMMIT, como
    // todos os outros: a falha fica no log e nao desfaz a publicacao.
    await this.avisarAdministradores(autor, `Evento publicado: ${publicado.title}`, [
      'Um evento da Rede foi publicado no painel. Ele já aparece no app.',
      `Título: ${publicado.title}`,
      `Visibilidade: ${publicado.visibilidade === 'private' ? 'privado' : 'público'}`,
      `Lugar: ${descreverLugar(publicado.lugar)}${publicado.lugar.ponto === null ? '' : ' (com ponto no mapa)'}`,
      `Endereço: ${publicado.endereco ?? '(sem endereço)'}`,
      `Início: ${publicado.startsAt.toISOString()} (${publicado.timeZone})`,
      `Condição de acesso: ${descreverEntrada(publicado.entrada)}`,
      'Se você não reconhece esta publicação, avise o responsável pelo painel.',
    ]);
    return this.escrito(publicado);
  }

  private async inserirComSlugDerivado(
    tx: TransacaoDaRede,
    titulo: string,
    inserir: (slug: string) => Promise<void>,
  ): Promise<void> {
    for (let tentativa = 0; tentativa < 5; tentativa += 1) {
      const semSufixo = tentativa === 0 ? slugDoTitulo(titulo) : undefined;
      const candidato =
        semSufixo !== undefined && !(await tx.existeSlug(semSufixo))
          ? semSufixo
          : (slugDoTitulo(titulo, sufixoCurto(this.deps.ids.random128())) ??
            `encontro-${sufixoCurto(this.deps.ids.random128())}`);
      try {
        await inserir(candidato);
        return;
      } catch (erro) {
        if (!(erro instanceof SlugDoEncontroOcupado)) throw erro;
      }
    }
    throw slugOcupado();
  }

  /**
   * Sem data, horario, fuso, lugar, visibilidade nem condicao de acesso (o corpo nem
   * os tem).
   */
  async alterarEncontro(
    autor: Autor,
    slug: string,
    ifMatch: string | string[] | undefined,
    patch: PatchDeEncontro,
  ): Promise<Escrito<EncontroAdministrativoProjetado>> {
    const versao = versaoExigida(ifMatch);
    const agora = this.agora();
    const erros: ProblemFieldError[] = [
      ...(patch.title === undefined ? [] : errosDeTexto('title', patch.title, 2, 120)),
      ...(patch.summary === undefined ? [] : errosDeTexto('summary', patch.summary, 2, TETO_DA_DESCRICAO)),
      ...errosDaGaleria(patch.images),
      ...errosDosPortes(patch.accepted_sizes),
      ...(patch.notes === undefined || patch.notes === null ? [] : errosDasObservacoes('notes', patch.notes)),
      ...(patch.ticket_url === undefined || patch.ticket_url === null
        ? []
        : errosDoLinkDeIngresso('ticket_url', patch.ticket_url)),
      ...(patch.instagram_url === undefined || patch.instagram_url === null
        ? []
        : errosDoInstagram('instagram_url', patch.instagram_url)),
    ];
    if (erros.length > 0) throw problemas.validacao(erros);

    const { antes, depois } = await this.deps.repositorio.emTransacao(async (tx) => {
      const atual = await tx.encontroPorSlug(slug);
      if (atual === null) throw problemas.naoEncontrado();
      if (atual.publicacao === 'removed') throw recusa('publication_status', 'event_removed', 'Encontro removido não se edita.');
      if (patch.slug !== undefined && patch.slug !== atual.slug && atual.visibilidade === 'private') {
        throw recusa('slug', 'private_slug_is_generated', 'O endereço do encontro privado é gerado pelo servidor.');
      }
      const mudanca: MudancaDeEncontro = {
        ...(patch.slug === undefined ? {} : { slug: patch.slug }),
        ...(patch.title === undefined ? {} : { title: patch.title.trim() }),
        ...(patch.summary === undefined ? {} : { summary: patch.summary.trim() }),
        ...(patch.dog_age === undefined ? {} : { idadeDosCaes: patch.dog_age }),
        ...(patch.vaccination_required === undefined ? {} : { vacinacaoExigida: patch.vaccination_required }),
        ...(patch.fenced_off_leash_area === undefined ? {} : { areaCercada: patch.fenced_off_leash_area }),
        ...(patch.notes === undefined ? {} : { observacoes: patch.notes === null ? null : patch.notes.trim() }),
        ...(patch.ticket_url === undefined
          ? {}
          : { linkDeIngresso: patch.ticket_url === null ? null : patch.ticket_url.trim() }),
        ...(patch.instagram_url === undefined
          ? {}
          : { instagram: patch.instagram_url === null ? null : handleDoInstagram(patch.instagram_url) }),
      };
      const ok = await comSlugLivre(() => tx.atualizarEncontro(atual.id, versao, mudanca, agora));
      if (!ok) throw versaoMudou();
      if (patch.accepted_sizes !== undefined) await tx.substituirPortes(atual.id, patch.accepted_sizes);
      if (patch.amenities !== undefined) await tx.substituirEstrutura(atual.id, patch.amenities);
      if (patch.bring_items !== undefined) await tx.substituirParaLevar(atual.id, patch.bring_items);
      if (patch.images !== undefined) await this.aplicarGaleria(tx, atual.id, patch.images, agora);
      const completo = await tx.recarregarEncontro(atual.id);
      await tx.registrarNaTrilha(
        this.evento(
          autor,
          'admin.network_event.updated',
          'network_event',
          atual.id,
          diferenca(retratoDoEncontro(atual), retratoDoEncontro(completo)),
        ),
      );
      return { antes: atual, depois: completo };
    });

    if (antes.linkDeIngresso !== depois.linkDeIngresso || antes.instagram !== depois.instagram) {
      await this.avisarAdministradores(autor, `Links alterados: ${depois.title}`, [
        'O link de ingresso ou o Instagram de um evento da Rede foi alterado.',
        `Evento: ${depois.title}`,
        `Link de ingresso antes: ${antes.linkDeIngresso ?? '(sem link)'}`,
        `Link de ingresso depois: ${depois.linkDeIngresso ?? '(sem link)'}`,
        `Instagram antes: ${antes.instagram === null ? '(sem Instagram)' : `@${antes.instagram}`}`,
        `Instagram depois: ${depois.instagram === null ? '(sem Instagram)' : `@${depois.instagram}`}`,
        'Se você não reconhece esta mudança, avise o responsável pelo painel.',
      ]);
    }
    if (antes.observacoes !== depois.observacoes) {
      await this.avisarAdministradores(autor, `Observações alteradas: ${depois.title}`, [
        'As observações de um evento da Rede foram alteradas (D60).',
        `Evento: ${depois.title}`,
        `Antes: ${antes.observacoes ?? '(sem observações)'}`,
        `Depois: ${depois.observacoes ?? '(sem observações)'}`,
        'Se você não reconhece esta mudança, avise o responsável pelo painel.',
      ]);
    }
    return this.escrito(depois);
  }

  /** T11: o encontro que reuniria caes onde e quando um invasor quiser. */
  async moverEncontro(
    autor: Autor,
    slug: string,
    ifMatch: string | string[] | undefined,
    corpo: CorpoDeMudancaDeLugar,
  ): Promise<Escrito<EncontroAdministrativoProjetado>> {
    const versao = versaoExigida(ifMatch);
    const agora = this.agora();
    const erros: ProblemFieldError[] = [
      ...errosDeTexto('reason', corpo.reason, 2, 280),
      ...(corpo.place === undefined ? [] : errosDoLugar(corpo.place)),
      ...(corpo.street_address === undefined || corpo.street_address === null
        ? []
        : errosDoEndereco('street_address', corpo.street_address)),
    ];
    if (
      corpo.place === undefined &&
      corpo.street_address === undefined &&
      corpo.starts_at === undefined &&
      corpo.ends_at === undefined &&
      corpo.time_zone === undefined
    ) {
      erros.push({ field: 'place', code: 'nothing_to_relocate', message: 'Diga o que muda: lugar, endereço, horário ou fuso.' });
    }
    if (erros.length > 0) throw problemas.validacao(erros);

    const { antes, depois } = await this.deps.repositorio.emTransacao(async (tx) => {
      const atual = await tx.encontroPorSlug(slug);
      if (atual === null) throw problemas.naoEncontrado();
      // RASCUNHO TAMBEM MUDA (decisao do cliente de 15/11/2026): "Sim, editar
      // antes de publicar" -- ele corrige data, horario e lugar enquanto o
      // encontro esta em rascunho. `cancelled` e `removed` continuam recusando,
      // e o codigo `event_not_published` descreve exatamente esses dois ("nao
      // esta MAIS publicado"), que e o que o contrato ja dizia.
      if (atual.publicacao !== 'draft' && atual.publicacao !== 'published') {
        throw recusa('publication_status', 'event_not_published', 'Só encontro em rascunho ou publicado muda de lugar ou horário.');
      }
      const startsAt = corpo.starts_at === undefined ? atual.startsAt : comoData(corpo.starts_at, 'starts_at');
      const endsAt =
        corpo.ends_at === undefined ? atual.endsAt : corpo.ends_at === null ? null : comoData(corpo.ends_at, 'ends_at');
      const timeZone = corpo.time_zone ?? atual.timeZone;
      const errosDoTempo = errosDoHorario(startsAt, endsAt, timeZone, agora);
      if (errosDoTempo.length > 0) throw problemas.validacao(errosDoTempo);

      const mudanca: MudancaDeEncontro = {
        ...(corpo.place === undefined ? {} : { lugar: lugarDoCorpo(corpo.place) }),
        ...(corpo.street_address === undefined
          ? {}
          : { endereco: corpo.street_address === null ? null : corpo.street_address.trim() }),
        startsAt,
        endsAt,
        timeZone,
      };
      const ok = await tx.atualizarEncontro(atual.id, versao, mudanca, agora);
      if (!ok) throw versaoMudou();
      const completo = await tx.recarregarEncontro(atual.id);
      const { before, after } = diferenca(retratoDoEncontro(atual), retratoDoEncontro(completo));
      await tx.registrarNaTrilha(
        this.evento(autor, 'admin.network_event.relocated', 'network_event', atual.id, {
          before,
          after: { ...after, point_changed: pontoMudou(atual.lugar.ponto, completo.lugar.ponto) },
          extra: { reason: corpo.reason.trim() },
        }),
      );
      return { antes: atual, depois: completo };
    });

    // O AVISO E CONDICIONAL AO ESTADO, e e a unica coisa que distingue mover um
    // rascunho de mover um publicado (decisao do cliente de 15/11/2026): *"sem
    // avisar ninguem, porque nao ha quem avisar: o evento ainda nao existe para
    // o publico"*. O aviso e consequencia de ser PUBLICO, nao de ser mudado.
    //
    // A trilha, ao contrario, sai nos dois casos -- ela esta dentro da transacao,
    // acima, e e o registro de quem mudou o que. Rascunho sem aviso nao e
    // rascunho sem registro.
    //
    // `antes.publicacao`, e nao `depois`: mover nao muda estado de publicacao, e
    // ler o estado de antes deixa dito que a decisao e sobre o encontro que
    // ESTAVA la, nao sobre um efeito da propria operacao.
    if (antes.publicacao !== 'published') return this.escrito(depois);

    await this.avisarAdministradores(autor, `Evento movido: ${depois.title}`, [
      'Um evento publicado mudou de lugar ou de horário (T11).',
      `Evento: ${depois.title}`,
      `Motivo informado: ${corpo.reason.trim()}`,
      `Lugar antes: ${descreverLugar(antes.lugar)}`,
      `Lugar depois: ${descreverLugar(depois.lugar)}`,
      `Endereço antes: ${antes.endereco ?? '(sem endereço)'}`,
      `Endereço depois: ${depois.endereco ?? '(sem endereço)'}`,
      `Ponto no mapa: ${pontoMudou(antes.lugar.ponto, depois.lugar.ponto) ? 'alterado' : 'sem mudança'}`,
      `Início antes: ${antes.startsAt.toISOString()} (${antes.timeZone})`,
      `Início depois: ${depois.startsAt.toISOString()} (${depois.timeZone})`,
      'Se você não reconhece esta mudança, avise o responsável pelo painel agora.',
    ]);
    return this.escrito(depois);
  }

  /**
   * Publico que vira privado ganha `slug` novo, gerado, e o antigo passa a 404 sem
   * redirecionamento; privado que vira publico mantem o `slug` e deixa os pedidos
   * como estao.
   */
  async mudarAcesso(
    autor: Autor,
    slug: string,
    ifMatch: string | string[] | undefined,
    corpo: CorpoDeMudancaDeAcesso,
  ): Promise<Escrito<EncontroAdministrativoProjetado>> {
    const versao = versaoExigida(ifMatch);
    const agora = this.agora();
    const entrada = corpo.admission === undefined ? undefined : entradaDoCorpo(corpo.admission);
    const erros: ProblemFieldError[] = [
      ...errosDeTexto('reason', corpo.reason, 2, 280),
      ...(entrada !== undefined && 'erros' in entrada ? entrada.erros : []),
    ];
    if (corpo.visibility === undefined && corpo.admission === undefined) {
      erros.push({ field: 'visibility', code: 'nothing_to_change', message: 'Diga o que muda: visibilidade ou acesso.' });
    }
    if (erros.length > 0) throw problemas.validacao(erros);

    const resultado = await this.deps.repositorio.emTransacao(async (tx) => {
      const atual = await tx.encontroPorSlug(slug);
      if (atual === null) throw problemas.naoEncontrado();
      // RASCUNHO TAMBEM MUDA (decisao do cliente de 15/11/2026, a terceira do
      // dia): *"Sim, abrir junto"* -- ele ajusta valor e visibilidade enquanto o
      // encontro esta em rascunho. Mesma guarda do `moverEncontro`, no mesmo
      // ponto e na mesma forma, de proposito: as duas rotas respondem a mesma
      // pergunta ("este encontro ainda se edita?") e divergir na escrita de uma
      // delas seria a divergencia que o desenho veio evitar.
      if (atual.publicacao !== 'draft' && atual.publicacao !== 'published') {
        throw recusa('publication_status', 'event_not_published', 'Só encontro em rascunho ou publicado muda a condição de acesso.');
      }
      const novaEntrada = entrada !== undefined && 'entrada' in entrada ? entrada.entrada : atual.entrada;
      const novaVisibilidade = corpo.visibility ?? atual.visibilidade;
      const mudou = novaVisibilidade !== atual.visibilidade || !mesmaEntrada(novaEntrada, atual.entrada);
      if (!mudou) return { antes: atual, depois: atual, mudou };

      const viraPrivado = atual.visibilidade === 'public' && novaVisibilidade === 'private';
      const mudanca: MudancaDeEncontro = {
        visibilidade: novaVisibilidade,
        entrada: novaEntrada,
        ...(viraPrivado ? { slug: slugDoPrivado(this.deps.ids.random128()) } : {}),
      };
      const ok = await comSlugLivre(() => tx.atualizarEncontro(atual.id, versao, mudanca, agora));
      if (!ok) throw versaoMudou();
      const completo = await tx.recarregarEncontro(atual.id);
      await tx.registrarNaTrilha(
        this.evento(autor, 'admin.network_event.access_changed', 'network_event', atual.id, {
          before: { visibility: atual.visibilidade, admission: projetarAdmissao(atual.entrada), slug: atual.slug },
          after: { visibility: completo.visibilidade, admission: projetarAdmissao(completo.entrada), slug: completo.slug },
          extra: { reason: corpo.reason.trim() },
        }),
      );
      return { antes: atual, depois: completo, mudou };
    });

    // Duas condicoes, e as duas sao velhas de propositos diferentes: `mudou`
    // existe para nao avisar sobre mudanca que nao aconteceu, e
    // `antes.publicacao === 'published'` e a MESMA condicao de estado que
    // `moverEncontro` usa (15/11/2026) -- em rascunho nao ha quem avisar. A
    // trilha fica dentro da transacao, acima, e sai nos dois estados.
    if (resultado.mudou && resultado.antes.publicacao === 'published') {
      const { antes, depois } = resultado;
      await this.avisarAdministradores(autor, `Condição de acesso alterada: ${depois.title}`, [
        'A visibilidade ou a condição de acesso de um evento publicado mudou.',
        `Evento: ${depois.title}`,
        `Motivo informado: ${corpo.reason.trim()}`,
        `Visibilidade: ${antes.visibilidade} -> ${depois.visibilidade}`,
        `Acesso: ${descreverEntrada(antes.entrada)} -> ${descreverEntrada(depois.entrada)}`,
        'Se você não reconhece esta mudança, avise o responsável pelo painel agora.',
      ]);
    }
    return this.escrito(resultado.depois);
  }

  /** So a partir de `published`, sem volta. */
  async cancelarEncontro(
    autor: Autor,
    slug: string,
    ifMatch: string | string[] | undefined,
    corpo: CorpoDeCancelamento,
  ): Promise<Escrito<EncontroAdministrativoProjetado>> {
    const versao = versaoExigida(ifMatch);
    const agora = this.agora();
    const erros = errosDeTexto('note', corpo.note, 2, 280);
    if (erros.length > 0) throw problemas.validacao(erros);

    const cancelado = await this.deps.repositorio.emTransacao(async (tx) => {
      const atual = await tx.encontroPorSlug(slug);
      if (atual === null) throw problemas.naoEncontrado();
      if (atual.publicacao !== 'published') {
        throw recusa('publication_status', 'event_not_published', 'Só encontro publicado pode ser cancelado.');
      }
      const ok = await tx.atualizarEncontro(
        atual.id,
        versao,
        { publicacao: 'cancelled', cancelledAt: comoDataDoRelogio(agora), cancellationNote: corpo.note.trim() },
        agora,
      );
      if (!ok) throw versaoMudou();
      const completo = await tx.recarregarEncontro(atual.id);
      await tx.registrarNaTrilha(
        this.evento(autor, 'admin.network_event.cancelled', 'network_event', atual.id, {
          before: { publication_status: 'published' },
          after: { publication_status: 'cancelled', cancellation_note: completo.cancellationNote },
        }),
      );
      return completo;
    });

    await this.avisarAdministradores(autor, `Evento cancelado: ${cancelado.title}`, [
      'Um evento publicado foi cancelado. Ele continua no app como cancelado até o fim previsto.',
      `Evento: ${cancelado.title}`,
      `Motivo registrado: ${cancelado.cancellationNote ?? ''}`,
      'Se você não reconhece este cancelamento, avise o responsável pelo painel.',
    ]);
    return this.escrito(cancelado);
  }

  /** Terminal. Ja removido responde 204 sem nova linha de trilha. */
  async removerEncontro(autor: Autor, slug: string, ifMatch: string | string[] | undefined): Promise<void> {
    const versao = versaoExigida(ifMatch);
    await this.deps.repositorio.emTransacao(async (tx) => {
      const atual = await tx.encontroPorSlug(slug);
      if (atual === null) throw problemas.naoEncontrado();
      if (atual.publicacao === 'removed') return;
      const ok = await tx.atualizarEncontro(atual.id, versao, { publicacao: 'removed' }, this.agora());
      if (!ok) throw versaoMudou();
      await tx.registrarNaTrilha(
        this.evento(autor, 'admin.network_event.removed', 'network_event', atual.id, {
          before: { publication_status: atual.publicacao },
          after: { publication_status: 'removed' },
        }),
      );
    });
  }

  private async aplicarGaleria(
    tx: TransacaoDaRede,
    eventoId: string,
    imagens: readonly ImagemDoCorpo[],
    agora: Instant,
  ): Promise<void> {
    const galeria: ImagemNaPosicao[] = [];
    for (const [position, imagem] of imagens.entries()) {
      const imageId = await this.imagemDoEnvio(tx, eventoId, imagem.upload_id, agora);
      galeria.push({ imageId, position, altText: imagem.alt_text?.trim() ?? null });
    }
    await tx.substituirImagens(eventoId, galeria);
  }

  /** A confirmacao do envio e a propria escrita do encontro (ADR-0027 item 10). */
  private async imagemDoEnvio(tx: TransacaoDaRede, eventoId: string, uploadId: string, agora: Instant): Promise<string> {
    const recusaDaImagem = (): AppError =>
      recusa('images', 'upload_not_usable', 'Uma das imagens não serve para este encontro. Envie-a de novo.');
    const envio = await tx.envioDeCatalogo(uploadId);
    if (envio === null || envio.kind !== 'catalog_image' || envio.purpose !== 'network_event') throw recusaDaImagem();
    if (envio.confirmedAt !== null) {
      if (envio.catalogImageId === null) throw recusaDaImagem();
      const dono = await tx.encontroDaImagem(envio.catalogImageId);
      if (dono !== null && dono !== eventoId) throw recusaDaImagem();
      return envio.catalogImageId;
    }
    if (envio.expiresAt.getTime() <= agora) throw recusaDaImagem();
    const imagemId = this.deps.ids.uuidv7();
    await tx.confirmarEnvioDeCatalogo({ imagemId, trabalhoId: this.deps.ids.uuidv7(), envioId: envio.id, agora });
    return imagemId;
  }

  /**
   * A fila (D53 a D57). A leitura grava na trilha a quantidade e os filtros, nunca
   * os nomes; se a trilha falhar, a resposta nao sai.
   */
  async listarFila(
    autor: Autor,
    recorte: { decisao?: DecisaoDoPedido | undefined; eventoSlug?: string | undefined; page: number; limit: number },
  ): Promise<PaginaProjetada<PedidoProjetado>> {
    const agora = this.agora();
    const limite = Math.min(recorte.limit, TAMANHO_MAXIMO_DA_PAGINA_DA_FILA);
    return this.deps.repositorio.emTransacao(async (tx) => {
      await tx.travarLeituraDaFila(autor.adminAccountId);
      const desde = comoDataDoRelogio((agora - JANELA_DO_TETO_DA_FILA_EM_MS) as Instant);
      const usadas = await tx.linhasDevolvidasDesde(autor.adminAccountId, desde);
      const restantes = TETO_DE_LINHAS_DA_FILA_POR_HORA - usadas.total;
      if (restantes <= 0) {
        this.deps.registrarOcorrencia(
          { evento: 'admin.network_join_request.ceiling', correlationId: autor.correlationId },
          'ALERTA: teto de linhas da fila de pedidos estourado (D56)',
        );
        const liberaEm = (usadas.maisAntiga?.getTime() ?? agora) + JANELA_DO_TETO_DA_FILA_EM_MS;
        throw problemas.limiteDeChamadas(Math.max(1, Math.ceil((liberaEm - agora) / 1000)));
      }
      const pagina = await tx.listarFila({
        decisao: recorte.decisao,
        eventoSlug: recorte.eventoSlug,
        page: recorte.page,
        limit: limite,
      });
      const devolvidos = pagina.itens.slice(0, restantes);
      await tx.registrarNaTrilha(
        this.evento(autor, 'admin.network_join_request.listed', 'network_join_request', undefined, {
          extra: {
            rows_returned: devolvidos.length,
            filters: {
              status: recorte.decisao ?? 'pending',
              event: recorte.eventoSlug ?? null,
              page: recorte.page,
              limit: limite,
            },
          },
        }),
      );
      return { items: devolvidos.map(projetarPedido), page: recorte.page, limit: limite, total: pagina.total };
    });
  }

  /** Aprovar vem de pendente ou recusado; aprovado nao volta. */
  async aprovarPedido(autor: Autor, ref: string): Promise<PedidoProjetado> {
    return this.decidir(autor, ref, 'approved');
  }

  /** So de pendente. O tutor nao e avisado: para ele, o pedido segue "aguardando". */
  async recusarPedido(autor: Autor, ref: string): Promise<PedidoProjetado> {
    return this.decidir(autor, ref, 'declined');
  }

  private async decidir(autor: Autor, ref: string, decisao: 'approved' | 'declined'): Promise<PedidoProjetado> {
    const agora = this.agora();
    return this.deps.repositorio.emTransacao(async (tx) => {
      const atual = await tx.pedidoPorRef(ref);
      if (atual === null) throw problemas.naoEncontrado();
      if (!encontroAbertoParaDecisao(atual.encontro, agora)) {
        throw new AppError('event-not-open', 'Este encontro não recebe mais decisões', {
          detail: 'O encontro foi cancelado, removido ou já terminou.',
        });
      }
      if (!podeDecidir(atual, decisao)) {
        throw recusa('status', 'request_not_pending', 'Este pedido não pode mais receber esta decisão.');
      }
      const decidido = await tx.decidirPedido(atual.id, decisao, autor.adminAccountId, agora);
      if (decisao === 'approved') {
        await tx.enfileirarAvisoDeAprovacao({ trabalhoId: this.deps.ids.uuidv7(), pedidoId: atual.id });
      }
      await tx.registrarNaTrilha(
        this.evento(
          autor,
          decisao === 'approved' ? 'admin.network_join_request.approved' : 'admin.network_join_request.declined',
          'network_join_request',
          atual.id,
          { before: { status: atual.decisao }, after: { status: decisao }, extra: { ref: atual.ref } },
        ),
      );
      return projetarPedido(decidido);
    });
  }
}
