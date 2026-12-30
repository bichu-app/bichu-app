import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ASSUNTO_DA_REDEFINICAO,
  montarEmailDeRedefinicaoDeSenha,
  validadePorExtenso,
} from './email-de-redefinicao-de-senha.js';

const TRINTA_MINUTOS = 30 * 60 * 1000;
const TOKEN = 'tok_AbC-123_xyz';

function montar(nomeDeExibicao: string | null | undefined, validadeEmMs = TRINTA_MINUTOS) {
  const m = montarEmailDeRedefinicaoDeSenha({
    para: 'tutora@exemplo.test',
    nomeDeExibicao,
    baseDoSite: 'https://hml.bichu.app',
    tokenBruto: TOKEN,
    validadeEmMs,
  });
  assert.ok(m.corpoHtml, 'o e-mail de redefinição sempre leva HTML');
  return { ...m, corpoHtml: m.corpoHtml };
}

const LINK = `https://hml.bichu.app/redefinir-senha?token=${TOKEN}`;

/** A marca, a abertura, a faixa e a frase manuscrita. */
const IMAGENS_DE_UM_EMAIL = (montar('Marina').corpoHtml.match(/<img\b/g) ?? []).length;

void describe('o e-mail de redefinição de senha', () => {
  void it('traz as quatro imagens da base: marca, abertura, faixa e manuscrito', () => {
    assert.equal(IMAGENS_DE_UM_EMAIL, 4);
  });

  void it('o cartão abre na saudação, sem imagem acima dela (15/12/2026)', () => {
    const html = montar('Marina').corpoHtml;
    assert.ok(!html.includes('/email/emblema.png'));
    const cartao = html.slice(html.indexOf('/email/abertura-senha.jpg'), html.indexOf('/email/faixa-do-rodape.png'));
    assert.ok(cartao.includes('<h1'));
    assert.equal((cartao.match(/<img\b/g) ?? []).length, 1, 'entre a abertura e a faixa não há outra imagem');
  });

  void it('diz o que foi pedido, traz o link no botão e por extenso, o prazo e o que fazer se não pediu', () => {
    const m = montar('Marina');

    assert.equal(m.para, 'tutora@exemplo.test');
    assert.equal(m.assunto, ASSUNTO_DA_REDEFINICAO);

    for (const corpo of [m.corpo, m.corpoHtml]) {
      assert.ok(corpo.includes('Oi, Marina.'));
      assert.ok(corpo.includes('Recebemos um pedido para criar uma senha nova para a sua conta no Bichu.'));
      assert.ok(corpo.includes('O link vale por 30 minutos e só pode ser usado uma vez.'));
      // Pedir de novo invalida o link anterior (Trello, medido em 15/12/2026).
      assert.ok(corpo.includes('Se você pediu de novo depois, vale só o link do e-mail mais recente.'));
      assert.ok(corpo.includes('Não foi você que pediu?'));
      assert.ok(corpo.includes('Ignore este e-mail. A sua senha continua a mesma.'));
      assert.ok(corpo.includes(LINK));
    }

    assert.equal(m.corpoHtml.split(`href="${LINK}"`).length - 1, 3, 'o botão (Outlook e os outros) e o link por extenso');
    assert.ok(m.corpoHtml.includes(`>${LINK}</a>`), 'o endereço aparece escrito, para copiar');
    assert.ok(m.corpoHtml.includes('>Criar uma senha nova</a>'));
  });

  void it('no texto puro o link fica sozinho na linha, para o cliente de e-mail reconhecê-lo inteiro', () => {
    assert.ok(montar('Marina').corpo.includes(`\n\n${LINK}\n\n`));
  });

  void it('o prazo escrito vem da validade recebida, e não de um número solto', () => {
    assert.equal(validadePorExtenso(TRINTA_MINUTOS), '30 minutos');
    assert.equal(validadePorExtenso(60_000), '1 minuto');
    const m = montar('Marina', 45 * 60 * 1000);
    for (const corpo of [m.corpo, m.corpoHtml]) {
      assert.ok(corpo.includes('O link vale por 45 minutos'));
      assert.ok(!corpo.includes('30 minutos'));
    }
  });

  void it('sem nome a saudação é neutra, nos dois corpos', () => {
    for (const vazio of [null, undefined, '', '   ']) {
      const m = montar(vazio);
      assert.match(m.corpo, /^Oi\.\n/);
      assert.ok(m.corpoHtml.includes('>Oi.</h1>'));
      assert.ok(!m.corpoHtml.includes('Oi, '));
    }
  });

  void it('usa o primeiro termo do nome de exibição', () => {
    const m = montar('Marina Souza Lima');
    assert.match(m.corpo, /^Oi, Marina\.\n/);
    assert.ok(m.corpoHtml.includes('>Oi, Marina.</h1>'));
  });
});

