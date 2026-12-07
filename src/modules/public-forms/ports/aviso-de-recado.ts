/**
 * O AVISO por e-mail de que um recado do site chegou (cliente, 06/12/2026: quer
 * e-mail ALEM da fila). E **melhor-esforco**: o recado ja foi enfileirado antes
 * de o aviso ser disparado, entao uma falha de envio NUNCA derruba o pedido nem
 * perde a mensagem. Por isso `avisar` nao devolve sucesso nem relanca -- quem o
 * implementa engole a falha e a registra.
 *
 * A forma (`assunto` + `linhas`) e a mesma de `AvisoAosAdministradores` da rede:
 * o dominio monta o texto, e o adaptador so entrega.
 */
export interface AvisoDeRecado {
  avisar(aviso: { readonly assunto: string; readonly linhas: readonly string[] }): Promise<void>;
}
