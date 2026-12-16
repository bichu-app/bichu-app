import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ASSUNTO_DA_SENHA_ALTERADA, montarEmailDeSenhaAlterada } from './email-de-senha-alterada.js';

function montar(nomeDeExibicao?: string | null) {
  const m = montarEmailDeSenhaAlterada({
    para: 'tutora@exemplo.test',
    nomeDeExibicao,
    baseDoSite: 'https://hml.bichu.app',
  });
  assert.ok(m.corpoHtml, 'o aviso de senha alterada sempre leva HTML');
  return { ...m, corpoHtml: m.corpoHtml };
}

/** A marca, a abertura, a faixa e a frase manuscrita. */
const IMAGENS_DE_UM_EMAIL = (montar('Marina').corpoHtml.match(/<img\b/g) ?? []).length;

void describe('o aviso de senha alterada', () => {
  void it('traz as quatro imagens da base: marca, abertura, faixa e manuscrito', () => {
    assert.equal(IMAGENS_DE_UM_EMAIL, 4);
  });

  void it('diz o que aconteceu, o que fazer se foi você e o que fazer se não foi', () => {
    const m = montar('Marina');

    assert.equal(m.para, 'tutora@exemplo.test');
    assert.equal(m.assunto, ASSUNTO_DA_SENHA_ALTERADA);

    for (const corpo of [m.corpo, m.corpoHtml]) {
      assert.ok(corpo.includes('Oi, Marina.'));
      assert.ok(corpo.includes('A senha da sua conta no Bichu acabou de ser alterada, e todas as sessões abertas foram encerradas.'));
      assert.ok(corpo.includes('Se foi você, é só entrar de novo no aplicativo com a senha nova.'));
      assert.ok(corpo.includes('Não foi você?'));
      assert.ok(corpo.includes('Peça uma senha nova agora mesmo no aplicativo, pela opção de esqueci minha senha.'));
    }
  });

  void it('não leva link nem botão: o aviso chega depois do fato', () => {
    const m = montar('Marina');
    // Os únicos `href` do HTML são os da BASE: a marca no topo e os três do rodapé.
    const destinos = [...m.corpoHtml.matchAll(/href="([^"]*)"/g)].map((a) => a[1] ?? '');
    for (const destino of destinos) {
      assert.ok(!destino.includes('token='), `o aviso levou um link com token: ${destino}`);
      assert.ok(!destino.includes('/redefinir-senha'), `o aviso levou um link de senha: ${destino}`);
    }
    assert.ok(!m.corpo.includes('http'), 'o texto puro não carrega endereço nenhum');
  });

  void it('serve aos DOIS caminhos: não afirma COMO a senha foi trocada', () => {
    const m = montar('Marina');
    for (const corpo of [m.corpo, m.corpoHtml]) {
      assert.doesNotMatch(corpo, /entrou com um link/i);
      assert.doesNotMatch(corpo, /link enviado para este endereço/i);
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

  void it('o nome é texto de fora: escapado no HTML e sem criar linha no texto puro', () => {
    const m = montar('<script>alert(1)</script>');
    assert.ok(!/<script/i.test(m.corpoHtml));
    assert.ok(m.corpoHtml.includes('>Oi, &lt;script&gt;alert(1)&lt;/script&gt;.</h1>'));
    const comInjecao = montar('Ana\r\nBcc: atacante@exemplo.test');
    assert.match(comInjecao.corpo, /^Oi, Ana\.\n/);
    assert.ok(!comInjecao.corpo.includes('Bcc:'));
  });
});

void describe('o texto do aviso de senha alterada segue o produto', () => {
  const m = montar('Marina');

  void it('assina como o site: "a rede dos pets"', () => {
    assert.ok(m.corpo.endsWith('\nBichu · a rede dos pets'));
    assert.ok(m.corpoHtml.includes('Bichu · a rede dos pets'));
  });

  void it('o HTML fica longe do corte do Gmail (102 KB)', () => {
    const bytes = Buffer.byteLength(m.corpoHtml, 'utf8');
    assert.ok(bytes < 30_000, `o HTML tem ${String(bytes)} bytes`);
  });

  void it('não tem travessão nem meia-risca', () => {
    for (const corpo of [m.assunto, m.corpo, m.corpoHtml]) assert.ok(!/[—–]/.test(corpo));
  });

  void it('não usa as palavras que o vocabulário do produto recusa', () => {
    const semMarcacao = m.corpoHtml.replace(/<[^>]*>/g, ' ');
    const alts = [...m.corpoHtml.matchAll(/ alt="([^"]*)"/g)].map((a) => a[1] ?? '').join(' ');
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
    assert.ok(frases.length >= 6);
    // Só os links do rodapé, que são da base, ficam de fora do texto puro.
    const texto = `${m.corpo}\nTermos de uso\nPrivacidade\nInstagram @bichu.app`;
    for (const frase of frases) {
      assert.ok(texto.includes(frase), `o HTML diz "${frase}" e o texto puro não`);
    }
  });
});
