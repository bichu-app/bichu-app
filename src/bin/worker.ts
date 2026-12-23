import { assertSafeBoot, optionalEnv } from '../shared/config/env.js';
import { loadAppConfig } from '../shared/config/app-config.js';
import { resolverSegredos } from '../shared/config/segredos.js';
import { criarSecretProvider } from '../shared/adapters/external/env-var-secret-provider.js';
import { createDb } from '../shared/db/pool.js';
import { manterProcessoVivo } from '../shared/process/vida-do-processo.js';
import { criarPassadaSemReentrada } from '../shared/process/passada-sem-reentrada.js';
import { comoData, systemClock } from '../shared/time/clock.js';
import {
  criarTrilhaDeAuditoria,
  expurgarEventosVencidos,
} from '../modules/audit/adapters/persistence/kysely-audit-log.js';
import { criarJobQueue } from '../shared/queue/kysely-job-queue.js';
import { drenarFila } from '../shared/queue/drenar-fila.js';
import type { JobRecord } from '../shared/ports/job-queue.js';
import { criarIdGenerator } from '../shared/id/uuidv7.js';
import { criarMediaRepository } from '../modules/media/adapters/persistence/kysely-media-repository.js';
import { criarObjectStorage } from '../modules/media/adapters/external/s3-object-storage.js';
import { criarImageProcessor } from '../modules/media/adapters/external/sharp-image-processor.js';
import { criarPushSender } from '../modules/notifications/adapters/external/log-push-sender.js';
import { processarFoto, type CargaDoTrabalho } from '../modules/media/application/processar-foto.js';
import {
  desistirDaFoto,
  type CargaDoTrabalhoDeFoto,
} from '../modules/media/application/desistir-da-foto.js';
import {
  processarImagemDeCatalogo,
  type CargaDaImagemDeCatalogo,
} from '../modules/media/application/processar-imagem-de-catalogo.js';
import { criarImagensDeCatalogoDoWorker } from '../modules/media/adapters/persistence/kysely-imagem-de-catalogo.js';
import {
  higienizarFotoDoAchado,
  type CargaDaHigiene,
} from '../modules/media/application/higienizar-foto-do-achado.js';
import {
  contarFotosDoAchadoPendentes,
  criarFotosDoAchadoDoWorker,
} from '../modules/media/adapters/persistence/kysely-fotos-do-achado.js';
import { TRABALHO_DE_HIGIENE_DA_FOTO_DO_ACHADO } from '../modules/media/ports/fotos-do-achado.js';
import { TRABALHO_DE_IMAGEM_DE_CATALOGO } from '../modules/media/ports/imagem-de-catalogo.js';
import { varrerEnviosVencidos } from '../modules/media/application/varrer-envios-vencidos.js';
import {
  expurgarContasExcluidas,
  type ModoDoExpurgo,
} from '../modules/identity/application/expurgar-contas-excluidas.js';
import { criarExpurgoDeConta } from '../modules/identity/adapters/persistence/kysely-expurgo-de-conta.js';
import { criarRegistroDeExecucoesDoExpurgo } from '../modules/identity/adapters/persistence/kysely-execucoes-do-expurgo.js';
import { comoObjectKey } from '../modules/media/domain/chave-de-objeto.js';
import { criarLocalizacaoDeReferenciaRepository } from '../modules/identity/adapters/persistence/kysely-localizacao-de-referencia.js';
import {
  expurgarContatosDoSiteVencidos,
  expurgarInteressesDoSiteVencidos,
} from '../modules/public-forms/adapters/persistence/kysely-recados-do-site.js';
import { criarRegistroDeAparelhos } from '../modules/notifications/adapters/persistence/kysely-registro-de-aparelhos.js';
import { RegistroDeAparelhosService } from '../modules/notifications/application/registro-de-aparelhos-service.js';
import { criarEntregaDoAlertaPorPush } from '../modules/notifications/adapters/external/entrega-do-alerta-por-push.js';
import { criarAlcancePorPostGIS } from '../modules/lostfound/adapters/persistence/kysely-alcance-por-postgis.js';
import { criarRegistroDeDisparos } from '../modules/lostfound/adapters/persistence/kysely-registro-de-disparos.js';
import { DisparoDoAlertaService } from '../modules/lostfound/application/disparo-do-alerta-service.js';
import { criarMailer } from '../modules/identity/adapters/external/smtp-mailer.js';
import {
  criarTransferRepository,
  transferenciasVencidas,
} from '../modules/transfers/adapters/persistence/kysely-transfer-repository.js';
import {
  criarEmailVerificadoDoChamador,
  criarNomeDoPet,
} from '../modules/transfers/adapters/persistence/kysely-consultas-de-apoio.js';
import { PetTransferService } from '../modules/transfers/application/pet-transfer-service.js';
import type { TransferId } from '../modules/transfers/ports/transfer-repository.js';

