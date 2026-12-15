import { randomBytes } from 'node:crypto';
import { createConnection, type Socket } from 'node:net';
import type { Mailer, Mensagem } from '../../ports/mailer.js';
import type { MailConfig } from '../../../../shared/config/app-config.js';
import {
  conferirDestinatario,
  conferirRemetente,
  limparAssunto,
} from './defesas-de-cabecalho.js';
import { criarMailerDoPostmark } from './postmark-mailer.js';

/** Reexportadas, e não redefinidas. */
export { conferirDestinatario, conferirRemetente };

async function dizer(
  socket: Socket,
  linha: string | null,
  esperado: number,
  ler: () => Promise<string>,
): Promise<void> {
  if (linha !== null) socket.write(`${linha}\r\n`);
  const resposta = await ler();
  const codigo = Number.parseInt(resposta.slice(0, 3), 10);
  if (codigo !== esperado) {
    throw new Error(`SMTP respondeu ${String(codigo)} onde ${String(esperado)} era esperado`);
  }
}

/** Escapa o ponto no início da linha. */
export function escaparPontos(corpo: string): string {
  return corpo.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
}

/** A fronteira entre as partes de uma mensagem com texto e HTML. */
export function sortearFronteira(): string {
  return `bichu-${randomBytes(18).toString('hex')}`;
}

/** Base64 em linhas de 76 caracteres (RFC 2045). */
function emBase64(texto: string): string {
  const tudo = Buffer.from(texto, 'utf8').toString('base64');
  return (tudo.match(/.{1,76}/g) ?? []).join('\r\n');
}

/**
 * O corpo `multipart/alternative`: o texto puro primeiro e o HTML depois, que é
 * a ordem em que o cliente de e-mail escolhe a ÚLTIMA parte que sabe mostrar.
 *
 * O HTML viaja em base64 por dois motivos: uma linha de SMTP não passa de 998
 * octetos, e o modelo tem linhas de estilo mais longas que isso; e em base64
 * nenhuma linha do HTML começa com ponto nem repete a fronteira.
 */
function montarAlternativas(texto: string, html: string, fronteira: string): string {
  if (texto.includes(fronteira)) {
    throw new Error('a fronteira do multipart aparece no corpo de texto');
  }
  return [
    `--${fronteira}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    escaparPontos(texto),
    `--${fronteira}`,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    emBase64(html),
    `--${fronteira}--`,
  ].join('\r\n');
}

/** Monta o bloco de DATA inteiro: cabeçalhos, corpo escapado e o terminador. */
export function montarMensagem(
  config: MailConfig,
  m: Mensagem,
  fronteira: string = sortearFronteira(),
): string {
  conferirDestinatario(m.para);
  const comHtml = m.corpoHtml !== undefined;
  const cabecalhos = [
    `From: ${config.fromName} <${config.from}>`,
    `To: ${m.para}`,
    `Reply-To: ${config.replyTo}`,
    `Subject: ${limparAssunto(m.assunto)}`,
    'MIME-Version: 1.0',
    comHtml
      ? `Content-Type: multipart/alternative; boundary="${fronteira}"`
      : 'Content-Type: text/plain; charset=utf-8',
    '',
  ].join('\r\n');
  const corpo = comHtml
    ? montarAlternativas(m.corpo, m.corpoHtml, fronteira)
    : escaparPontos(m.corpo);
  return `${cabecalhos}\r\n${corpo}\r\n.`;
}

export function criarMailer(config: MailConfig): Mailer {
  conferirRemetente(config);

  if (config.transport === 'postmark') return criarMailerDoPostmark(config);

  if (config.transport === 'log') {
    return {
      enviar(m: Mensagem): Promise<void> {
        return new Promise<void>((resolver) => {
          conferirDestinatario(m.para);
          // O HTML não é despejado: ele repete o texto, com o mesmo link, em
          // dezenas de linhas de marcação. O registro diz que ele existe e o
          // tamanho, que é o que serve para conferir que a mensagem o levava.
          console.info(
            JSON.stringify({
              evento: 'email.send',
              para: m.para,
              assunto: m.assunto,
              corpo: m.corpo,
              ...(m.corpoHtml === undefined
                ? {}
                : { html: true, htmlBytes: Buffer.byteLength(m.corpoHtml, 'utf8') }),
            }),
          );
          resolver();
        });
      },
    };
  }

  return {
    enviar(m: Mensagem): Promise<void> {
      return new Promise<void>((resolver, recusar) => {
        conferirDestinatario(m.para);
        const socket = createConnection({ host: config.host, port: config.port });
        socket.setEncoding('utf8');
        socket.setTimeout(10_000);

        let pendente: ((linha: string) => void) | null = null;
        let acumulado = '';

        const ler = (): Promise<string> =>
          new Promise<string>((ok) => {
            pendente = ok;
          });

        socket.on('data', (pedaco: string) => {
          acumulado += pedaco;
          if (!/\r\n$/.test(acumulado)) return;
          const linhas = acumulado.trimEnd().split('\r\n');
          const ultima = linhas[linhas.length - 1]!;
          if (/^\d{3}-/.test(ultima)) return;
          const resposta = acumulado;
          acumulado = '';
          const entregar = pendente;
          pendente = null;
          entregar?.(resposta);
        });

        socket.on('error', recusar);
        socket.on('timeout', () => {
          socket.destroy();
          recusar(new Error('SMTP não respondeu em 10 s'));
        });

        void (async () => {
          try {
            await dizer(socket, null, 220, ler);
            await dizer(socket, 'EHLO bichu', 250, ler);
            await dizer(socket, `MAIL FROM:<${config.from}>`, 250, ler);
            await dizer(socket, `RCPT TO:<${m.para}>`, 250, ler);
            await dizer(socket, 'DATA', 354, ler);
            await dizer(socket, montarMensagem(config, m), 250, ler);
            socket.write('QUIT\r\n');
            socket.end();
            resolver();
          } catch (erro: unknown) {
            socket.destroy();
            recusar(erro instanceof Error ? erro : new Error(String(erro)));
          }
        })();
      });
    },
  };
}
