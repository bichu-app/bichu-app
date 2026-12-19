import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Mensagem } from '../../identity/ports/mailer.js';
import type { UserId } from '../../../shared/types/brands.js';
import type {
  AvisoAoTutorParaEntrega,
  ResultadoDoAvisoAoTutor,
} from '../ports/aviso-ao-tutor.js';
import {
  avisarTutorDoAchado,
  montarAvisoDoAchadoParaTutor,
  type DependenciasDoAvisoAoTutor,
} from './avisar-tutor-do-achado.js';

const TUTOR = '018f3a2b-0000-7000-8000-0000000000aa' as UserId;
const BASE = 'https://bichu.exemplo.invalido';

function bancada(opcoes: {
  aviso?: AvisoAoTutorParaEntrega | null;
  entrega?: ResultadoDoAvisoAoTutor;
  email?: string | undefined;
  mailFalha?: boolean;
}) {
  const avisados: AvisoAoTutorParaEntrega[] = [];
  const enviados: Mensagem[] = [];
  const deps: DependenciasDoAvisoAoTutor = {
    avisos: {
      avisoDoAchado: () =>
        Promise.resolve(
          opcoes.aviso === undefined
            ? {
                donoUserId: TUTOR,
                nomeDoPet: 'Thor',
                casoAberto: true,
                tokenPublicoDoCaso: 'st_caso',
              }
            : opcoes.aviso,
        ),
    },
    entrega: {
      avisar: (a) => {
        avisados.push(a);
        return Promise.resolve(
          opcoes.entrega ?? { aceitos: 1, falhos: 0, semAparelho: false },
        );
      },
    },
    mailer: {
      enviar: (m) => {
        if (opcoes.mailFalha === true) return Promise.reject(new Error('provedor fora do ar'));
        enviados.push(m);
        return Promise.resolve();
      },
    },
    contas: {
      emailVerificadoDe: () =>
        Promise.resolve('email' in opcoes ? opcoes.email : 'tutor@exemplo.invalido'),
    },
  };
  return { deps, avisados, enviados };
}

void describe('ISCA — o trabalho que avisa o tutor', () => {
  void it('push e e-mail saem na MESMA passagem, e o desfecho conta os dois', async () => {
    const { deps, avisados, enviados } = bancada({});

    const desfecho = await avisarTutorDoAchado(deps, 'aviso-1', BASE);

    assert.deepEqual(desfecho, {
      tipo: 'avisado',
      email: 'enviado',
      aceitos: 1,
      falhos: 0,
      semAparelho: false,
    });
    assert.equal(avisados.length, 1);
    assert.equal(
      enviados.length,
      1,
      'REPROVA: o e-mail deixou de sair quando o push foi aceito. `aceitos` e ' +
        'prova de que o provedor aceitou a mensagem, nao de que a pessoa leu.',
    );
  });

  void it('push barrado em TODO aparelho (o 403 de hml) nao impede o e-mail', async () => {
    const { deps, enviados } = bancada({
      entrega: { aceitos: 0, falhos: 2, semAparelho: false },
    });

    const desfecho = await avisarTutorDoAchado(deps, 'aviso-1', BASE);

    assert.equal(desfecho.tipo === 'avisado' && desfecho.email, 'enviado');
    assert.equal(
      enviados.length,
      1,
      'REPROVA: com o push falhando em todos os aparelhos, o tutor ficou sem ' +
        'nenhum canal. E exatamente o estado de hml hoje.',
    );
  });

  void it('tutor sem e-mail verificado: o desfecho diz, e nada e inventado', async () => {
    const { deps, enviados } = bancada({ email: undefined });

    const desfecho = await avisarTutorDoAchado(deps, 'aviso-1', BASE);

    assert.equal(desfecho.tipo === 'avisado' && desfecho.email, 'sem_endereco');
    assert.equal(enviados.length, 0);
  });

  void it('provedor de e-mail fora do ar nao derruba o trabalho: o push ja saiu', async () => {
    const { deps } = bancada({ mailFalha: true });

    const desfecho = await avisarTutorDoAchado(deps, 'aviso-1', BASE);

    assert.equal(desfecho.tipo === 'avisado' && desfecho.email, 'falhou');
  });

  void it('aviso que sumiu e DESFECHO e nao falha: nada e enviado e nada estoura', async () => {
    const { deps, avisados, enviados } = bancada({ aviso: null });

    assert.deepEqual(await avisarTutorDoAchado(deps, 'aviso-1', BASE), { tipo: 'sem_aviso' });
    assert.equal(avisados.length, 0);
    assert.equal(enviados.length, 0);
  });

  void it('o aviso entregue e o LIDO, e nao um montado aqui', async () => {
    const lido: AvisoAoTutorParaEntrega = {
      donoUserId: TUTOR,
      nomeDoPet: 'Nina',
      casoAberto: false,
      tokenPublicoDoCaso: null,
    };
    const { deps, avisados } = bancada({ aviso: lido });

    await avisarTutorDoAchado(deps, 'aviso-1', BASE);

    assert.deepEqual(avisados[0], lido);
  });
});