import {
  criarLeituraDoPedidoAprovado,
  expurgarPedidosVencidos,
} from '../modules/network/adapters/persistence/kysely-rede-administrativa.js';
import { TRABALHO_DE_AVISO_DE_APROVACAO } from '../modules/network/ports/aviso-de-aprovacao.js';
import { DIAS_DE_RETENCAO_DO_PEDIDO } from '../modules/network/domain/escrita-do-encontro.js';
import { avisarPedidoAprovado } from '../modules/network/application/avisar-pedido-aprovado.js';
import { criarAvisoDeAprovacaoPorPush } from '../modules/notifications/adapters/external/aviso-de-aprovacao-por-push.js';

import { TRABALHO_DE_AVISO_AO_TUTOR } from '../modules/tags/ports/aviso-ao-tutor.js';
import { criarLeituraDoAvisoAoTutor } from '../modules/tags/adapters/persistence/kysely-leitura-do-aviso-ao-tutor.js';
import { avisarTutorDoAchado } from '../modules/tags/application/avisar-tutor-do-achado.js';
import { criarAvisoAoTutorPorPush } from '../modules/notifications/adapters/external/aviso-ao-tutor-por-push.js';

import { TRABALHO_DO_AVISO_DE_MENSAGEM } from '../modules/messaging/ports/aviso-de-mensagem.js';
import {
  avisarMensagemNova,
  criarLeituraDaMensagemParaAviso,
} from '../modules/messaging/application/avisar-mensagem-nova.js';
import { criarOrigemDaMensagemParaAviso } from '../modules/messaging/adapters/persistence/kysely-origem-da-mensagem-para-aviso.js';
import { criarConversationRepository } from '../modules/messaging/adapters/persistence/kysely-conversation-repository.js';
import { criarAvisoDeMensagemPorPush } from '../modules/notifications/adapters/external/aviso-de-mensagem-por-push.js';

import type { CaseId } from '../shared/types/brands.js';

const INTERVALO_DO_EXPURGO_EM_MILISSEGUNDOS = 6 * 60 * 60 * 1000;

const INTERVALO_DA_VARREDURA_EM_MILISSEGUNDOS = 15 * 60 * 1000;

const INTERVALO_DA_FILA_EM_MILISSEGUNDOS = 2000;

const INTERVALO_DO_EXPURGO_DE_LOCALIZACAO_EM_MILISSEGUNDOS = 6 * 60 * 60 * 1000;

/**
 * A JANELA DE RETENCAO dos recados publicos do site (ADR-0034): 180 dias, e
 * depois o worker apaga. E a unica retencao por prazo de dado pessoal de quem
 * NAO tem conta, e existe porque o canal de volta (o e-mail) e dado pessoal que
 * nao pode viver para sempre. O corte e sobre `created_at`.
 */
const DIAS_DE_RETENCAO_DO_RECADO_DO_SITE = 180;
const INTERVALO_DO_EXPURGO_DOS_RECADOS_EM_MILISSEGUNDOS = 6 * 60 * 60 * 1000;

/**
 * UM trabalho por TOMADA, e a passada repete a tomada até a fila esvaziar
 * (`drenarFila`). O `1` é a guarda de memória e não um ajuste de vazão: uma
 * decodificação de imagem por vez (`compose.yaml`, serviço `worker`). Subir
 * este número põe duas reservas na mão do mesmo processo, e a segunda fica
 * `running` esperando a primeira, envelhecendo para a varredura de órfãos.
 */
const TRABALHOS_POR_TOMADA = 1;

