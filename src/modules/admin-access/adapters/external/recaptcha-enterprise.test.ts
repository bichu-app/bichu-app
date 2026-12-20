import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { captchaNaoConfigurado } from '../../ports/verificador-de-captcha.js';
import { criarVerificadorDeCaptcha, type Buscar } from './recaptcha-enterprise.js';

const METADADOS_EXATO =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';

const CONFIG = { transporte: 'recaptcha_enterprise', siteKey: 'chave-publica', projeto: 'projeto-x' };

function buscarQueResponde(avaliacao: unknown, status = 200): { buscar: Buscar; corpos: unknown[] } {
  const corpos: unknown[] = [];
  const buscar = ((url: string, init?: { body?: string }) => {
    if (url === METADADOS_EXATO) {
      return Promise.resolve(new Response(JSON.stringify({ access_token: 't', expires_in: 3600 })));
    }
    if (url.includes('metadata.google.internal')) return Promise.resolve(new Response('', { status: 404 }));
    corpos.push(init?.body === undefined ? undefined : JSON.parse(init.body));
    return Promise.resolve(new Response(JSON.stringify(avaliacao), { status }));
  }) as unknown as Buscar;
  return { buscar, corpos };
}

void describe('reCAPTCHA Enterprise do login administrativo (D41)', () => {
  void it('sem configuracao, o verificador recusa sempre', () => {
    assert.equal(criarVerificadorDeCaptcha({ ...CONFIG, transporte: undefined }), captchaNaoConfigurado);
    assert.equal(criarVerificadorDeCaptcha({ ...CONFIG, siteKey: undefined }), captchaNaoConfigurado);
  });

  void it('token valido da acao certa devolve a nota, e a avaliacao pede a acao esperada', async () => {
    const { buscar, corpos } = buscarQueResponde({
      tokenProperties: { valid: true, action: 'admin_login' },
      riskAnalysis: { score: 0.9 },
    });
    assert.equal(await criarVerificadorDeCaptcha(CONFIG, buscar).avaliar('tok', 'admin_login'), 0.9);
    assert.deepEqual(corpos, [{ event: { token: 'tok', siteKey: 'chave-publica', expectedAction: 'admin_login' } }]);
  });

  void it('token invalido, de outra acao, resposta de erro ou token ausente: nao ha nota', async () => {
    const casos: [unknown, number][] = [
      [{ tokenProperties: { valid: false, action: 'admin_login' }, riskAnalysis: { score: 0.9 } }, 200],
      [{ tokenProperties: { valid: true, action: 'login' }, riskAnalysis: { score: 0.9 } }, 200],
      [{}, 500],
    ];
    for (const [avaliacao, status] of casos) {
      const { buscar } = buscarQueResponde(avaliacao, status);
      assert.equal(await criarVerificadorDeCaptcha(CONFIG, buscar).avaliar('tok', 'admin_login'), undefined);
    }
    const { buscar } = buscarQueResponde({});
    assert.equal(await criarVerificadorDeCaptcha(CONFIG, buscar).avaliar(undefined, 'admin_login'), undefined);
  });

  void it('com host esperado (formularios do site): so o token colhido NAQUELE host tem nota', async () => {
    const avaliacao = (hostname: string) => ({
      tokenProperties: { valid: true, action: 'site_contact', hostname },
      riskAnalysis: { score: 0.9 },
    });
    const noSite = buscarQueResponde(avaliacao('bichu.app'));
    assert.equal(
      await criarVerificadorDeCaptcha(CONFIG, noSite.buscar).avaliar('tok', 'site_contact', 'bichu.app'),
      0.9,
    );
    for (const outro of ['admin.bichu.app', 'hml.bichu.app', 'bichu.app.exemplo.invalid', '']) {
      const { buscar } = buscarQueResponde(avaliacao(outro));
      assert.equal(
        await criarVerificadorDeCaptcha(CONFIG, buscar).avaliar('tok', 'site_contact', 'bichu.app'),
        undefined,
        `REPROVA: token colhido em '${outro}' valeu no formulario de bichu.app`,
      );
    }
    const semHost = buscarQueResponde({ tokenProperties: { valid: true, action: 'site_contact' }, riskAnalysis: { score: 0.9 } });
    assert.equal(
      await criarVerificadorDeCaptcha(CONFIG, semHost.buscar).avaliar('tok', 'site_contact', 'bichu.app'),
      undefined,
      'REPROVA: avaliacao sem `hostname` valeu como se fosse do site',
    );
  });

  void it('CONTRAPESO: sem host esperado (login do painel), o host nao e conferido, como antes', async () => {
    const { buscar } = buscarQueResponde({
      tokenProperties: { valid: true, action: 'admin_login', hostname: 'qualquer.exemplo.invalid' },
      riskAnalysis: { score: 0.9 },
    });
    assert.equal(await criarVerificadorDeCaptcha(CONFIG, buscar).avaliar('tok', 'admin_login'), 0.9);
  });
});
