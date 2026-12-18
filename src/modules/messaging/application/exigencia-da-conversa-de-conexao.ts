import {
  recusaDaCapacidade,
  TELEFONE_SEM_VALIDACAO_POSSIVEL,
  type AsDuasEvidencias,
  type MotivoDaRecusa,
} from '../../../shared/autorizacao/matriz-de-capacidades.js';
import type { Instant } from '../../../shared/types/brands.js';
import type { OrigemDaConversa } from '../domain/conversa-mediada.js';

/**
 * **A ÚNICA PORTA DA CONVERSA PARA A MATRIZ DE CAPACIDADES.**
 *
 * O cliente decidiu em 02/11/2026: *"enviar mensagens a usuários, se o perfil não
 * estiver verificado, ele não pode. Ele só pode entrar em um pet perdido, e clicar
 * em enviar mensagem ao tutor, mas não para ficar conversando entre amigos"*. A
 * matriz declarou `conversa_entre_pessoas: 'qualquer_canal'` naquele dia e a deixou
 * DESLIGADA, porque não existia conversa entre pessoas: toda conversa nascia de um
 * aviso de achado, e ligar a trava travava o tutor e o achador com conta na
 * conversa do pet achado (7 casos de integração reprovados, medido).
 *
 * Em 18/12/2026 a conversa entre conexões passou a existir (`origin = connection`,
 * migração `20261218000001`), e esta função é onde a trava é LIGADA: **só para essa
 * origem**. A conversa do achado devolve `null` aqui por construção, antes de a
 * matriz ser consultada, e é isso que `portao-conversa-do-achado-e-livre` mede.
 *
 * Mora num arquivo próprio para que o serviço geral não importe a matriz: a
 * separação deixa a regra "o achado é livre" verificável por leitura de um arquivo
 * só, em vez de depender de cada `if` do serviço lembrar da origem.
 *
 * O prazo de 15 dias do telefone não alcança esta capacidade
 * (`NO_PRAZO_DO_TELEFONE.conversa_entre_pessoas` é `false`), e o telefone entra
 * como `TELEFONE_SEM_VALIDACAO_POSSIVEL`, o valor que todo ponto do produto passa
 * enquanto a validação de telefone não existe.
 */
export function recusaDaConversaDeConexao(
  origem: OrigemDaConversa,
  evidencias: AsDuasEvidencias,
  agora: Instant,
): MotivoDaRecusa | null {
  if (origem !== 'connection') return null;
  return recusaDaCapacidade(
    'conversa_entre_pessoas',
    { canais: evidencias, telefone: TELEFONE_SEM_VALIDACAO_POSSIVEL },
    agora,
  );
}