void describe('ISCA — o texto do e-mail de rede de seguranca', () => {
  void it('caso aberto: diz que alguem esta com o animal, e nomeia o pet', () => {
    const m = montarAvisoDoAchadoParaTutor('tutor@exemplo.invalido', {
      nomeDoPet: 'Thor',
      casoAberto: true,
    }, BASE);

    assert.equal(m.para, 'tutor@exemplo.invalido');
    assert.equal(m.assunto, 'Alguém está com Thor');
    assert.match(m.corpo, /encostar o celular na plaquinha de Thor/u);
    assert.match(m.corpo, /dentro do aplicativo/u);
    assert.ok(m.corpo.includes(BASE));
  });

  void it('sem caso aberto: o texto nao afirma que o animal foi achado', () => {
    const m = montarAvisoDoAchadoParaTutor('tutor@exemplo.invalido', {
      nomeDoPet: 'Nina',
      casoAberto: false,
    }, BASE);

    assert.equal(m.assunto, 'Alguém encostou o celular na plaquinha de Nina');
    assert.match(m.corpo, /deveria estar com você/u);
    assert.equal(
      /est[aá] com o animal/u.test(m.corpo),
      false,
      'REPROVA: o texto do pet sem caso aberto passou a afirmar um fato que ' +
        'o produto nao sabe. A plaquinha foi lida; nao ha aviso de posse.',
    );
  });

  void it('NEGATIVO: o e-mail nao leva nada do achador nem do lugar nem o token dele', () => {
    for (const casoAberto of [true, false]) {
      const m = montarAvisoDoAchadoParaTutor('tutor@exemplo.invalido', {
        nomeDoPet: 'Thor',
        casoAberto,
      }, BASE);
      const texto = `${m.assunto}\n${m.corpo}`;
      for (const [nome, regex] of [
        ['logradouro', /\b(?:rua|avenida|alameda|travessa|rodovia|estrada)\b/iu],
        ['CEP', /\b\d{5}-?\d{3}\b/u],
        ['coordenada', /-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/u],
        ['telefone', /\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}/u],
        ['UUID', /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/iu],
        ['link da conversa do achador', /\/c\//u],
      ] as const) {
        assert.equal(
          regex.test(texto),
          false,
          `REPROVA: o e-mail ao tutor passou a carregar ${nome}. O achador e ` +
            `visto dentro da conversa mediada, e so la; lugar nao e resolvido ` +
            `neste caminho.`,
        );
      }
    }
  });

  void it('a base da web entra sem barra dobrada, venha ela com barra ou sem', () => {
    const comBarra = montarAvisoDoAchadoParaTutor('t@e.invalido', { nomeDoPet: 'Thor', casoAberto: true }, `${BASE}/`);
    assert.equal(/\/\/$|invalido\/\//u.test(comBarra.corpo), false);
    assert.ok(comBarra.corpo.includes(BASE));
  });
});

void describe('o e-mail de rede de segurança no modelo do Bichu (19/12/2026)', () => {
  function montar(casoAberto: boolean, nomeDoPet = 'Thor', base = `${BASE}/`) {
    const m = montarAvisoDoAchadoParaTutor('tutor@exemplo.invalido', { nomeDoPet, casoAberto }, base);
    assert.ok(m.corpoHtml, 'o aviso do achado sempre leva HTML');
    return { ...m, corpoHtml: m.corpoHtml };
  }

  for (const casoAberto of [true, false]) {
    const modo = casoAberto ? 'caso aberto' : 'sem caso aberto';

    void it(`${modo}: o HTML diz o mesmo que o texto puro, e o botão abre o Bichu`, () => {
      const m = montar(casoAberto);
      const frases = m.corpoHtml
        .replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, ' ')
        .replace(/<title>[\s\S]*?<\/title>/, ' ')
        .replace(/<div style="display:none[\s\S]*?<\/div>/, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&#847;|&zwnj;|&nbsp;|&middot;/g, ' ')
        .split(/\s{2,}|\n/)
        .map((f) => f.trim())
        .filter((f) => f !== '');
      assert.ok(frases.length >= 5);
      const texto = `${m.corpo}\nAbrir o Bichu\nTermos de uso\nPrivacidade\nInstagram @bichu.app`;
      for (const frase of frases) assert.ok(texto.includes(frase), `o HTML diz "${frase}" e o texto puro não`);
      assert.ok(m.corpoHtml.includes(`href="${BASE}"`));
    });

    void it(`${modo}: NEGATIVO no HTML também: nada do achador, do lugar nem link de conversa`, () => {
      const m = montar(casoAberto);
      const visivel = m.corpoHtml.replace(/<[^>]*>/g, ' ');
      for (const regex of [
        /\b(?:rua|avenida|alameda|travessa|rodovia|estrada)\b/iu,
        /\b\d{5}-?\d{3}\b/u,
        /-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/u,
        /\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}/u,
        /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/iu,
      ]) {
        assert.equal(regex.test(visivel), false, String(regex));
      }
      const destinos = [...m.corpoHtml.matchAll(/(?:href|src)="([^"]*)"/g)].map((a) => a[1] ?? '');
      for (const destino of destinos) {
        assert.match(destino, /^https:\/\//);
        assert.ok(!destino.includes('/c/'), `o HTML levou link de conversa: ${destino}`);
        assert.ok(!destino.includes('token'), `o HTML levou token: ${destino}`);
        assert.ok(!destino.replace('https://', '').includes('//'), destino);
      }
    });

    void it(`${modo}: sem travessão nem meia-risca, e cabe no Gmail`, () => {
      const m = montar(casoAberto);
      for (const corpo of [m.assunto, m.corpo, m.corpoHtml]) assert.ok(!/[\u2014\u2013]/.test(corpo));
      assert.ok(m.corpo.endsWith('\nBichu · a rede dos pets'));
      assert.ok(Buffer.byteLength(m.corpoHtml, 'utf8') < 30_000);
    });
  }

  void it('texto acentuado e sem escanear, QR nem código: a plaquinha é só NFC', () => {
    for (const casoAberto of [true, false]) {
      const m = montar(casoAberto);
      const visivel = m.corpoHtml.replace(/<[^>]*>/g, ' ');
      for (const corpo of [m.assunto, m.corpo, visivel]) {
        assert.doesNotMatch(corpo, /escane|\bQR\b|c[oó]digo/iu);
        assert.doesNotMatch(corpo, /\b(?:Alguem|voce|Voce|endereco|tambem|notificacao|nao)\b/u);
        assert.doesNotMatch(corpo, /\besta com\b/u);
      }
      assert.match(m.corpo, /encostar o celular na plaquinha/u);
      assert.ok(m.corpo.includes('não pode depender de uma notificação sozinha.'));
    }
  });

  void it('o nome do pet é texto de fora: escapado no HTML, no título e no corpo', () => {
    const m = montar(true, '<img src=x onerror=alert(1)>');
    assert.ok(!m.corpoHtml.includes('<img src=x'));
    assert.ok(m.corpoHtml.includes('&lt;img src=x onerror=alert(1)&gt;'));
    assert.ok(m.corpoHtml.includes('<title>Alguém está com &lt;img'));
  });
});