/**
 * O TETO DE TEMPO DE UMA DRENAGEM: 30 s tomando trabalho novo, e a passada
 * termina mesmo com a fila cheia. A seguinte começa no próximo tique
 * (`INTERVALO_DA_FILA_EM_MILISSEGUNDOS`), então o custo do teto é no máximo 2 s
 * de pausa a cada 30 s.
 *
 * Por que existe teto: sem ele, uma fila alimentada mais depressa do que é
 * drenada seguraria UMA passada para sempre, e passada que não termina não
 * registra nada. Com ele a passada tem fim, e o atraso aparece no registro
 * (`fila.drenagem_no_teto`).
 *
 * Por que 30 s, e não outro número:
 *
 *  - é METADE da menor espera de retentativa da fila (60 s, em
 *    `proximaTentativaEmMs`): um trabalho que falhou nesta passada não tem como
 *    ficar pronto de novo dentro dela, e a drenagem não vira laço sobre o
 *    mesmo trabalho;
 *  - o pior trabalho medido é a foto de 50 megapixels, 4,2 s
 *    (`worker-sobrevive-a-serie-e-nao-deixa-foto-presa.test.ts`): cabem sete
 *    por passada, então uma série de dez fotos sai em duas passadas em vez de
 *    dez.
 *
 * O teto é lido ENTRE trabalhos. Ele limita quando a drenagem para de tomar, e
 * não interrompe o que está em curso: a passada pode passar dele pela duração
 * de UM trabalho.
 */
const TETO_DE_TEMPO_DA_DRENAGEM_EM_MILISSEGUNDOS = 30_000;

const FOTOS_DE_ACHADO_POR_VARREDURA = 20;

const PRAZO_DE_ORFANDADE_EM_MILISSEGUNDOS = 5 * 60 * 1000;

const TETO_DE_ORFANDADE = 2;

const INTERVALO_DA_VARREDURA_DE_ORFAOS_EM_MILISSEGUNDOS = 60 * 1000;

const ORFAOS_POR_VARREDURA = 20;

