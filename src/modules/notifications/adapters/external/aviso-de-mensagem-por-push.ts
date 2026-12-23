import {
  montarAvisoDeMensagemNova,
  VazamentoNoPushError,
  type ConteudoDaMensagemNova,
} from '../../domain/conteudo-do-push.js';
import { PushNaoEnviadoError, type PushSender, type TokenDeAparelho } from '../../ports/push-sender.js';
import type { RegistroDeAparelhos } from '../../ports/registro-de-aparelhos.js';
import type {
  EntregaDoAvisoDeMensagem,
  MensagemParaAviso,
  ResultadoDoAvisoDeMensagem,
} from '../../../messaging/ports/aviso-de-mensagem.js';

export interface DependenciasDoAvisoDeMensagem {
  readonly aparelhos: Pick<RegistroDeAparelhos, 'listarDoDono' | 'enderecoDeEnvio'>;
  readonly push: PushSender;
  /** A revogação **pelo serviço**, e não pelo repositório. */
  readonly revogarPorTokenRecusado: (token: TokenDeAparelho) => Promise<boolean>;
}

/**
 * O push de mensagem nova a TODOS os aparelhos ativos de quem recebe, no padrão
 * do aviso de pedido aprovado: monta uma vez, manda por aparelho, revoga o token
 * que o transporte recusou, e um aparelho que falha não derruba os outros.
 *
 * `enderecoDeEnvio` devolve `null` para aparelho revogado ou sem permissão: ele
 * fica de fora sem contar como falha.
 */
export function criarAvisoDeMensagemPorPush(
  deps: DependenciasDoAvisoDeMensagem,
): EntregaDoAvisoDeMensagem {
  return {
    async avisar(aviso: MensagemParaAviso): Promise<ResultadoDoAvisoDeMensagem> {
      let montado: ConteudoDaMensagemNova;
      try {
        montado = montarAvisoDeMensagemNova({
          nomeDoRemetente: aviso.nomeDoRemetente,
          texto: aviso.texto,
          temFoto: aviso.temFoto,
          refDaConversa: aviso.refDaConversa,
        });
      } catch (erro: unknown) {
        if (erro instanceof VazamentoNoPushError) {
          console.error(
            JSON.stringify({
              evento: 'conversation.message_push_bloqueado',
              campo: erro.campo,
              padrao: erro.padrao,
            }),
          );
          return { aceitos: 0, falhos: 1, semAparelho: false };
        }
        throw erro;
      }
      if (montado.textoRetido) {
        // Sem o texto e sem o padrão que casou: o registro diz SÓ que o corpo
        // saiu genérico, para contar quantas vezes isso acontece.
        console.info(JSON.stringify({ evento: 'conversation.message_push_sem_texto' }));
      }

      const aparelhos = await deps.aparelhos.listarDoDono(aviso.destinatario);
      let aceitos = 0;
      let falhos = 0;
      for (const aparelho of aparelhos) {
        const token = await deps.aparelhos.enderecoDeEnvio(aparelho.id);
        if (token === null) continue;
        try {
          const resultado = await deps.push.enviar({ token, ...montado.conteudo });
          if (resultado === 'aparelho-sumiu') {
            await deps.revogarPorTokenRecusado(token);
            continue;
          }
          aceitos += 1;
        } catch (erro: unknown) {
          if (!(erro instanceof PushNaoEnviadoError)) throw erro;
          falhos += 1;
          console.error(
            JSON.stringify({
              evento: 'conversation.message_push_nao_enviado',
              motivo: erro.motivo,
              retentavel: erro.retentavel,
            }),
          );
        }
      }
      return { aceitos, falhos, semAparelho: aparelhos.length === 0 };
    },
  };
}
