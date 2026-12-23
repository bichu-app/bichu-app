import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CORPO_DA_MENSAGEM_RETIDO,
  CORPO_DA_MENSAGEM_SO_FOTO,
  TETO_DO_CORPO_DA_MENSAGEM,
  VazamentoNoPushError,
  montarAvisoDeMensagemNova,
  type AvisoDeMensagemNova,
} from './conteudo-do-push.js';

const REF = 'Qx7pZr3XmBvNs2TdLk9wAa';

function aviso(ajuste: Partial<AvisoDeMensagemNova> = {}): AvisoDeMensagemNova {
  return {
    nomeDoRemetente: 'Josiane',
    texto: 'Oi! Vi a foto do Thor, ele está bem?',
    temFoto: false,
    refDaConversa: REF,
    ...ajuste,
  };
}

void describe('o push de mensagem nova (pedido de 23/12/2026)', () => {
  void it('título é quem enviou, corpo é o texto, e o toque leva a referência opaca', () => {
    const { conteudo, textoRetido } = montarAvisoDeMensagemNova(aviso());
    assert.equal(textoRetido, false);
    assert.equal(conteudo.titulo, 'Josiane');
    assert.equal(conteudo.corpo, 'Oi! Vi a foto do Thor, ele está bem?');
    assert.deepEqual(conteudo.dados, { tipo: 'mensagemNova', ref: REF });
  });

  void it('agrupa por conversa: a chave é a referência, e a mesma conversa dá a mesma chave', () => {
    const a = montarAvisoDeMensagemNova(aviso({ texto: 'primeira' })).conteudo;
    const b = montarAvisoDeMensagemNova(aviso({ texto: 'segunda' })).conteudo;
    assert.equal(a.chaveDeAgrupamento, `mensagemNova:${REF}`);
    assert.equal(a.chaveDeAgrupamento, b.chaveDeAgrupamento);
    const outra = montarAvisoDeMensagemNova(aviso({ refDaConversa: 'OutraConversaAbcdefgh1' }));
    assert.notEqual(outra.conteudo.chaveDeAgrupamento, a.chaveDeAgrupamento);
  });

  void it('prioridade alta e validade de 24 h: conversa que espera um dia já perdeu o sentido', () => {
    const { conteudo } = montarAvisoDeMensagemNova(aviso());
    assert.equal(conteudo.prioridade, 'alta');
    assert.equal(conteudo.validadeEmSegundos, 24 * 60 * 60);
  });

  void it(`texto longo é cortado em ${String(TETO_DO_CORPO_DA_MENSAGEM)} caracteres, com reticências`, () => {
    const longo = 'a'.repeat(250);
    const { conteudo } = montarAvisoDeMensagemNova(aviso({ texto: longo }));
    assert.equal(Array.from(conteudo.corpo).length, TETO_DO_CORPO_DA_MENSAGEM);
    assert.ok(conteudo.corpo.endsWith('…'), conteudo.corpo);
  });

  void it('texto de exatamente 100 caracteres sai inteiro, sem reticências', () => {
    const exato = 'b'.repeat(TETO_DO_CORPO_DA_MENSAGEM);
    assert.equal(montarAvisoDeMensagemNova(aviso({ texto: exato })).conteudo.corpo, exato);
  });

  void it('o corte não parte emoji ao meio', () => {
    const comEmoji = `${'c'.repeat(98)}🐶🐶🐶`;
    const { corpo } = montarAvisoDeMensagemNova(aviso({ texto: comEmoji })).conteudo;
    assert.equal(corpo, `${'c'.repeat(98)}🐶…`);
    assert.doesNotMatch(corpo, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u);
  });

  void it('quebras de linha viram espaço: a tela bloqueada mostra uma linha', () => {
    const { corpo } = montarAvisoDeMensagemNova(aviso({ texto: '  oi\n\ntudo   bem?  ' })).conteudo;
    assert.equal(corpo, 'oi tudo bem?');
  });

  void it('mensagem só com foto diz que é foto', () => {
    const { conteudo } = montarAvisoDeMensagemNova(aviso({ texto: '   ', temFoto: true }));
    assert.equal(conteudo.corpo, CORPO_DA_MENSAGEM_SO_FOTO);
  });

  void it('foto com legenda mostra a legenda', () => {
    const { conteudo } = montarAvisoDeMensagemNova(aviso({ texto: 'Olha ele aqui', temFoto: true }));
    assert.equal(conteudo.corpo, 'Olha ele aqui');
  });

  void it('ISCA: texto com forma de endereço não vai para a tela bloqueada, mas o push sai', () => {
    const { conteudo, textoRetido } = montarAvisoDeMensagemNova(
      aviso({ texto: 'Estou na Rua Harmonia esperando' }),
    );
    assert.equal(textoRetido, true);
    assert.equal(conteudo.corpo, CORPO_DA_MENSAGEM_RETIDO);
    assert.equal(conteudo.titulo, 'Josiane');
    assert.deepEqual(conteudo.dados, { tipo: 'mensagemNova', ref: REF });
  });

  void it('ISCA: CEP no texto também cai no corpo genérico', () => {
    const { conteudo } = montarAvisoDeMensagemNova(aviso({ texto: 'meu cep é 01310-100' }));
    assert.equal(conteudo.corpo, CORPO_DA_MENSAGEM_RETIDO);
  });

  void it('ISCA: referência com forma de UUID não sai, nem com o corpo genérico', () => {
    assert.throws(
      () => montarAvisoDeMensagemNova(aviso({ refDaConversa: '018f7c1e-7a2b-7c3d-9e4f-2b1a0c9d8e7f' })),
      (erro: unknown) => erro instanceof VazamentoNoPushError,
    );
  });

  void it('nenhum campo leva id de conversa: só `tipo` e `ref`', () => {
    const { conteudo } = montarAvisoDeMensagemNova(aviso());
    assert.deepEqual(Object.keys(conteudo.dados).sort(), ['ref', 'tipo']);
  });
});
