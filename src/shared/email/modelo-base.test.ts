import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import {
  CORES_DO_EMAIL,
  FONTE_DE_TEXTO,
  FONTE_DE_TITULO,
  LARGURA_MAXIMA,
  MARCA_DO_EMAIL,
  MEDIDAS_DO_EMAIL,
  PARES_DE_CONTRASTE,
  PILHA_DE_SISTEMA,
  TOKEN_DE_CADA_COR,
  TOKEN_DE_CADA_MEDIDA,
  avisoDoEmail,
  botaoDoEmail,
  conferirEnderecoDeLink,
  enderecoPorExtensoDoEmail,
  escaparHtml,
  html,
  juntar,
  montarEmailBase,
  nomeParaSaudacao,
  paragrafoDoEmail,
  tituloDoEmail,
} from './modelo-base.js';

type No = Record<string, unknown>;

function lerDoRepositorio(caminho: string): Buffer {
  try {
    return readFileSync(resolve(process.cwd(), caminho));
  } catch {
    throw new Error(
      `não foi possível ler ${caminho} a partir de ${process.cwd()}. Este teste roda da raiz do repositório.`,
    );
  }
}

const TOKENS = JSON.parse(lerDoRepositorio('design/tokens.json').toString('utf8')) as No;

/** O `$value` do token no caminho pontuado. */
function valorDoToken(caminho: string): unknown {
  let no: unknown = TOKENS;
  for (const parte of caminho.split('.')) {
    assert.ok(typeof no === 'object' && no !== null && parte in no, `design/tokens.json não tem ${caminho}`);
    no = (no as No)[parte];
  }
  assert.ok(typeof no === 'object' && no !== null && '$value' in no, `${caminho} não é um token`);
  return (no as No)['$value'];
}

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contraste(a: string, b: string): number {
  const [clara, escura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return ((clara ?? 0) + 0.05) / ((escura ?? 0) + 0.05);
}

const EXEMPLO = {
  baseDoSite: 'https://hml.bichu.app',
  assunto: 'Assunto de exemplo',
  preheader: 'A linha da caixa de entrada.',
  miolo: juntar([
    tituloDoEmail('Oi.'),
    paragrafoDoEmail('Um parágrafo.'),
    botaoDoEmail('Abrir', 'https://hml.bichu.app/destino?a=1&b=2'),
    enderecoPorExtensoDoEmail('https://hml.bichu.app/destino?a=1&b=2'),
    avisoDoEmail('Título do aviso', 'Texto do aviso.'),
  ]),
  rodape: ['Linha um do rodapé.', 'Linha dois.'],
};

void describe('as cores e as medidas do e-mail saem de design/tokens.json', () => {
  for (const [nome, literal] of Object.entries(CORES_DO_EMAIL)) {
    const token = TOKEN_DE_CADA_COR[nome as keyof typeof CORES_DO_EMAIL];
    void it(`cor ${nome} é ${token}`, () => {
      assert.equal(
        literal,
        valorDoToken(token),
        `o literal de ${nome} divergiu de ${token}: cliente de e-mail não lê variável de CSS, ` +
          'então a cor é escrita aqui, e este caso é o que a mantém igual à do design system.',
      );
    });
  }

  for (const [nome, px] of Object.entries(MEDIDAS_DO_EMAIL)) {
    const token = TOKEN_DE_CADA_MEDIDA[nome as keyof typeof MEDIDAS_DO_EMAIL];
    void it(`medida ${nome} é ${token}`, () => {
      assert.deepEqual(valorDoToken(token), { value: px, unit: 'px' });
    });
  }

  void it('a pilha de fontes termina na pilha de sistema do design system', () => {
    const sistema = (valorDoToken('font.family.sistema') as string[])
      .map((f) => (f.includes(' ') ? `'${f}'` : f))
      .join(', ');
    assert.equal(PILHA_DE_SISTEMA, sistema);
    const [marca] = valorDoToken('font.family.marca') as string[];
    const [interface_] = valorDoToken('font.family.interface') as string[];
    assert.equal(FONTE_DE_TITULO, `'${String(marca)}', ${sistema}`);
    assert.equal(FONTE_DE_TEXTO, `${String(interface_)}, ${sistema}`);
  });

  void it('nenhuma cor aparece no HTML fora das declaradas', () => {
    const declaradas = new Set<string>(Object.values(CORES_DO_EMAIL));
    const usadas = montarEmailBase(EXEMPLO).match(/#[0-9A-Fa-f]{6}\b/g) ?? [];
    assert.ok(usadas.length > 0);
    assert.deepEqual(
      [...new Set(usadas)].filter((cor) => !declaradas.has(cor)),
      [],
    );
  });

  for (const [texto, fundo] of PARES_DE_CONTRASTE) {
    void it(`contraste AA: ${texto} sobre ${fundo}`, () => {
      const razao = contraste(CORES_DO_EMAIL[texto], CORES_DO_EMAIL[fundo]);
      assert.ok(razao >= 4.5, `${texto} sobre ${fundo} dá ${razao.toFixed(2)}:1, abaixo de 4,5:1`);
    });
  }
});

void describe('escape: o texto de fora nunca vira marcação', () => {
  void it('escaparHtml troca os cinco caracteres com significado', () => {
    assert.equal(escaparHtml(`<a href="x" title='y'>&</a>`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });

  void it('o gabarito escapa toda interpolação e respeita o que já é seguro', () => {
    const dentro = html`<b>${'1 < 2'}</b>`;
    assert.equal(html`<p>${'<script>'}${dentro}</p>`.html, '<p>&lt;script&gt;<b>1 &lt; 2</b></p>');
  });

  void it('as peças escapam o texto que recebem', () => {
    for (const peca of [
      tituloDoEmail('<img src=x>'),
      paragrafoDoEmail('<img src=x>'),
      avisoDoEmail('<img src=x>', '<img src=x>'),
      botaoDoEmail('<img src=x>', 'https://bichu.app/'),
    ]) {
      assert.ok(!peca.html.includes('<img'), peca.html);
      assert.ok(peca.html.includes('&lt;img src=x&gt;'));
    }
  });

  void it('o `&` do endereço é escapado no atributo e no texto', () => {
    const peca = enderecoPorExtensoDoEmail('https://bichu.app/x?a=1&b=2');
    assert.ok(peca.html.includes('href="https://bichu.app/x?a=1&amp;b=2"'));
    assert.ok(!peca.html.includes('a=1&b=2'));
  });

  void it('endereço que não é http nem https é recusado', () => {
    assert.throws(() => conferirEnderecoDeLink('javascript:alert(1)'), /esquema recusado/);
    assert.throws(() => conferirEnderecoDeLink('data:text/html,x'), /esquema recusado/);
    assert.throws(() => conferirEnderecoDeLink('/caminho-relativo'), /URL absoluta/);
    assert.throws(() => botaoDoEmail('Abrir', 'javascript:alert(1)'), /esquema recusado/);
    assert.equal(conferirEnderecoDeLink('https://bichu.app/x'), 'https://bichu.app/x');
  });
});

void describe('nomeParaSaudacao', () => {
  void it('fica com o primeiro termo, como a conversa mediada', () => {
    assert.equal(nomeParaSaudacao('Marina Souza'), 'Marina');
    assert.equal(nomeParaSaudacao('  Léo  '), 'Léo');
    assert.equal(nomeParaSaudacao('Maria Clara Souza'), 'Maria');
  });

  void it('sem nome devolve null, para a saudação neutra', () => {
    for (const vazio of [null, undefined, '', '   ', '\n\t']) {
      assert.equal(nomeParaSaudacao(vazio), null);
    }
  });

  void it('corta em 40 caracteres sem partir um emoji ao meio', () => {
    assert.equal(nomeParaSaudacao('A'.repeat(200)), 'A'.repeat(40));
    const comEmoji = nomeParaSaudacao('🐶'.repeat(60));
    assert.equal(comEmoji, '🐶'.repeat(40));
  });

  void it('quebra de linha e caractere de controle não passam', () => {
    assert.equal(nomeParaSaudacao('Ana\r\nBcc: x@y.test'), 'Ana');
    assert.equal(nomeParaSaudacao('Ana Maria'), 'Ana');
    assert.equal(nomeParaSaudacao('\u0000\u0007Ana'), 'Ana');
  });
});

void describe('montarEmailBase: as regras de cliente de e-mail', () => {
  const documento = montarEmailBase(EXEMPLO);

  void it('a imagem tem endereço absoluto no site do ambiente, alt, largura e altura', () => {
    const imagens = documento.match(/<img\b[^>]*>/g) ?? [];
    assert.equal(imagens.length, 1);
    const [img] = imagens;
    assert.ok(img);
    assert.match(img, /src="https:\/\/hml\.bichu\.app\/email\/bichu-logo\.png"/);
    assert.match(img, / alt="Bichu"/);
    assert.match(img, new RegExp(` width="${String(MARCA_DO_EMAIL.largura)}"`));
    assert.match(img, new RegExp(` height="${String(MARCA_DO_EMAIL.altura)}"`));
    assert.ok(!documento.includes('/_astro/'), 'caminho com hash do build do site não é estável');

    const emProducao = montarEmailBase({ ...EXEMPLO, baseDoSite: 'https://bichu.app/' });
    assert.ok(emProducao.includes('src="https://bichu.app/email/bichu-logo.png"'));
  });

  void it('o arquivo da marca existe no site, é PNG e tem o dobro da medida exibida', () => {
    const png = lerDoRepositorio(`web/public${MARCA_DO_EMAIL.caminho}`);
    assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG');
    assert.equal(png.readUInt32BE(16), MARCA_DO_EMAIL.largura * 2);
    assert.equal(png.readUInt32BE(20), MARCA_DO_EMAIL.altura * 2);
  });

  void it('layout em tabela, CSS em linha e nada que o cliente de e-mail descarta', () => {
    assert.ok(!/<style\b|<script\b|<link\b|<svg\b|<form\b/i.test(documento));
    assert.ok(!/var\(--/.test(documento), 'cliente de e-mail não lê variável de CSS');
    const tabelas = documento.match(/<table\b[^>]*>/g) ?? [];
    assert.ok(tabelas.length >= 3);
    for (const tabela of tabelas) assert.match(tabela, /role="presentation"/);
    assert.match(documento, new RegExp(`max-width:${String(LARGURA_MAXIMA)}px`));
    assert.equal(LARGURA_MAXIMA, 600);
    assert.match(documento, /<html lang="pt-BR"/);
  });

  void it('o botão tem a versão do Outlook e a dos outros, com o mesmo destino', () => {
    assert.match(documento, /<!--\[if mso\]>\s*<v:roundrect[^>]*href="https:\/\/hml\.bichu\.app\/destino\?a=1&amp;b=2"/);
    assert.match(documento, /<!--\[if !mso\]><!-- -->\s*<a href="https:\/\/hml\.bichu\.app\/destino\?a=1&amp;b=2"/);
  });

  void it('o preheader vem escondido, antes de qualquer conteúdo', () => {
    const onde = documento.indexOf('A linha da caixa de entrada.');
    assert.ok(onde > 0 && onde < documento.indexOf('<table'));
    assert.match(documento, /<div style="display:none;[^"]*">A linha da caixa de entrada\./);
  });

  void it('assunto e rodapé são escapados', () => {
    const d = montarEmailBase({ ...EXEMPLO, assunto: 'a <b> & c', rodape: ['x <y>'] });
    assert.ok(d.includes('<title>a &lt;b&gt; &amp; c</title>'));
    assert.ok(d.includes('x &lt;y&gt;'));
  });

  void it('declara o esquema claro, para o cliente não inverter as cores por conta própria', () => {
    assert.match(documento, /<meta name="color-scheme" content="light">/);
  });
});
