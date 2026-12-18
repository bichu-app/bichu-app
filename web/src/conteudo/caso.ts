/**
 * Os textos da pagina publica do caso de pet perdido, `/p/{shareToken}`.
 *
 * As frases do caso aberto, do reencontrado e do encerrado sao as do app
 * (`TelaDoCasoPublico`, `CartaoDoPerdido` e `MensagensDeErro`), para quem abre
 * o mesmo link no site e no app ler a mesma coisa.
 */
export const CASO = {
  tituloDaPagina: 'Pet perdido',
  // Generica de proposito, como a da plaquinha: o nome do pet nao vai para a
  // previa do link nem para o titulo da aba.
  descricaoDaPagina: 'Ajude a encontrar um pet perdido. Se você viu este pet, avise o tutor pelo app do Bichu.',

  perdidoTitulo: 'Este pet está perdido',
  perdidoTexto: (nome: string, desde: string | null) =>
    desde ? `O tutor está procurando ${nome} ${desde}.` : `O tutor está procurando ${nome}.`,
  altFoto: (nome: string) => `Foto de ${nome}, cadastrada pelo tutor.`,
  semFoto: 'Este pet não tem foto cadastrada. Confira os sinais abaixo.',
  // `area_label` nulo: o caso foi aberto so com coordenada (contrato). O
  // rotulo e o do app, e nao um bairro inventado.
  semRegiao: 'Região não informada',
  regiaoRotulo: 'Região onde foi visto',
  descricaoTitulo: 'O que o tutor contou',
  cuidadosTitulo: (nome: string) => `Cuidados com ${nome}`,
  cuidadosAtribuicao: (nome: string) => `O tutor de ${nome} escreveu:`,

  // O convite e a ACAO desta pagina: avisar que viu o pet exige conta
  // (`createStrayFoundReport`), e a conta e do app.
  conviteTitulo: (nome: string) => `Viu ${nome}?`,
  conviteTexto: 'Avise o tutor pelo app do Bichu, que é gratuito. O tutor recebe o seu aviso.',

  reencontradoTitulo: 'Este pet já foi encontrado.',
  reencontradoTexto: 'Obrigado por se preocupar. Ele está em casa, e você não precisa mais se preocupar com ele.',

  encerradoTitulo: 'Este link não leva mais a um caso aberto.',
  // A saida do `next_action` (`register_stray_found_report`), que no produto e
  // do app, como no app.
  encerradoConvite: 'Se você está com um animal agora, registre o achado pelo app do Bichu.',

  naoAbriuTitulo: 'Não conseguimos abrir este caso.',
  naoAbriuTexto: 'Confira a conexão e tente de novo.',
  tentarDeNovo: 'Tentar de novo',
};
