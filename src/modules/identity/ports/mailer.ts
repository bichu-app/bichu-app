export interface Mensagem {
  /**
   * Destinatário. O adaptador **recusa** este valor se ele carregar qualquer
   * caractere com significado na gramática do transporte — a classe é bem maior que
   * `\r` e `\n`, e está no cabeçalho deste arquivo.
   */
  readonly para: string;
  readonly assunto: string;
  /** Texto puro. Obrigatório: é o que lê quem não abre HTML, e o que o leitor de tela recebe limpo. */
  readonly corpo: string;
  /**
   * O mesmo conteúdo em HTML, opcional. Quando presente, o transporte manda as
   * duas partes e o cliente de e-mail escolhe. Vem pronto de
   * `shared/email/modelo-base.ts`, com todo texto de fora já escapado: o
   * adaptador não o interpreta nem o altera.
   */
  readonly corpoHtml?: string | undefined;
}

export interface Mailer {
  enviar(mensagem: Mensagem): Promise<void>;
}
