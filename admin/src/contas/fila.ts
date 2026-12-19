import type { Esquemas } from '../api/cliente.ts';

export type ContaEmExclusao = Esquemas['AdminAccountDeletion'];
export type EstadoDaExclusao = Esquemas['AdminAccountDeletionState'];
export type EstadoDoExpurgo = Esquemas['AdminAccountPurgeStatus'];
export type RodadaDoExpurgo = Esquemas['AdminAccountPurgeRun'];

/** O filtro da lista: `todas` e o padrao, e nao vai para a consulta. */
export type Filtro = 'todas' | EstadoDaExclusao;

export const FILTROS: readonly Filtro[] = ['todas', 'pending', 'purged'];

export const ROTULO_DO_FILTRO = {
  todas: 'Todas',
  pending: 'Aguardando o expurgo',
  purged: 'Expurgadas',
} as const satisfies Record<Filtro, string>;

export const VAZIO_DO_FILTRO = {
  todas: 'Nenhuma conta pediu para sair do Bichu.',
  pending: 'Nenhuma conta está esperando o expurgo.',
  purged: 'Nenhuma conta foi expurgada ainda.',
} as const satisfies Record<Filtro, string>;

export const PADROES = { situacao: 'todas' };

export function ehFiltro(v: string): v is Filtro {
  return (FILTROS as readonly string[]).includes(v);
}

/** As colunas da tabela, na ordem do cabecalho (a lista INTEIRA, como `TabelaDaFila` quer). */
export const COLUNAS = ['Conta', 'Pedido em', 'Expurgo previsto', 'Situação'];

/**
 * O apelido, ou o rotulo do nulo. O nulo e a conta que nunca escolheu apelido
 * OU a lapide, que soltou o apelido; o rotulo segue a mesma regra da fila de
 * moderacao, "Conta excluída" para a expurgada.
 */
export function nomeDaConta(c: Pick<ContaEmExclusao, 'handle' | 'purged_at'>): string {
  if (c.handle !== null) return `@${c.handle}`;
  return c.purged_at !== null ? 'Conta excluída' : 'Conta sem apelido';
}

/** A data com a hora, como o painel escreve instante (fuso de Brasilia). */
export function dataEHora(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * A situacao da linha, numa frase. `agora` entra de fora para a tela e o teste
 * concordarem sobre o que "venceu".
 */
export function situacaoDaConta(c: ContaEmExclusao, agora: number, ligado: boolean): string {
  if (c.purged_at !== null) return 'Expurgada';
  if (Date.parse(c.purge_due_at) > agora) return 'Dentro do prazo';
  return ligado ? 'Prazo vencido: sai na próxima rodada' : 'Prazo vencido: o expurgo está em simulação';
}

/**
 * O NOME de cada tabela do plano, para quem le o resultado. O rotulo do passo
 * e `tabela.coluna:acao` (ou `tabela:acao`); passo novo no plano que nao
 * estiver aqui aparece com o codigo cru, e nao some.
 */
const NOME_DA_TABELA: Record<string, string> = {
  handles: 'Apelidos',
  match_candidates: 'Sugestões de correspondência',
  tag_scans: 'Leituras de plaquinha',
  pet_photos: 'Fotos de pet',
  pet_delivery_addresses: 'Endereços de entrega do pet',
  upload_intents: 'Envios de arquivo',
  found_reports: 'Avisos de achado',
  lost_cases: 'Casos de pet perdido',
  collar_tag_requests: 'Pedidos de plaquinha',
  pet_transfers: 'Transferências de pet',
  pets: 'Pets',
  catalog_upload_intents: 'Envios de imagem',
  catalog_images: 'Imagens',
  entity_verifications: 'Verificações de estabelecimento',
  network_event_join_requests: 'Pedidos para participar de evento',
  network_events: 'Eventos da Rede',
  directory_suggestions: 'Indicações de estabelecimento',
  professional_review_reports: 'Denúncias de avaliação',
  professional_reviews: 'Avaliações de estabelecimento',
  professionals: 'Estabelecimentos',
  user_connections: 'Conexões',
  user_blocks: 'Bloqueios',
  profile_reports: 'Denúncias de perfil',
  photo_reports: 'Denúncias de foto',
  publication_reports: 'Denúncias de publicação',
  user_showcase_images: 'Fotos da vitrine',
  publication_likes: 'Curtidas',
  publication_comments: 'Comentários',
  user_publications: 'Publicações do Mural',
  connection_invites: 'Convites de conexão',
  help_requests: 'Dúvidas de ajuda',
  notification_items: 'Notificações',
  notification_counter_state: 'Contadores de notificação',
  conversation_list_views: 'Leituras da lista de conversas',
  section_list_views: 'Leituras de seção',
  alert_recipients: 'Destinatários de alerta',
  user_devices: 'Aparelhos',
  user_reference_locations: 'Localização de referência',
  user_delivery_addresses: 'Endereços de entrega',
  passkey_credentials: 'Chaves de acesso',
  passkey_challenges: 'Desafios de chave de acesso',
  refresh_tokens: 'Sessões',
  reauth_tokens: 'Confirmações de senha',
  verification_tokens: 'Códigos de verificação',
  user_identities: 'Identidades de login',
  user_roles: 'Papéis da conta',
  idempotency_keys: 'Chaves de repetição',
  users: 'Dados da conta',
};

/** O que cada acao faz, no passado (a rodada real) e no condicional (a simulacao). */
const ACAO: Record<string, [string, string]> = {
  apagar: ['apagadas', 'seriam apagadas'],
  anular: ['desvinculadas da conta', 'seriam desvinculadas da conta'],
  anonimizar: ['anonimizadas', 'seriam anonimizadas'],
  lapide: ['esvaziadas (lápide)', 'seriam esvaziadas (lápide)'],
};

export interface LinhaDoPasso {
  readonly codigo: string;
  readonly tipo: string;
  readonly acao: string;
  readonly linhas: number;
}

/** Os passos com linha, na ordem do plano, com nome e acao legiveis. */
export function passosLegiveis(rodada: RodadaDoExpurgo): LinhaDoPasso[] {
  const simulacao = rodada.mode === 'dry_run';
  return rodada.steps
    .filter((p) => p.rows > 0)
    .map((p) => {
      const [alvo = '', acao = ''] = p.step.split(':');
      const tabela = alvo.split('.')[0] ?? alvo;
      const verbos = ACAO[acao];
      return {
        codigo: p.step,
        tipo: NOME_DA_TABELA[tabela] ?? p.step,
        acao: verbos === undefined ? acao : verbos[simulacao ? 1 : 0],
        linhas: p.rows,
      };
    });
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O resumo da rodada numa frase, no tempo verbal do modo. */
export function resumoDaRodada(r: RodadaDoExpurgo): string {
  const contas = plural(r.examined, 'conta examinada', 'contas examinadas');
  if (r.mode === 'dry_run') {
    return `${contas}; ${plural(r.purged, 'seria expurgada', 'seriam expurgadas')}, ${plural(r.objects, 'arquivo seria apagado', 'arquivos seriam apagados')}, ${plural(r.failed, 'falha', 'falhas')}.`;
  }
  return `${contas}; ${plural(r.purged, 'expurgada', 'expurgadas')}, ${plural(r.objects, 'arquivo apagado', 'arquivos apagados')}, ${plural(r.failed, 'falha', 'falhas')}.`;
}
