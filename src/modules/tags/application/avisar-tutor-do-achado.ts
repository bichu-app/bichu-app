import type { Mailer, Mensagem } from '../../identity/ports/mailer.js';
import {
  RODAPE_DO_EMAIL,
  botaoDoEmail,
  juntar,
  montarEmailBase,
  paragrafoDoEmail,
  tituloDoEmail,
} from '../../../shared/email/modelo-base.js';
import type {
  AvisoAoTutorParaEntrega,
  EnderecoDeEmailDoTutor,
  EntregaDoAvisoAoTutor,
  LeituraDoAvisoAoTutor,
  ResultadoDoAvisoAoTutor,
} from '../ports/aviso-ao-tutor.js';

export interface DependenciasDoAvisoAoTutor {
  readonly avisos: LeituraDoAvisoAoTutor;
  readonly entrega: EntregaDoAvisoAoTutor;
  readonly mailer: Mailer;
  readonly contas: EnderecoDeEmailDoTutor;
}

export type ResultadoDoEmail = 'enviado' | 'sem_endereco' | 'falhou';

export type DesfechoDoAvisoAoTutor =
  | { readonly tipo: 'sem_aviso' }
  | ({ readonly tipo: 'avisado'; readonly email: ResultadoDoEmail } & ResultadoDoAvisoAoTutor);

/**
 * O e-mail, montado por função pura ao lado do serviço para que um teste possa ler
 * o texto. Texto puro e HTML saem das MESMAS frases; o botão leva ao mesmo
 * endereço que o texto puro escreve por extenso, o do Bichu, e não à conversa:
 * a conversa com quem avisou só se abre dentro do aplicativo.
 *
 * A plaquinha é só NFC desde 16/12/2026: quem acha encosta o celular nela, e o
 * texto não fala em escanear nem em QR.
 *
 * O tutor não tem nome aqui (o porto entrega só o endereço), e a saudação é a
 * neutra.
 */
export function montarAvisoDoAchadoParaTutor(
  para: string,
  aviso: Pick<AvisoAoTutorParaEntrega, 'nomeDoPet' | 'casoAberto'>,
  baseDaWeb: string,
): Mensagem {
  const nome = aviso.nomeDoPet;
  const base = baseDaWeb.replace(/\/+$/, '');
  const assunto = aviso.casoAberto
    ? `Alguém está com ${nome}`
    : `Alguém encostou o celular na plaquinha de ${nome}`;
  const oQueAconteceu: readonly string[] = aviso.casoAberto
    ? [`Uma pessoa acabou de encostar o celular na plaquinha de ${nome} e avisou que está com o animal.`]
    : [
        `Uma pessoa acabou de encostar o celular na plaquinha de ${nome}.`,
        `Se ${nome} deveria estar com você agora, vale conferir.`,
      ];
  const saudacao = 'Oi.';
  const oQueFazer =
    'Abra o Bichu para falar com quem avisou. A conversa acontece dentro do ' +
    'aplicativo, sem trocar telefone nem endereço.';
  const rotuloDoBotao = 'Abrir o Bichu';
  const porQueRecebeu =
    'Este aviso foi enviado também para o seu celular. Você está recebendo ' +
    'por e-mail porque o aviso da plaquinha é o mais importante do Bichu e ' +
    'não pode depender de uma notificação sozinha.';

  const corpo = [
    saudacao,
    '',
    ...oQueAconteceu.flatMap((frase) => [frase, '']),
    oQueFazer,
    '',
    base,
    '',
    porQueRecebeu,
    RODAPE_DO_EMAIL.assinatura,
  ].join('\n');

  const corpoHtml = montarEmailBase({
    baseDoSite: base,
    assunto,
    preheader: oQueAconteceu[0] ?? assunto,
    miolo: juntar([
      tituloDoEmail(saudacao),
      ...oQueAconteceu.map((frase) => paragrafoDoEmail(frase, 'center')),
      paragrafoDoEmail(oQueFazer, 'center'),
      botaoDoEmail(rotuloDoBotao, base, 240),
    ]),
    rodape: [porQueRecebeu],
  });

  return { para, assunto, corpo, corpoHtml };
}

export async function avisarTutorDoAchado(
  deps: DependenciasDoAvisoAoTutor,
  foundReportId: string,
  baseDaWeb: string,
): Promise<DesfechoDoAvisoAoTutor> {
  const aviso = await deps.avisos.avisoDoAchado(foundReportId);
  if (aviso === null) return { tipo: 'sem_aviso' };

  const entrega = await deps.entrega.avisar(aviso);
  const email = await enviarRedeDeSeguranca(deps, aviso, baseDaWeb);
  return { tipo: 'avisado', email, ...entrega };
}

async function enviarRedeDeSeguranca(
  deps: DependenciasDoAvisoAoTutor,
  aviso: AvisoAoTutorParaEntrega,
  baseDaWeb: string,
): Promise<ResultadoDoEmail> {
  const para = await deps.contas.emailVerificadoDe(aviso.donoUserId);
  if (para === undefined) return 'sem_endereco';
  try {
    await deps.mailer.enviar(montarAvisoDoAchadoParaTutor(para, aviso, baseDaWeb));
    console.info(JSON.stringify({ evento: 'email.send', proposito: 'tag_scan_owner' }));
    return 'enviado';
  } catch (erro: unknown) {
    console.error(
      JSON.stringify({
        evento: 'email.send_failed',
        proposito: 'tag_scan_owner',
        erro: String(erro),
      }),
    );
    return 'falhou';
  }
}