void describe('o nome é texto de fora: escapado no HTML, inteiro no texto puro', () => {
  void it('<script> não vira marcação', () => {
    const m = montar('<script>alert(1)</script>');
    assert.ok(!/<script/i.test(m.corpoHtml));
    assert.ok(m.corpoHtml.includes('>Oi, &lt;script&gt;alert(1)&lt;/script&gt;.</h1>'));
    assert.match(m.corpo, /^Oi, <script>alert\(1\)<\/script>\.\n/);
  });

  void it('aspas e `&` não fecham atributo nem abrem entidade', () => {
    const m = montar(`"><img/src=x/onerror=alert(1)>&amp;'`);
    assert.equal((m.corpoHtml.match(/<img\b/g) ?? []).length, IMAGENS_DE_UM_EMAIL, 'o nome não criou imagem nova');
    assert.ok(!/onerror/i.test(m.corpoHtml.replace(/&[a-z#0-9]+;/g, '').replace(/>[^<]*</g, '><')), 'nenhum atributo novo entrou na marcação');
    assert.ok(m.corpoHtml.includes('&quot;&gt;&lt;img/src=x/onerror=alert(1)&gt;&amp;amp;&#39;'));
  });

  void it('emoji passa inteiro', () => {
    const m = montar('Rê🐾');
    assert.ok(m.corpoHtml.includes('>Oi, Rê🐾.</h1>'));
    assert.match(m.corpo, /^Oi, Rê🐾\.\n/);
  });

  void it('nome longo é cortado em 40 caracteres', () => {
    const m = montar('Marianaaaa'.repeat(30));
    const quarenta = 'Marianaaaa'.repeat(4);
    assert.ok(m.corpoHtml.includes(`>Oi, ${quarenta}.</h1>`));
    assert.match(m.corpo, new RegExp(`^Oi, ${quarenta}\\.\\n`));
  });

  void it('quebra de linha no nome não cria linha nova no texto puro', () => {
    const m = montar('Ana\r\nBcc: atacante@exemplo.test');
    assert.match(m.corpo, /^Oi, Ana\.\n/);
    assert.ok(!m.corpo.includes('Bcc:'));
    assert.ok(!m.corpoHtml.includes('Bcc:'));
  });
});

void describe('o texto do e-mail segue o produto', () => {
  const m = montar('Marina');

  void it('assina como o site: "a rede dos pets"', () => {
    assert.ok(m.corpo.endsWith('\nBichu · a rede dos pets'));
    assert.ok(m.corpoHtml.includes('Bichu · a rede dos pets'));
  });

  void it('o HTML fica longe do corte do Gmail (102 KB) e traz a abertura da página de conta', () => {
    const bytes = Buffer.byteLength(m.corpoHtml, 'utf8');
    assert.ok(bytes < 30_000, `o HTML tem ${String(bytes)} bytes`);
    assert.ok(m.corpoHtml.includes('src="https://hml.bichu.app/email/abertura-senha.jpg"'));
  });

  void it('não tem travessão nem meia-risca', () => {
    for (const corpo of [m.assunto, m.corpo, m.corpoHtml]) assert.ok(!/[—–]/.test(corpo));
  });

  void it('não usa as palavras que o vocabulário do produto recusa', () => {
    // As três agulhas de `app/test/widgets/vocabulario_do_produto.dart`.
    const semMarcacao = m.corpoHtml.replace(/<[^>]*>/g, ' ');
    const alts = [...m.corpoHtml.matchAll(/ alt="([^"]*)"/g)].map((a) => a[1] ?? '').join(' ');
    assert.match(alts, /Tutora no sofá/);
    for (const corpo of [m.assunto, m.corpo, semMarcacao, alts]) {
      assert.ok(!/\bbichos?\b/i.test(corpo));
      assert.ok(!/\b(cão|cães)\b/i.test(corpo));
      assert.ok(!/\bpessoas?\b/i.test(corpo));
    }
  });

  void it('o HTML não diz nada que o texto puro não diga', () => {
    const visivel = m.corpoHtml
      .replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, ' ')
      .replace(/<title>[\s\S]*?<\/title>/, ' ')
      .replace(/<div style="display:none[\s\S]*?<\/div>/, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&#847;|&zwnj;|&nbsp;|&middot;/g, ' ');
    const frases = visivel
      .split(/\s{2,}|\n/)
      .map((f) => f.trim())
      .filter((f) => f !== '');
    assert.ok(frases.length >= 8);
    // Só o que é do meio HTML fica de fora do texto puro: o rótulo do botão, a
    // instrução de copiar o endereço que no texto já está por extenso, e os
    // links do rodapé.
    const texto = `${m.corpo}\nCriar uma senha nova\nSe o botão não abrir, copie este endereço e cole no navegador:\nTermos de uso\nPrivacidade\nInstagram @bichu.app`;
    for (const frase of frases) {
      assert.ok(texto.includes(frase), `o HTML diz "${frase}" e o texto puro não`);
    }
  });
});
