/**
 * O AVISO DE RECADO POR E-MAIL, com o `Mailer` em duble.
 *
 * O adaptador e pequeno e tem UMA promessa que importa: ele e melhor-esforco.
 * O recado ja esta gravado quando o aviso roda, entao a queda do provedor nao
 * pode virar erro para quem preencheu o formulario. O caso que trava isso e o
 * do provedor fora do ar: `avisar` tem de RESOLVER, e a falha tem de ficar
 * registrada, porque aviso que some calado e fila que ninguem sabe que encheu.
 *
 * Os enderecos e os textos sao ficticios.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Mailer, Mensagem } from '../../../identity/ports/mailer.js';
import { criarAvisoDeRecadoPorEmail } from './aviso-de-recado-por-email.js';

const CAIXA_DA_EQUIPE = 'equipe@exemplo.invalid';

function bancada(enviar?: Mailer['enviar']) {
  const enviadas: Mensagem[] = [];
  const ocorrencias: { dados: Record<string, unknown>; mensagem: string }[] = [];
  const mailer: Mailer = {
    enviar:
      enviar ??
      ((mensagem) => {
        enviadas.push(mensagem);
        return Promise.resolve();
      }),
  };
  const aviso = criarAvisoDeRecadoPorEmail({
    mailer,
    para: CAIXA_DA_EQUIPE,
    registrarOcorrencia: (dados, mensagem) => {
      ocorrencias.push({ dados, mensagem });
    },
  });
  return { aviso, enviadas, ocorrencias };
}

void describe('o aviso de recado do site por e-mail', () => {
  void it('manda UMA mensagem para a caixa configurada, e nao para quem preencheu', async () => {
    const { aviso, enviadas, ocorrencias } = bancada();

    await aviso.avisar({
      assunto: 'Novo contato: Outro assunto',
      linhas: ['Nome: Pessoa de Teste', 'E-mail para responder: pessoa@exemplo.invalid'],
    });

    assert.equal(enviadas.length, 1);
    assert.equal(
      enviadas[0]?.para,
      CAIXA_DA_EQUIPE,
      'REPROVA: o aviso foi para outro endereco. O destinatario e a caixa da equipe; ' +
        'o e-mail de quem preencheu vai no CORPO e nunca no destinatario.',
    );
    assert.equal(ocorrencias.length, 0, 'REPROVA: envio que deu certo registrou ocorrencia.');
  });

  void it('o assunto leva a marca do site na frente do assunto recebido', async () => {
    const { aviso, enviadas } = bancada();

    await aviso.avisar({ assunto: 'Novo contato: Achei um pet', linhas: ['linha'] });

    assert.equal(enviadas[0]?.assunto, '[Bichu site] Novo contato: Achei um pet');
  });

  void it('o corpo e uma linha por linha, na ordem, seguido do caminho ate a fila', async () => {
    const { aviso, enviadas } = bancada();

    await aviso.avisar({
      assunto: 'qualquer',
      linhas: ['Motivo: Outro assunto', 'Nome: Pessoa de Teste', '', 'Texto do recado.'],
    });

    assert.equal(
      enviadas[0]?.corpo,
      'Motivo: Outro assunto\nNome: Pessoa de Teste\n\nTexto do recado.\n\n' +
        'Veja e responda em "Recados do site", no painel do Bichu.',
      'REPROVA: o corpo nao e o que o servico montou. A linha vazia separa o ' +
        'cabecalho do texto de quem escreveu, e o rodape diz onde responder.',
    );
  });

  void it('PROVEDOR FORA DO AR: `avisar` resolve, e a falha fica registrada', async () => {
    const { aviso, ocorrencias } = bancada(() => Promise.reject(new Error('provedor fora do ar')));

    await assert.doesNotReject(
      aviso.avisar({ assunto: 'Novo contato: Outro assunto', linhas: ['linha'] }),
      'REPROVA: a falha do provedor subiu. O recado ja esta gravado quando o aviso ' +
        'roda; relancar aqui devolve erro a quem preencheu um formulario que DEU ' +
        'certo, e a pessoa manda de novo.',
    );

    assert.equal(
      ocorrencias.length,
      1,
      'REPROVA: a falha foi engolida sem registro. Aviso que some calado deixa a ' +
        'fila enchendo sem ninguem saber que o e-mail parou.',
    );
    assert.equal(ocorrencias[0]?.dados['evento'], 'site_form.notice_failed');
    assert.equal(ocorrencias[0]?.dados['err'], 'Error: provedor fora do ar');
  });

  void it('a ocorrencia NAO carrega o conteudo do recado', async () => {
    const { aviso, ocorrencias } = bancada(() => Promise.reject(new Error('provedor fora do ar')));

    await aviso.avisar({
      assunto: 'Novo contato: Outro assunto',
      linhas: ['E-mail para responder: pessoa@exemplo.invalid', 'Texto reservado do recado.'],
    });

    const registrado = JSON.stringify(ocorrencias);
    assert.ok(
      !registrado.includes('pessoa@exemplo.invalid') && !registrado.includes('Texto reservado'),
      'REPROVA: o registro de falha levou o e-mail ou o texto de quem escreveu para o ' +
        'log. O log guarda que o aviso nao saiu, e nao o que a pessoa escreveu.',
    );
    assert.deepEqual(Object.keys(ocorrencias[0]?.dados ?? {}).sort(), ['err', 'evento']);
  });
});
