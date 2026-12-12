import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import '../escopo.dart';
import 'analitica.dart';

/// A costura entre a arvore de widgets e a [Analitica]: o `screen_view` do
/// roteador e os dois registros que nascem dentro de um widget (erro exibido e
/// validacao de campo). Mantida FORA de `analitica.dart` para que o modelo
/// puro nao dependa de `go_router` nem do `Escopo`.

/// Liga o `screen_view` ao roteador: observa a localizacao e, a cada troca,
/// manda a tela vista -- inclusive a troca entre as cinco abas da barra, que o
/// `StatefulShellRoute` NAO emite como `push` e que um `NavigatorObserver`
/// sozinho perderia. Deduplica telas iguais em sequencia e dispara a inicial.
void ligarTelaVista(GoRouter roteador, Analitica analitica) {
  final provedor = roteador.routeInformationProvider;
  String? ultima;

  void aoMudar() {
    final nome = nomeDaTela(provedor.value.uri);
    if (nome == ultima) return;
    ultima = nome;
    analitica.telaVista(nome);
  }

  provedor.addListener(aoMudar);
  aoMudar();
}

/// O `screen_name` normalizado da tela em que [context] esta, ou `''` quando
/// nao ha roteador (teste de widget isolado). Nunca lanca, **e nunca sobe a
/// arvore em laco**.
///
/// Le a MESMA fonte que [ligarTelaVista] observa -- a localizacao atual do
/// roteador --, entao o nome que sai daqui e o do `screen_view` da tela em que
/// a pessoa esta. Sao duas leituras de custo fixo: o `InheritedGoRouter` mais
/// proximo e o valor do provedor.
///
/// **Por que NAO `GoRouterState.of(context)`** (era isso ate 12/12/2026, e
/// travou o app): no go_router 17.5.0 ele e um `while (true)` que troca o
/// contexto pelo do `Navigator.maybeOf(context)` enquanto a rota nao resolve,
/// e `Navigator.maybeOf` devolve o PROPRIO navegador quando o contexto ja e o
/// dele. Sob o navegador de um ramo da casca (`StatefulShellRoute`), qualquer
/// rota que nao seja `Page` -- folha (`showModalBottomSheet`), menu, rota
/// empurrada com `Navigator.push` -- leva a subida ate o navegador do ramo; a
/// rota acima dele e a `Page` da casca, que mora no registro do navegador
/// RAIZ e nao no do ramo, que e o mais proximo; nao resolve, e o contexto nao
/// sobe mais. O laco e sincrono e nao lanca: o `try` abaixo nao o
/// interromperia. Um campo com erro numa folha aberta de uma das cinco abas
/// congelava a tela. `test/analytics/nome_da_tela_atual_test.dart` prova a
/// forma da arvore e cobra que esta funcao nao volte a depender dele.
String nomeDaTelaAtual(BuildContext context) {
  try {
    final roteador = GoRouter.maybeOf(context);
    if (roteador == null) return '';
    return nomeDaTela(roteador.routeInformationProvider.value.uri);
  } on Object {
    return '';
  }
}

/// Registra que uma mensagem de VALIDACAO de [campo] foi exibida. No-op quando
/// nao ha [Escopo] (teste de widget isolado): assim nenhum teste existente
/// quebra por causa da medicao.
void registrarValidacaoDeCampo(
  BuildContext context, {
  required String campo,
  required String regra,
}) {
  final escopo = Escopo.talvezDe(context);
  if (escopo == null) return;
  escopo.analitica.validacaoDeCampo(
    tela: nomeDaTelaAtual(context),
    campo: normalizarSegmento(campo),
    regra: regraSegura(regra),
  );
}

/// Registra que uma faixa de ERRO foi exibida ao usuario. No-op sem [Escopo].
void registrarErroExibido(BuildContext context, {required String mensagem}) {
  final escopo = Escopo.talvezDe(context);
  if (escopo == null) return;
  escopo.analitica.erro(
    contexto: nomeDaTelaAtual(context),
    mensagemCurta: mensagemSegura(mensagem),
  );
}
