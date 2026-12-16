import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ASSUNTO_DA_CONFIRMACAO,
  montarEmailDeConfirmacaoDeEmail,
  prazoPorExtenso,
  type MotivoDaConfirmacao,
} from './email-de-confirmacao-de-email.js';

const VINTE_E_QUATRO_HORAS = 24 * 60 * 60 * 1000;
const TOKEN = 'tok_AbC-123_xyz';
const LINK = `https://hml.bichu.app/verificar-email?token=${TOKEN}`;

function montar(
  motivo: MotivoDaConfirmacao,
  nomeDeExibicao?: string | null,
  validadeEmMs = VINTE_E_QUATRO_HORAS,
) {
  const m = montarEmailDeConfirmacaoDeEmail({
    motivo,
    para: 'tutora@exemplo.test',
    nomeDeExibicao,
    baseDoSite: 'https://hml.bichu.app',
    tokenBruto: TOKEN,
    validadeEmMs,
  });
  assert.ok(m.corpoHtml, 'o e-mail de confirmação sempre leva HTML');
  return { ...m, corpoHtml: m.corpoHtml };
}

const MOTIVOS: readonly MotivoDaConfirmacao[] = ['cadastro', 'troca'];

void describe('os e-mails de confirmação de endereço', () => {
  void it('não levam imagem de abertura: só as três da base', () => {
    for (const motivo of MOTIVOS) {
      const html = montar(motivo, 'Marina').corpoHtml;
      assert.equal((html.match(/<img\b/g) ?? []).length, 3, `${motivo}: marca, faixa e manuscrito`);
      assert.ok(!html.includes('/email/abertura-'), `${motivo}: nenhuma arte de abertura`);
    }
  });

  void it('trazem o link no botão e por extenso, o prazo e o que fazer se não pediu', () => {
    for (const motivo of MOTIVOS) {
      const m = montar(motivo, 'Marina');
      assert.equal(m.para, 'tutora@exemplo.test');
      assert.equal(m.assunto, ASSUNTO_DA_CONFIRMACAO[motivo]);

      for (const corpo of [m.corpo, m.corpoHtml]) {
        assert.ok(corpo.includes('Oi, Marina.'));
        assert.ok(corpo.includes('O link vale por 24 horas e só pode ser usado uma vez.'));
        assert.ok(corpo.includes('Não foi você que pediu?'));
        assert.ok(corpo.includes(LINK));
      }

      assert.equal(
        m.corpoHtml.split(`href="${LINK}"`).length - 1,
        3,
        `${motivo}: o botão (Outlook e os outros) e o link por extenso`,
      );
      assert.ok(m.corpoHtml.includes(`>${LINK}</a>`), 'o endereço aparece escrito, para copiar');
    }
  });

  void it('no texto puro o link fica sozinho na linha', () => {
    for (const motivo of MOTIVOS) assert.ok(montar(motivo, 'Marina').corpo.includes(`\n\n${LINK}\n\n`));
  });

  void it('o assunto e o texto separam o cadastro da troca', () => {
    const cadastro = montar('cadastro', 'Marina');
    const troca = montar('troca', 'Marina');

    assert.equal(cadastro.assunto, 'Confirme seu e-mail no Bichu');
    assert.equal(troca.assunto, 'Confirme seu novo e-mail no Bichu');

    assert.ok(cadastro.corpo.includes('para a sua conta no Bichu ficar pronta'));
    assert.ok(cadastro.corpo.includes('alguém encontrar o seu pet'));
    assert.ok(cadastro.corpoHtml.includes('>Confirmar meu e-mail</a>'));
    // O cadastro não promete que existe conta anterior.
    assert.doesNotMatch(cadastro.corpo, /endereço anterior/);

    assert.ok(troca.corpo.includes('passar a usar este endereço'));
    // A troca diz o que acontece ENQUANTO não se confirma: a conta não mudou.
    assert.ok(troca.corpo.includes('a conta continua no endereço anterior'));
    assert.ok(troca.corpoHtml.includes('>Confirmar este e-mail</a>'));
  });

  void it('o prazo escrito vem da validade recebida, e não de um número solto', () => {
    assert.equal(prazoPorExtenso(VINTE_E_QUATRO_HORAS), '24 horas');
    assert.equal(prazoPorExtenso(60 * 60 * 1000), '1 hora');
    assert.equal(prazoPorExtenso(30 * 60 * 1000), '30 minutos');
    assert.equal(prazoPorExtenso(60_000), '1 minuto');
    const m = montar('cadastro', 'Marina', 48 * 60 * 60 * 1000);
    for (const corpo of [m.corpo, m.corpoHtml]) {
      assert.ok(corpo.includes('O link vale por 48 horas'));
      assert.ok(!corpo.includes('24 horas'));
    }
  });

  void it('sem nome a saudação é neutra, nos dois corpos', () => {
    for (const vazio of [null, undefined, '', '   ']) {
      const m = montar('cadastro', vazio);
      assert.match(m.corpo, /^Oi\.\n/);
      assert.ok(m.corpoHtml.includes('>Oi.</h1>'));
      assert.ok(!m.corpoHtml.includes('Oi, '));
    }
  });

  void it('o nome é texto de fora: escapado no HTML e sem criar linha no texto puro', () => {
    const m = montar('troca', '<script>alert(1)</script>');
    assert.ok(!/<script/i.test(m.corpoHtml));
    assert.ok(m.corpoHtml.includes('>Oi, &lt;script&gt;alert(1)&lt;/script&gt;.</h1>'));
    const comInjecao = montar('cadastro', 'Ana\r\nBcc: atacante@exemplo.test');
    assert.match(comInjecao.corpo, /^Oi, Ana\.\n/);
    assert.ok(!comInjecao.corpo.includes('Bcc:'));
    assert.ok(!comInjecao.corpoHtml.includes('Bcc:'));
  });
});

