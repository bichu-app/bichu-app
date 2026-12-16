/// A RELEITURA DO CADASTRO: o app volta a perguntar `GET /v1/me` e repoe o
/// usuario da sessao.
///
/// ---------------------------------------------------------------------------
/// POR QUE ELA EXISTE
/// ---------------------------------------------------------------------------
/// Reclamacao do cliente em 16/12/2026: ele confirma o e-mail pelo navegador e
/// o app continua mostrando o aviso de que falta confirmar.
///
/// O servidor gravava certo (`email_verified_at`); **o app e que nunca
/// relia**. `Usuario.emailVerificado` vem de `json['email_verified']`, fica
/// guardado no chaveiro por `DepositoNoChaveiro.gravar`, e so mudava por
/// `ControladorDeSessao.atualizarUsuario` -- que tinha exatamente dois
/// chamadores, os dois logo depois de um `PATCH /me` (a tela de dados pessoais
/// e a lista da regiao). Na retomada do app rodavam a fila, as nao lidas e os
/// avisos, e nenhuma delas pergunta `/me`. Resultado: so um login novo limpava
/// o aviso.
///
/// ---------------------------------------------------------------------------
/// A REGRA DA ECONOMIA, e por que ela e ESTA
/// ---------------------------------------------------------------------------
/// **Nao se pergunta a cada retomada.** Uma pergunta por volta ao primeiro
/// plano sairia a vida inteira da conta para responder uma coisa que nao muda
/// mais: `email_verified` e uma porta de mao unica, e depois de confirmado nao
/// existe caminho no produto que o desfaca.
///
/// Entao a regra e: **pergunta-se enquanto o aviso de cadastro incompleto
/// tiver como aparecer, e nunca depois disso**. Em codigo, e
/// [Usuario.faltaConfirmarOEmail], que e a primeira linha de `decidirAviso`
/// nomeada -- as duas sao a MESMA expressao de proposito. Enquanto forem,
/// nao existe estado em que o aviso aparece e o app nunca pergunta, que e
/// justamente o defeito de hoje.
///
/// O desfecho em numeros, para uma conta que confirmou: **a pergunta sai no
/// primeiro arranque depois da confirmacao, repoe a sessao, e a proxima
/// retomada ja nao pergunta nada** -- porque `faltaConfirmarOEmail` passou a
/// ser falso no que acabou de ser gravado. Para quem nunca confirma, ela sai
/// uma vez por retomada, que e o preco de o aviso estar na tela de qualquer
/// jeito.
///
/// **Nao ha pergunta para quem esta deslogado**, e nao por economia: sem
/// sessao nao ha usuario de quem perguntar, e `/me` sem token so devolveria
/// 401.
library;

import '../api/me_api.dart';
import '../api/modelos.dart';
import 'controlador_de_sessao.dart';

/// Pergunta `/me` e repoe o usuario da sessao, **so quando vale perguntar**.
class ReleituraDoCadastro {
  const ReleituraDoCadastro({required this.sessao, required this.me});

  final ControladorDeSessao sessao;
  final MeApi me;

  /// **VALE PERGUNTAR?** Ver a prosa do topo: a regra e a mesma do aviso.
  ///
  /// Estatica e pura para poder ser medida sem rede e sem arvore de widget, e
  /// para quem for mexer nela poder ler a regra inteira num lugar so.
  static bool valeReler(Usuario? usuario) =>
      usuario != null && usuario.faltaConfirmarOEmail;

  /// Pergunta, repoe e pronto. **Nunca lanca.**
  ///
  /// Ela roda no arranque e na retomada, ao lado da fila e dos contadores, e
  /// todos eles engolem a propria falha pela mesma razao: uma retomada sem
  /// sinal nao pode derrubar o app, e a proxima retomada tenta de novo. O
  /// custo de nao ter conseguido e o aviso continuar na tela mais um ciclo,
  /// que e exatamente onde ele ja estava.
  Future<void> reler() async {
    if (!valeReler(sessao.usuario)) return;
    try {
      if (await sessao.tokenValido() == null) return;
      final dados = await me.meusDados();
      await sessao.atualizarUsuario(dados.usuario);
    } on Object {
      return;
    }
  }
}
