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
/// nao ha roteador (teste de widget isolado). Nunca lanca.
String nomeDaTelaAtual(BuildContext context) {
  try {
    return nomeDaTela(GoRouterState.of(context).uri);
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
