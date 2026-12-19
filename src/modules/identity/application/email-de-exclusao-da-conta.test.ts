import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Instant } from '../../../shared/types/brands.js';
import { INSTANTE_FIXO } from '../../../shared/time/relogio-de-teste.js';
import { ASSUNTO_DA_EXCLUSAO_DA_CONTA, montarEmailDeExclusaoDaConta } from './email-de-exclusao-da-conta.js';

const TRINTA_DIAS_EM_MS = 30 * 24 * 60 * 60 * 1000;

function montar(expurgoLigado: boolean, nomeDeExibicao?: string | null) {
  const m = montarEmailDeExclusaoDaConta({
    para: 'tutora@exemplo.test',
    nomeDeExibicao,
    baseDoSite: 'https://hml.bichu.app/',
    expurgoLigado,
    apagamentoEm: (INSTANTE_FIXO + TRINTA_DIAS_EM_MS) as Instant,
  });
  assert.ok(m.corpoHtml, 'o aviso de exclusão sempre leva HTML');
  return { ...m, corpoHtml: m.corpoHtml };
}

/** O texto visível do HTML, sem marcação, sem o preheader e sem o bloco do Outlook. */
function frasesVisiveis(corpoHtml: string): string[] {
  return corpoHtml
    .replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, ' ')
    .replace(/<title>[\s\S]*?<\/title>/, ' ')
    .replace(/<div style="display:none[\s\S]*?<\/div>/, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#847;|&zwnj;|&nbsp;|&middot;/g, ' ')
    .split(/\s{2,}|\n/)
    .map((f) => f.trim())
    .filter((f) => f !== '');
}

void describe('o aviso de exclusão da conta no modelo do Bichu', () => {
  for (const expurgoLigado of [false, true]) {
    const modo = expurgoLigado ? 'expurgo ligado' : 'expurgo desligado';

    void it(`${modo}: assunto de sempre, saudação com o nome e o aviso de que dá para reativar`, () => {
      const m = montar(expurgoLigado, 'Marina Prado');
      assert.equal(m.para, 'tutora@exemplo.test');
      assert.equal(m.assunto, ASSUNTO_DA_EXCLUSAO_DA_CONTA);
      for (const corpo of [m.corpo, m.corpoHtml]) {
        assert.ok(corpo.includes('Oi, Marina.'));
        assert.ok(corpo.includes('a sua conta já foi desativada'));
        assert.ok(corpo.includes('Ainda dá para reativar'));
        assert.match(corpo, /Se não foi você que pediu/);
      }
    });

    void it(`${modo}: não leva botão nem link além dos da base`, () => {
      const m = montar(expurgoLigado, 'Marina');
      const destinos = [...m.corpoHtml.matchAll(/href="([^"]*)"/g)].map((a) => a[1] ?? '');
      // A marca no topo e os três do rodapé.
      assert.equal(destinos.length, 4, destinos.join(', '));
      for (const destino of destinos) assert.match(destino, /^https:\/\//);
      assert.ok(!m.corpo.includes('http'), 'o texto puro não carrega endereço nenhum');
    });

    void it(`${modo}: links e imagens com endereço absoluto e sem barra dobrada`, () => {
      const m = montar(expurgoLigado, 'Marina');
      const fontes = [...m.corpoHtml.matchAll(/src="([^"]*)"/g)].map((a) => a[1] ?? '');
      assert.ok(fontes.length >= 3);
      for (const fonte of fontes) assert.match(fonte, /^https:\/\/hml\.bichu\.app\/email\//);
      assert.ok(!m.corpoHtml.includes('bichu.app//'));
    });

    void it(`${modo}: o HTML não diz nada que o texto puro não diga`, () => {
      const m = montar(expurgoLigado, 'Marina');
      const texto = `${m.corpo}\nTermos de uso\nPrivacidade\nInstagram @bichu.app`;
      const frases = frasesVisiveis(m.corpoHtml);
      assert.ok(frases.length >= 6);
      for (const frase of frases) assert.ok(texto.includes(frase), `o HTML diz "${frase}" e o texto puro não`);
    });

    void it(`${modo}: sem travessão nem meia-risca, e assina como o site`, () => {
      const m = montar(expurgoLigado, 'Marina');
      for (const corpo of [m.assunto, m.corpo, m.corpoHtml]) assert.ok(!/[\u2014\u2013]/.test(corpo));
      assert.ok(m.corpo.endsWith('\nBichu · a rede dos pets'));
    });
  }

  void it('o modo desligado não promete data nem apagamento', () => {
    const m = montar(false, 'Marina');
    for (const corpo of [m.corpo, m.corpoHtml]) {
      assert.doesNotMatch(corpo, /30 dias/);
      assert.doesNotMatch(corpo, /serão apagados/);
      assert.match(corpo, /guardados e inacessíveis/);
    }
  });

  void it('sem nome a saudação é neutra, nos dois corpos', () => {
    for (const vazio of [null, undefined, '', '   ']) {
      const m = montar(false, vazio);
      assert.match(m.corpo, /^Oi\.\n/);
      assert.ok(m.corpoHtml.includes('>Oi.</h1>'));
    }
  });

  void it('o nome é texto de fora: escapado no HTML e sem criar linha no texto puro', () => {
    const m = montar(true, '<script>alert(1)</script>');
    assert.ok(!/<script/i.test(m.corpoHtml));
    assert.ok(m.corpoHtml.includes('>Oi, &lt;script&gt;alert(1)&lt;/script&gt;.</h1>'));
    const comInjecao = montar(true, 'Ana\r\nBcc: atacante@exemplo.test');
    assert.match(comInjecao.corpo, /^Oi, Ana\.\n/);
    assert.ok(!comInjecao.corpo.includes('Bcc:'));
  });

  void it('o HTML fica longe do corte do Gmail (102 KB)', () => {
    const bytes = Buffer.byteLength(montar(true, 'Marina').corpoHtml, 'utf8');
    assert.ok(bytes < 30_000, `o HTML tem ${String(bytes)} bytes`);
  });
});
