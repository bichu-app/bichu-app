import type {
  EntregaDoAvisoDeMensagem,
  LeituraDaMensagemParaAviso,
  LeituraParaAviso,
  MotivoSemAviso,
  OrigemDaMensagemParaAviso,
  ResultadoDoAvisoDeMensagem,
} from '../ports/aviso-de-mensagem.js';
import type { ConversationRepository } from '../ports/conversation-repository.js';
import { estadoDaConversa, participantesVisiveis } from '../domain/conversa-mediada.js';
import { sinaisDe } from './conversation-service.js';

export type DesfechoDoAvisoDeMensagem =
  | { readonly tipo: MotivoSemAviso }
  | ({ readonly tipo: 'avisado' } & ResultadoDoAvisoDeMensagem);

/**
 * A REGRA de quem recebe o push de uma mensagem, lida no instante do envio.
 *
 * - **Nunca quem enviou**: o destinatário é a conta da OUTRA posição da conversa.
 *   Mensagem do Bichu (sistema) não gera push: o aviso da plaquinha tem o dele.
 * - **Só quem tem conta**: o achador sem conta lê pelo link, e não tem aparelho
 *   registrado.
 * - **Só com a conversa aberta PARA QUEM RECEBE**, lida pela MESMA consulta que a
 *   tela usa (`buscarDoChamador`, o recorte do ADR-0021 no `WHERE`) e pelo MESMO
 *   estado derivado (`estadoDaConversa`). Ali já estão o bloqueio da conversa, a
 *   conexão desfeita e o bloqueio entre as contas na conversa de conexão, a conta
 *   desabilitada e a remoção pela moderação. A conversa do ACHADO não é fechada
 *   pelo bloqueio entre pessoas (`20261018000031`: cortar o canal de um caso
 *   aberto pode custar o animal), e o push segue a mesma regra do canal.
 * - **Retida para revisão, sem push**: o contrato manda reter "SEM notificar".
 * - **Já lida, sem push**: quem estava dentro da conversa já viu.
 *
 * O título é o nome que a tela de QUEM RECEBE mostra para quem enviou
 * (`participants[].display_name`): primeiro nome, ou o rótulo neutro da conversa
 * ("Quem achou", "Tutor", "Conexão"). Nada que a conversa não revele já.
 */
export function criarLeituraDaMensagemParaAviso(deps: {
  readonly origem: OrigemDaMensagemParaAviso;
  readonly conversas: Pick<ConversationRepository, 'buscarDoChamador'>;
}): LeituraDaMensagemParaAviso {
  return {
    async mensagemParaAviso(mensagemId: string): Promise<LeituraParaAviso> {
      const gravada = await deps.origem.mensagem(mensagemId);
      if (gravada === undefined || gravada.papelDoRemetente === 'system') {
        return { tipo: 'nao_avisar', motivo: 'sem_mensagem' };
      }
      const papelDoRemetente = gravada.papelDoRemetente;
      const destinatario =
        papelDoRemetente === 'tutor' ? gravada.contaDoAchador : gravada.contaDoTutor;
      if (destinatario === null) {
        return { tipo: 'nao_avisar', motivo: 'sem_conta_do_outro_lado' };
      }
      if (gravada.retidaParaRevisao) {
        return { tipo: 'nao_avisar', motivo: 'conversa_retida' };
      }

      const conversa = await deps.conversas.buscarDoChamador(gravada.conversa, destinatario);
      if (conversa === undefined || conversa.papelDoChamador === papelDoRemetente) {
        return { tipo: 'nao_avisar', motivo: 'conversa_fechada' };
      }
      if (estadoDaConversa(sinaisDe(conversa)) !== 'open') {
        return { tipo: 'nao_avisar', motivo: 'conversa_fechada' };
      }
      if (!conversa.naoLida) return { tipo: 'nao_avisar', motivo: 'ja_lida' };

      const participantes = participantesVisiveis({
        origem: conversa.origem,
        nomeDoTutor: conversa.nomeDoTutor,
        nomeDoAchador: conversa.nomeDoAchador,
        tutorDesabilitado: conversa.tutorDesabilitado,
        achadorDesabilitado: conversa.achadorDesabilitado,
        papelDoChamador: conversa.papelDoChamador,
        apelidoDoOutro: conversa.apelidoDoOutro,
        chaveDaFotoDoOutro: conversa.chaveDaFotoDoOutro,
      });
      const remetente = participantes.find((p) => p.role === papelDoRemetente);
      if (remetente === undefined) return { tipo: 'nao_avisar', motivo: 'sem_mensagem' };

      return {
        tipo: 'avisar',
        mensagem: {
          destinatario,
          nomeDoRemetente: remetente.displayName,
          texto: gravada.texto,
          temFoto: gravada.temFoto,
          refDaConversa: conversa.ref,
        },
      };
    },
  };
}

/** O trabalho `conversation.message_notify`, do começo ao fim. */
export async function avisarMensagemNova(
  deps: {
    readonly leitura: LeituraDaMensagemParaAviso;
    readonly entrega: EntregaDoAvisoDeMensagem;
  },
  mensagemId: string,
): Promise<DesfechoDoAvisoDeMensagem> {
  const lida = await deps.leitura.mensagemParaAviso(mensagemId);
  if (lida.tipo === 'nao_avisar') return { tipo: lida.motivo };
  const resultado = await deps.entrega.avisar(lida.mensagem);
  return { tipo: 'avisado', ...resultado };
}
