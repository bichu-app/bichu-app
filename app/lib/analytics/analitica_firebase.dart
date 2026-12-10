import 'dart:async';

import 'package:firebase_analytics/firebase_analytics.dart';

import 'analitica.dart';

/// A medicao LIGADA, por Firebase Analytics (GA4).
///
/// So e montada quando o `main()` conseguiu inicializar o Firebase (o mesmo
/// criterio de `AvisosPorFirebase`). O acesso a `FirebaseAnalytics.instance` e
/// PREGUICOSO, resolvido no PRIMEIRO evento, nunca no construtor: montar esta
/// classe e um ato sem efeito de plataforma, igual ao marcador
/// `AvisosPorFirebase`. E o que mantem `arrancar()` testavel -- o arranque
/// constroi a medicao mesmo em teste de unidade (onde o push foi forjado e o
/// nucleo do Firebase nao subiu de verdade), e tocar `instance` ali estouraria
/// o canal de plataforma antes de desenhar o primeiro quadro. Cada chamada e
/// disparada sem `await` e com a falha engolida: medir nao pode travar nem
/// derrubar a UI.
///
/// **A propriedade GA4**: o Firebase Analytics so entrega dados a uma
/// propriedade GA4 depois que o Google Analytics estiver habilitado e linkado
/// no projeto Firebase (`bichu-app-508914`). Ligar aqui `logEvent`/
/// `logScreenView` e necessario, mas nao suficiente: enquanto o link nao
/// existir, os eventos sao coletados pelo SDK e nao aparecem em relatorio.
class AnaliticaPorFirebase implements Analitica {
  AnaliticaPorFirebase([FirebaseAnalytics? firebase]) : _injetado = firebase;

  final FirebaseAnalytics? _injetado;

  FirebaseAnalytics? _fa;
  bool _ligou = false;

  /// Resolve o SDK na primeira chamada e liga a coleta uma unica vez. Fora de
  /// teste isso acontece no primeiro `screen_view`, com o nucleo ja de pe.
  FirebaseAnalytics get _analytics {
    final fa = _fa ??= (_injetado ?? FirebaseAnalytics.instance);
    if (!_ligou) {
      _ligou = true;
      unawaited(_tentar(() => fa.setAnalyticsCollectionEnabled(true)));
    }
    return fa;
  }

  @override
  void telaVista(String nome) {
    unawaited(_tentar(() => _analytics.logScreenView(screenName: nome)));
  }

  @override
  void erro({
    required String contexto,
    required String mensagemCurta,
    String? codigo,
  }) {
    unawaited(
      _tentar(
        () => _analytics.logEvent(
          name: 'app_erro',
          parameters: <String, Object>{
            'contexto': contexto,
            'mensagem_curta': mensagemCurta,
            if (codigo != null && codigo.isNotEmpty) 'codigo': codigo,
          },
        ),
      ),
    );
  }

  @override
  void validacaoDeCampo({
    required String tela,
    required String campo,
    required String regra,
  }) {
    unawaited(
      _tentar(
        () => _analytics.logEvent(
          name: 'validacao_campo',
          parameters: <String, Object>{
            'tela': tela,
            'campo': campo,
            'regra': regra,
          },
        ),
      ),
    );
  }

  @override
  void criacaoConfirmada(String caminho) {
    final nome = eventoDeCriacao(caminho);
    if (nome == null) return;
    unawaited(_tentar(() => _analytics.logEvent(name: nome)));
  }

  Future<void> _tentar(Future<void> Function() acao) async {
    try {
      await acao();
    } on Object {
      // Medicao nunca derruba a UI. Um evento perdido e preferivel a um app
      // que trava por causa do analytics.
    }
  }
}