void describe('o texto dos e-mails de confirmação segue o produto', () => {
  for (const motivo of MOTIVOS) {
    const m = montar(motivo, 'Marina');

    void it(`${motivo}: assina como o site e cabe no corte do Gmail`, () => {
      assert.ok(m.corpo.endsWith('\nBichu · a rede dos pets'));
      assert.ok(m.corpoHtml.includes('Bichu · a rede dos pets'));
      const bytes = Buffer.byteLength(m.corpoHtml, 'utf8');
      assert.ok(bytes < 30_000, `o HTML tem ${String(bytes)} bytes`);
    });

    void it(`${motivo}: não tem travessão nem meia-risca`, () => {
      for (const corpo of [m.assunto, m.corpo, m.corpoHtml]) assert.ok(!/[—–]/.test(corpo));
    });

    void it(`${motivo}: não usa as palavras que o vocabulário do produto recusa`, () => {
      const semMarcacao = m.corpoHtml.replace(/<[^>]*>/g, ' ');
      const alts = [...m.corpoHtml.matchAll(/ alt="([^"]*)"/g)].map((a) => a[1] ?? '').join(' ');
      for (const corpo of [m.assunto, m.corpo, semMarcacao, alts]) {
        assert.ok(!/\bbichos?\b/i.test(corpo));
        assert.ok(!/\b(cão|cães)\b/i.test(corpo));
        assert.ok(!/\bpessoas?\b/i.test(corpo));
      }
    });

    void it(`${motivo}: o HTML não diz nada que o texto puro não diga`, () => {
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
      const rotulo = motivo === 'troca' ? 'Confirmar este e-mail' : 'Confirmar meu e-mail';
      const texto = `${m.corpo}\n${rotulo}\nSe o botão não abrir, copie este endereço e cole no navegador:\nTermos de uso\nPrivacidade\nInstagram @bichu.app`;
      for (const frase of frases) {
        assert.ok(texto.includes(frase), `o HTML diz "${frase}" e o texto puro não`);
      }
    });
  }
});