export async function main(): Promise<void> {
  assertSafeBoot();
  await resolverSegredos(criarSecretProvider(optionalEnv('ENVIRONMENT') ?? 'dev'));

  const config = loadAppConfig();
  const banco = createDb(config.databaseUrl);

  const vida = manterProcessoVivo();

  const ids = criarIdGenerator(() => systemClock.now());
  const fila = criarJobQueue(banco.db, ids);

  const push = criarPushSender(config.push);
  console.info(JSON.stringify({ evento: 'push.transporte', transporte: push.transporte }));

  const dependenciasDaFoto = {
    repositorio: criarMediaRepository(banco.db),
    armazenamento: criarObjectStorage(config.objectStorage),
    imagens: criarImageProcessor(),
    ids,
    clock: systemClock,
  };

  const dependenciasDaImagemDeCatalogo = {
    imagens: criarImagensDeCatalogoDoWorker(banco.db),
    armazenamento: dependenciasDaFoto.armazenamento,
    processador: dependenciasDaFoto.imagens,
    ids,
  };

  const dependenciasDaHigieneDoAchado = {
    fotos: criarFotosDoAchadoDoWorker(banco.db),
    armazenamento: dependenciasDaFoto.armazenamento,
    imagens: dependenciasDaFoto.imagens,
    ids,
    clock: systemClock,
  };

  const aparelhos = new RegistroDeAparelhosService({
    repositorio: criarRegistroDeAparelhos(banco.db, ids),
    clock: systemClock,
    trilha: criarTrilhaDeAuditoria({
      db: banco.db,
      ids,
      clock: systemClock,
      ipHmacKey: config.ipHmacKey,
      onFailure: (erro, evento) => {
        console.error(
          JSON.stringify({
            evento: 'audit.write_failed',
            acao: evento.action,
            erro: String(erro),
          }),
        );
      },
    }),
  });

  const disparoDoAlerta = new DisparoDoAlertaService({
    disparos: criarRegistroDeDisparos(banco.db),
    alcance: criarAlcancePorPostGIS(banco.db),
    entrega: criarEntregaDoAlertaPorPush({
      aparelhos,
      push,
      revogarPorTokenRecusado: (token) => aparelhos.revogarPorTokenRecusado(token),
    }),
    clock: systemClock,
    urlDeMidia: (chave) => `${config.mediaPublicBaseUrl.replace(/\/$/, '')}/${chave}`,
  });

  const transferencias = new PetTransferService({
    repositorio: criarTransferRepository(banco.db),
    ids,
    clock: systemClock,
    trilha: criarTrilhaDeAuditoria({
      db: banco.db,
      ids,
      clock: systemClock,
      ipHmacKey: config.ipHmacKey,
      onFailure: (erro, evento) => {
        console.error(
          JSON.stringify({ evento: 'audit.failure', acao: evento.action, erro: String(erro) }),
        );
      },
    }),
    mailer: criarMailer(config.mail),
    contas: criarEmailVerificadoDoChamador(banco.db),
    pets: criarNomeDoPet(banco.db),
    fila,
    baseDaWeb: config.webBaseUrl,
  });

  const rodarVarreduraDeOrfaos = async (): Promise<void> => {
    const recuperados = await fila.recuperarOrfaos({
      prazoEmMs: PRAZO_DE_ORFANDADE_EM_MILISSEGUNDOS,
      tetoDeOrfandade: TETO_DE_ORFANDADE,
      limite: ORFAOS_POR_VARREDURA,
    });

    for (const trabalho of recuperados) {
      if (!trabalho.desistiu) {
        console.warn(
          JSON.stringify({
            evento: 'fila.orfao_devolvido',
            trabalho: trabalho.id,
            tipo: trabalho.kind,
            orfandades: trabalho.orfandades,
          }),
        );
        continue;
      }

      console.error(
        JSON.stringify({
          evento: 'fila.orfao_final',
          trabalho: trabalho.id,
          tipo: trabalho.kind,
          orfandades: trabalho.orfandades,
        }),
      );

      if (trabalho.kind !== 'media.process_upload') continue;

      const recusada = await desistirDaFoto(
        { repositorio: dependenciasDaFoto.repositorio, clock: systemClock },
        trabalho.payload as CargaDoTrabalhoDeFoto,
      );
      console.error(
        JSON.stringify({
          evento: recusada ? 'media.desistencia' : 'media.desistencia_sem_efeito',
          trabalho: trabalho.id,
        }),
      );
    }
  };

  const avisoDeAprovacao = {
    pedidos: criarLeituraDoPedidoAprovado(banco.db),
    entrega: criarAvisoDeAprovacaoPorPush({
      aparelhos: criarRegistroDeAparelhos(banco.db, ids),
      push,
      revogarPorTokenRecusado: (token) => aparelhos.revogarPorTokenRecusado(token),
    }),
  };

  const avisoAoTutor = {
    avisos: criarLeituraDoAvisoAoTutor(banco.db),
    entrega: criarAvisoAoTutorPorPush({
      aparelhos: criarRegistroDeAparelhos(banco.db, ids),
      push,
      revogarPorTokenRecusado: (token) => aparelhos.revogarPorTokenRecusado(token),
    }),
    mailer: criarMailer(config.mail),
    contas: criarEmailVerificadoDoChamador(banco.db),
  };

  const avisoDeMensagem = {
    leitura: criarLeituraDaMensagemParaAviso({
      origem: criarOrigemDaMensagemParaAviso(banco.db),
      conversas: criarConversationRepository(banco.db),
    }),
    entrega: criarAvisoDeMensagemPorPush({
      aparelhos: criarRegistroDeAparelhos(banco.db, ids),
      push,
      revogarPorTokenRecusado: (token) => aparelhos.revogarPorTokenRecusado(token),
    }),
  };

  /**
   * Trata UM trabalho do começo ao fim. Todo ramo termina em `fila.complete` ou
   * `fila.fail`, e o `catch` devolve o que estourou à fila com espera: é isso
   * que impede um trabalho ruim de voltar para a mesma drenagem.
   */
  const tratarTrabalho = async (trabalho: JobRecord): Promise<void> => {
    try {
      if (trabalho.kind === 'alert.dispatch') {
        const { caseId } = trabalho.payload as { caseId: string };
        const desfecho = await disparoDoAlerta.disparar(caseId as CaseId);
        await fila.complete(trabalho.id);
        console.info(JSON.stringify({ evento: 'alert.dispatch', caso: caseId, ...desfecho }));
        return;
      }

      if (trabalho.kind === 'case.transfer_consummate') {
        const { transferId } = trabalho.payload as { transferId: string };
        const desfecho = await transferencias.consumar(transferId as TransferId);
        await fila.complete(trabalho.id);
        console.info(
          JSON.stringify({
            evento: 'transfer.consummate',
            transferencia: transferId,
            ...desfecho,
          }),
        );
        return;
      }

      if (trabalho.kind === TRABALHO_DE_AVISO_DE_APROVACAO) {
        const { join_request_id: pedidoId } = trabalho.payload as { join_request_id: string };
        const desfecho = await avisarPedidoAprovado(avisoDeAprovacao, pedidoId);
        await fila.complete(trabalho.id);
        console.info(JSON.stringify({ evento: 'network.approval_push', ...desfecho }));
        return;
      }

      if (trabalho.kind === TRABALHO_DE_AVISO_AO_TUTOR) {
        const { found_report_id: avisoId } = trabalho.payload as { found_report_id: string };
        const desfecho = await avisarTutorDoAchado(avisoAoTutor, avisoId, config.webBaseUrl);
        await fila.complete(trabalho.id);
        console.info(JSON.stringify({ evento: 'tag.scan_notify', ...desfecho }));
        return;
      }

      if (trabalho.kind === TRABALHO_DO_AVISO_DE_MENSAGEM) {
        const { message_id: mensagemId } = trabalho.payload as { message_id: string };
        const desfecho = await avisarMensagemNova(avisoDeMensagem, mensagemId);
        await fila.complete(trabalho.id);
        console.info(JSON.stringify({ evento: 'conversation.message_notify', ...desfecho }));
        return;
      }

      if (trabalho.kind === TRABALHO_DE_IMAGEM_DE_CATALOGO) {
        const imagem = await processarImagemDeCatalogo(
          dependenciasDaImagemDeCatalogo,
          trabalho.payload as CargaDaImagemDeCatalogo,
        );
        await fila.complete(trabalho.id);
        console.info(JSON.stringify({ evento: `catalogo.${imagem.tipo}`, imagem: imagem.imagemId }));
        return;
      }

      if (trabalho.kind === TRABALHO_DE_HIGIENE_DA_FOTO_DO_ACHADO) {
        const higiene = await higienizarFotoDoAchado(
          dependenciasDaHigieneDoAchado,
          trabalho.payload as CargaDaHigiene,
        );
        await fila.complete(trabalho.id);
        console.info(
          JSON.stringify({ evento: `achado.foto_${higiene.tipo}`, envio: higiene.envioId }),
        );
        return;
      }

      if (trabalho.kind === 'match.recompute') {
        const { foundReportId: achado } = trabalho.payload as { foundReportId: string };
        await fila.complete(trabalho.id);
        console.warn(
          JSON.stringify({
            evento: 'match.recompute_sem_motor',
            achado,
            detalhe:
              'achado concluido SEM cruzamento: o consumidor de match.recompute ' +
              'ainda nao foi ligado (FoundReportService.cruzarAchado existe e ' +
              'nao tem chamador). Conte este evento para dimensionar o pedido.',
          }),
        );
        return;
      }

      if (trabalho.kind !== 'media.process_upload') {
        await fila.fail(trabalho.id, `tipo sem tratador neste worker: ${trabalho.kind}`);
        return;
      }

      const resultado = await processarFoto(dependenciasDaFoto, trabalho.payload as CargaDoTrabalho);
      await fila.complete(trabalho.id);
      console.info(
        JSON.stringify({
          evento: `media.${resultado.tipo}`,
          foto: resultado.fotoId,
          ...(resultado.tipo === 'pronta' ? { derivadas: resultado.derivadas } : {}),
        }),
      );
    } catch (erro: unknown) {
      await fila.fail(trabalho.id, String(erro));
      console.error(JSON.stringify({ evento: 'media.process_failed', trabalho: trabalho.id, erro: String(erro) }));
    }
  };

  /**
   * A PASSADA DA FILA DRENA: toma um, trata, toma o seguinte, até a fila voltar
   * vazia, o processo receber o sinal de parada ou o teto de tempo vencer. Um
   * trabalho por vez, sempre (`drenar-fila.ts` diz por quê).
   */
  const rodarFila = async (): Promise<void> => {
    const desfecho = await drenarFila({
      tomar: () => fila.claim(TRABALHOS_POR_TOMADA),
      tratar: tratarTrabalho,
      deveParar: () => vida.estaEncerrando,
      agora: () => systemClock.now(),
      limites: { tetoDeTempoEmMs: TETO_DE_TEMPO_DA_DRENAGEM_EM_MILISSEGUNDOS },
    });
    if (desfecho.motivo === 'teto_de_tempo') {
      console.warn(
        JSON.stringify({
          evento: 'fila.drenagem_no_teto',
          tratados: desfecho.tratados,
          teto_em_ms: TETO_DE_TEMPO_DA_DRENAGEM_EM_MILISSEGUNDOS,
        }),
      );
    }
  };

  const rodarVarreduraDeTransferencias = async (): Promise<void> => {
    const agora = systemClock.now();
    const { aExpirar, aConsumar } = await transferenciasVencidas(banco.db, agora, 50);
    const repositorio = criarTransferRepository(banco.db);
    for (const id of aExpirar) {
      if (await repositorio.expirar(id, agora)) {
        console.info(JSON.stringify({ evento: 'transfer.expired', transferencia: id }));
      }
    }
    for (const id of aConsumar) {
      await fila.enqueue('case.transfer_consummate', { transferId: id });
      console.info(JSON.stringify({ evento: 'transfer.reenqueued', transferencia: id }));
    }
  };

  const rodarVarreduraDeHigiene = async (): Promise<void> => {
    const pendentes = await dependenciasDaHigieneDoAchado.fotos.pendentes(
      FOTOS_DE_ACHADO_POR_VARREDURA,
    );
    for (const foto of pendentes) {
      await fila.enqueue(TRABALHO_DE_HIGIENE_DA_FOTO_DO_ACHADO, {
        upload_intent_id: foto.uploadIntentId,
      });
    }
    if (pendentes.length === 0) return;
    console.info(
      JSON.stringify({
        evento: 'achado.higiene_enfileirada',
        enfileiradas: pendentes.length,
        pendentes_na_fila: await contarFotosDoAchadoPendentes(banco.db),
      }),
    );
  };

  const rodarVarredura = async (): Promise<void> => {
    const r = await varrerEnviosVencidos({
      repositorio: dependenciasDaFoto.repositorio,
      armazenamento: dependenciasDaFoto.armazenamento,
      clock: systemClock,
    });
    if (r.examinadas > 0) {
      console.info(JSON.stringify({ evento: 'media.purge_expired', ...r }));
    }
  };

  const localizacoes = criarLocalizacaoDeReferenciaRepository(banco.db);

  const rodarExpurgoDeLocalizacao = async (): Promise<void> => {
    const apagadas = await localizacoes.expurgarVencidas(systemClock.now());
    if (apagadas > 0) {
      console.info(JSON.stringify({ evento: 'privacy.reference_location_purged', apagadas }));
    }
  };

  const trilhaDoExpurgo = criarTrilhaDeAuditoria({
    db: banco.db,
    ids,
    clock: systemClock,
    ipHmacKey: config.ipHmacKey,
    onFailure: (erro, evento) => {
      console.error(
        JSON.stringify({ evento: 'audit.write_failed', acao: evento.action, erro: String(erro) }),
      );
    },
  });

  // O expurgo de conta em 30 dias (decisao do cliente de 28/11/2026) apaga dado
  // de verdade. Ele nasce em SIMULACAO: so conta e registra o que faria. Apaga
  // so com `ACCOUNT_PURGE_ENABLED=true`, e ligar e decisao do cliente depois de
  // ler a simulacao em producao. Qualquer outro valor fica em simulacao.
  const modoDoExpurgo: ModoDoExpurgo =
    optionalEnv('ACCOUNT_PURGE_ENABLED') === 'true' ? 'ligado' : 'simulacao';
  console.info(JSON.stringify({ evento: 'privacy.account_purge_mode', modo: modoDoExpurgo }));

  const expurgoDeConta = criarExpurgoDeConta(banco.db);
  // Cada rodada fica registrada para o painel (decisao do cliente de 19/12/2026).
  const execucoesDoExpurgo = criarRegistroDeExecucoesDoExpurgo(banco.db, ids);

  const rodarExpurgoDeContas = async (): Promise<void> => {
    const r = await expurgarContasExcluidas({
      modo: modoDoExpurgo,
      expurgo: expurgoDeConta,
      apagarObjeto: (objeto) =>
        dependenciasDaFoto.armazenamento.delete(objeto.classe, comoObjectKey(objeto.chave)),
      trilha: trilhaDoExpurgo,
      clock: systemClock,
      registrarFalha: (conta, erro) => {
        console.error(
          JSON.stringify({ evento: 'privacy.account_purge_failed', conta, erro: String(erro) }),
        );
      },
      execucoes: execucoesDoExpurgo,
      registrarFalhaDoRegistro: (erro) => {
        console.error(JSON.stringify({ evento: 'privacy.account_purge_run_not_recorded', erro: String(erro) }));
      },
    });
    if (r.examinadas > 0 || r.falhas > 0) {
      console.info(JSON.stringify({ evento: 'privacy.account_purge', ...r }));
    }
  };

  const rodarExpurgo = async (): Promise<void> => {
    const resultado = await expurgarEventosVencidos(banco.db, systemClock.now());
    console.info(
      JSON.stringify({
        evento: 'audit.purge_expired',
        removidos: resultado.removidos,
        anteriores_a: resultado.limite.toISOString(),
      }),
    );
  };

  const rodarExpurgoDePedidos = async (): Promise<void> => {
    const removidos = await expurgarPedidosVencidos(banco.db, comoData(systemClock.now()), DIAS_DE_RETENCAO_DO_PEDIDO);
    if (removidos > 0) console.info(JSON.stringify({ evento: 'network.join_request_purge', removidos }));
  };

  const rodarExpurgoDosRecadosDoSite = async (): Promise<void> => {
    const corte = new Date(systemClock.now() - DIAS_DE_RETENCAO_DO_RECADO_DO_SITE * 24 * 60 * 60 * 1000);
    const [contatos, interesses] = await Promise.all([
      expurgarContatosDoSiteVencidos(banco.db, corte),
      expurgarInteressesDoSiteVencidos(banco.db, corte),
    ]);
    if (contatos > 0 || interesses > 0) {
      console.info(
        JSON.stringify({ evento: 'privacy.site_messages_purge', contatos, interesses, anteriores_a: corte.toISOString() }),
      );
    }
  };

  const encerrar = (sinal: string): void => {
    if (vida.estaEncerrando) return;
    console.info(JSON.stringify({ evento: 'worker.shutdown', sinal }));
    vida.encerrar();
  };
  process.once('SIGTERM', () => { encerrar('SIGTERM'); });
  process.once('SIGINT', () => { encerrar('SIGINT'); });

  await rodarExpurgo();
  await rodarExpurgoDeLocalizacao();
  await rodarExpurgoDeContas();
  await rodarExpurgoDePedidos();
  await rodarExpurgoDosRecadosDoSite();

  const temporizadorDosPedidos = setInterval(() => {
    if (vida.estaEncerrando) return;
    rodarExpurgoDePedidos().catch((erro: unknown) => {
      console.error(JSON.stringify({ evento: 'network.join_request_purge_failed', erro: String(erro) }));
    });
  }, INTERVALO_DO_EXPURGO_EM_MILISSEGUNDOS);
  temporizadorDosPedidos.unref();

  const temporizadorDaVarredura = setInterval(() => {
    if (vida.estaEncerrando) return;
    rodarVarredura().catch((erro: unknown) => {
      console.error(JSON.stringify({ evento: 'media.purge_failed', erro: String(erro) }));
    });
  }, INTERVALO_DA_VARREDURA_EM_MILISSEGUNDOS);
  temporizadorDaVarredura.unref();

  const temporizadorDosRecadosDoSite = setInterval(() => {
    if (vida.estaEncerrando) return;
    rodarExpurgoDosRecadosDoSite().catch((erro: unknown) => {
      console.error(JSON.stringify({ evento: 'privacy.site_messages_purge_failed', erro: String(erro) }));
    });
  }, INTERVALO_DO_EXPURGO_DOS_RECADOS_EM_MILISSEGUNDOS);
  temporizadorDosRecadosDoSite.unref();

  const temporizadorDasContas = setInterval(() => {
    if (vida.estaEncerrando) return;
    rodarExpurgoDeContas().catch((erro: unknown) => {
      console.error(JSON.stringify({ evento: 'privacy.account_purge_failed', erro: String(erro) }));
    });
  }, INTERVALO_DA_VARREDURA_EM_MILISSEGUNDOS);
  temporizadorDasContas.unref();

  const temporizadorDaLocalizacao = setInterval(() => {
    if (vida.estaEncerrando) return;
    rodarExpurgoDeLocalizacao().catch((erro: unknown) => {
      console.error(
        JSON.stringify({ evento: 'privacy.reference_location_purge_failed', erro: String(erro) }),
      );
    });
  }, INTERVALO_DO_EXPURGO_DE_LOCALIZACAO_EM_MILISSEGUNDOS);
  temporizadorDaLocalizacao.unref();

  const temporizadorDaHigiene = setInterval(() => {
    if (vida.estaEncerrando) return;
    rodarVarreduraDeHigiene().catch((erro: unknown) => {
      console.error(JSON.stringify({ evento: 'achado.higiene_sweep_failed', erro: String(erro) }));
    });
  }, INTERVALO_DA_VARREDURA_EM_MILISSEGUNDOS);
  temporizadorDaHigiene.unref();

  const temporizadorDeTransferencias = setInterval(() => {
    if (vida.estaEncerrando) return;
    rodarVarreduraDeTransferencias().catch((erro: unknown) => {
      console.error(
        JSON.stringify({ evento: 'transfer.sweep_failed', erro: String(erro) }),
      );
    });
  }, INTERVALO_DA_VARREDURA_EM_MILISSEGUNDOS);
  temporizadorDeTransferencias.unref();

  const passadaDaFila = criarPassadaSemReentrada(rodarFila);

  const temporizadorDaFila = setInterval(() => {
    if (vida.estaEncerrando) return;
    passadaDaFila().catch((erro: unknown) => {
      console.error(JSON.stringify({ evento: 'fila.passada_falhou', erro: String(erro) }));
    });
  }, INTERVALO_DA_FILA_EM_MILISSEGUNDOS);
  temporizadorDaFila.unref();

  const passadaDeOrfaos = criarPassadaSemReentrada(rodarVarreduraDeOrfaos);

  const temporizadorDeOrfaos = setInterval(() => {
    if (vida.estaEncerrando) return;
    passadaDeOrfaos().catch((erro: unknown) => {
      console.error(JSON.stringify({ evento: 'fila.varredura_de_orfaos_falhou', erro: String(erro) }));
    });
  }, INTERVALO_DA_VARREDURA_DE_ORFAOS_EM_MILISSEGUNDOS);
  temporizadorDeOrfaos.unref();

  const temporizador = setInterval(() => {
    if (vida.estaEncerrando) return;
    rodarExpurgo().catch((erro: unknown) => {
      console.error(JSON.stringify({ evento: 'audit.purge_failed', erro: String(erro) }));
    });
  }, INTERVALO_DO_EXPURGO_EM_MILISSEGUNDOS);
  temporizador.unref();

  await vida.encerrado;

  clearInterval(temporizador);
  clearInterval(temporizadorDaFila);
  clearInterval(temporizadorDeOrfaos);
  clearInterval(temporizadorDaVarredura);
  clearInterval(temporizadorDaHigiene);
  clearInterval(temporizadorDaLocalizacao);
  clearInterval(temporizadorDosPedidos);
  await banco.close();
}

if (optionalEnv('BICHU_SUPRESS_AUTOSTART') === undefined) {
  const invocadoDiretamente = process.argv[1] !== undefined &&
    import.meta.url === new URL(`file://${process.argv[1]}`).href;
  if (invocadoDiretamente) {
    main().catch((erro: unknown) => {
      console.error(erro);
      process.exit(1);
    });
  }
}
