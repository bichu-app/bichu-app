import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PushNaoEnviadoError, type MensagemDePush, type ResultadoDoEnvio } from '../../ports/push-sender.js';
import type { Aparelho } from '../../domain/aparelho.js';
import type { MensagemParaAviso } from '../../../messaging/ports/aviso-de-mensagem.js';
import type { UserId } from '../../../../shared/types/brands.js';
import { criarAvisoDeMensagemPorPush } from './aviso-de-mensagem-por-push.js';

const DESTINATARIO = '018f3a2b-0000-7000-8000-0000000000d1' as UserId;
const REF = 'Qx7pZr3XmBvNs2TdLk9wAa';

function aviso(ajuste: Partial<MensagemParaAviso> = {}): MensagemParaAviso {
  return {
    destinatario: DESTINATARIO,
    nomeDoRemetente: 'Leandro',
    texto: 'Chego em 10 minutos.',
    temFoto: false,
    refDaConversa: REF,
    ...ajuste,
  };
}

function montar(respostas: Record<string, ResultadoDoEnvio | 'falha'>) {
  const enviados: MensagemDePush[] = [];
  const revogados: string[] = [];
  const donosListados: string[] = [];
  const entrega = criarAvisoDeMensagemPorPush({
    aparelhos: {
      listarDoDono: (dono) => {
        donosListados.push(dono);
        return Promise.resolve(Object.keys(respostas).map((id) => ({ id }) as unknown as Aparelho));
      },
      enderecoDeEnvio: (id) => Promise.resolve(id === 'sem-permissao' ? null : `token-${id}`),
    },
    push: {
      transporte: 'teste',
      enviar: (m) => {
        enviados.push(m);
        const r = respostas[m.token.replace('token-', '')];
        if (r === 'falha') {
          return Promise.reject(new PushNaoEnviadoError('transporte-indisponivel', true, 'teste'));
        }
        return Promise.resolve(r ?? 'aceito');
      },
    },
    revogarPorTokenRecusado: (t) => {
      revogados.push(t);
      return Promise.resolve(true);
    },
  });
  return { entrega, enviados, revogados, donosListados };
}

void describe('o push de mensagem nova, por aparelho', () => {
  void it('lista os aparelhos de QUEM RECEBE e manda a cada um o mesmo conteúdo', async () => {
    const { entrega, enviados, donosListados } = montar({ a: 'aceito', b: 'aceito' });
    const r = await entrega.avisar(aviso());
    assert.deepEqual(r, { aceitos: 2, falhos: 0, semAparelho: false });
    assert.deepEqual(donosListados, [DESTINATARIO]);
    assert.deepEqual(enviados.map((m) => m.token), ['token-a', 'token-b']);
    for (const m of enviados) {
      assert.equal(m.titulo, 'Leandro');
      assert.equal(m.corpo, 'Chego em 10 minutos.');
      assert.deepEqual(m.dados, { tipo: 'mensagemNova', ref: REF });
      assert.equal(m.chaveDeAgrupamento, `mensagemNova:${REF}`);
    }
  });

  void it('ISCA: aparelho sem permissão ou revogado (sem endereço) fica de fora, sem contar falha', async () => {
    const { entrega, enviados } = montar({ a: 'aceito', 'sem-permissao': 'aceito' });
    assert.deepEqual(await entrega.avisar(aviso()), { aceitos: 1, falhos: 0, semAparelho: false });
    assert.deepEqual(enviados.map((m) => m.token), ['token-a']);
  });

  void it('ISCA: token recusado pelo transporte é revogado e não conta como entregue', async () => {
    const { entrega, revogados } = montar({ a: 'aparelho-sumiu', b: 'aceito' });
    assert.deepEqual(await entrega.avisar(aviso()), { aceitos: 1, falhos: 0, semAparelho: false });
    assert.deepEqual(revogados, ['token-a']);
  });

  void it('ISCA: falha do FCM num aparelho não derruba os outros nem estoura', async () => {
    const { entrega, enviados } = montar({ a: 'falha', b: 'aceito' });
    assert.deepEqual(await entrega.avisar(aviso()), { aceitos: 1, falhos: 1, semAparelho: false });
    assert.equal(enviados.length, 2);
  });

  void it('conta sem aparelho: nada sai, e o desfecho diz isso', async () => {
    const { entrega, enviados } = montar({});
    assert.deepEqual(await entrega.avisar(aviso()), { aceitos: 0, falhos: 0, semAparelho: true });
    assert.equal(enviados.length, 0);
  });

  void it('texto com endereço sai com o corpo genérico, e não deixa de avisar', async () => {
    const { entrega, enviados } = montar({ a: 'aceito' });
    const r = await entrega.avisar(aviso({ texto: 'Moro na Avenida Paulista' }));
    assert.deepEqual(r, { aceitos: 1, falhos: 0, semAparelho: false });
    assert.equal(enviados[0]?.corpo, 'Enviou uma mensagem.');
  });

  void it('ISCA: nome com forma proibida barra o push inteiro antes de qualquer envio', async () => {
    const { entrega, enviados } = montar({ a: 'aceito' });
    const r = await entrega.avisar(aviso({ nomeDoRemetente: 'tutor@exemplo.com.br' }));
    assert.deepEqual(r, { aceitos: 0, falhos: 1, semAparelho: false });
    assert.equal(enviados.length, 0);
  });
});
