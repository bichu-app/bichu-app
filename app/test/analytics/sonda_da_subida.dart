// A SONDA DA SUBIDA DO `GoRouterState.of` (12/12/2026).
//
// `GoRouterState.of` (go_router 17.5.0, `lib/src/state.dart`) e um
// `while (true)`: le `ModalRoute.of(context)`; se a rota nao e `Page`, ou se a
// `Page` nao esta no registro MAIS PROXIMO do contexto, troca o contexto pelo
// do `Navigator.maybeOf(context)` e repete. E `Navigator.maybeOf` devolve O
// PROPRIO navegador quando o contexto ja e o elemento do `Navigator`. Quando a
// rota ACIMA desse navegador tambem nao resolve, o contexto para de subir e o
// laco nunca termina -- sincrono, sem alocar, sem lancar: nenhum `try` o
// interrompe e nenhum limite de tempo de teste o alcanca.
//
// Esta sonda refaz a MESMA subida, passo a passo, com duas diferencas: tem
// limite, e para no ponto fixo (o passo cujo proximo contexto e o proprio
// contexto). Um ponto fixo de um laco deterministico e sem efeito colateral e
// a prova de que o original nao termina: a iteracao seguinte e identica.
//
// Ela existe para que um caso possa AFIRMAR "esta forma de arvore prende o
// laco" sem chamar o laco -- um caso que o chamasse giraria para sempre e
// levaria a suite junto, que foi exatamente o defeito.

// O registro do go_router e `@internal`, e a sonda precisa ler o MESMO
// registro que o laco le.
// ignore_for_file: implementation_imports, invalid_use_of_internal_member

import 'package:flutter/widgets.dart';
import 'package:go_router/src/state.dart'
    show GoRouterStateRegistryScope;

/// Como a subida do `GoRouterState.of` acaba a partir de um contexto.
enum DesfechoDaSubida {
  /// Achou a `Page` no registro: o original devolve o estado.
  devolveEstado,

  /// Ficou sem rota, sem registro ou sem navegador: o original LANCA.
  lanca,

  /// Ponto fixo: o proximo contexto e o proprio. O original NAO TERMINA.
  naoTermina,
}

class SubidaDoGoRouterState {
  const SubidaDoGoRouterState(this.desfecho, this.passos, {this.uri});

  final DesfechoDaSubida desfecho;

  /// Um passo por iteracao, para a mensagem de reprovacao dizer ONDE parou.
  final List<String> passos;

  /// A URI que o original devolveria, quando devolve.
  final Uri? uri;

  @override
  String toString() => '${desfecho.name} em ${passos.length} passo(s):\n'
      '${passos.map((p) => '  - $p').join('\n')}';
}

String _nomeDoNavegador(NavigatorState navegador) {
  final chave = navegador.widget.key;
  return 'Navigator(${chave ?? 'sem chave'})';
}

/// Refaz a subida de `GoRouterState.of(contexto)`, com limite e ponto fixo.
SubidaDoGoRouterState subirComoOGoRouterState(
  BuildContext contexto, {
  int limite = 64,
}) {
  final passos = <String>[];
  var atual = contexto;
  for (var i = 0; i < limite; i++) {
    final rota = ModalRoute.of(atual);
    if (rota == null) {
      passos.add('${atual.widget.runtimeType}: nenhuma rota acima');
      return SubidaDoGoRouterState(DesfechoDaSubida.lanca, passos);
    }
    final settings = rota.settings;
    String motivo;
    if (settings is Page<Object?>) {
      final escopo = atual
          .dependOnInheritedWidgetOfExactType<GoRouterStateRegistryScope>();
      if (escopo == null) {
        passos.add('${atual.widget.runtimeType}: Page sem registro acima');
        return SubidaDoGoRouterState(DesfechoDaSubida.lanca, passos);
      }
      final estado = escopo.notifier!.registry[settings];
      if (estado != null) {
        passos.add(
          '${atual.widget.runtimeType}: Page ${settings.key} no registro, '
          'uri ${estado.uri}',
        );
        return SubidaDoGoRouterState(
          DesfechoDaSubida.devolveEstado,
          passos,
          uri: estado.uri,
        );
      }
      motivo = 'Page ${settings.key} FORA do registro mais proximo';
    } else {
      motivo = 'rota ${rota.runtimeType} nao e Page';
    }
    final navegador = Navigator.maybeOf(atual);
    if (navegador == null) {
      passos.add('${atual.widget.runtimeType}: $motivo, e nao ha navegador');
      return SubidaDoGoRouterState(DesfechoDaSubida.lanca, passos);
    }
    if (identical(navegador.context, atual)) {
      passos.add(
        '${_nomeDoNavegador(navegador)}: $motivo, e `Navigator.maybeOf` '
        'devolveu ELE MESMO -- ponto fixo',
      );
      return SubidaDoGoRouterState(DesfechoDaSubida.naoTermina, passos);
    }
    passos.add(
      '${atual.widget.runtimeType}: $motivo, sobe para '
      '${_nomeDoNavegador(navegador)}',
    );
    atual = navegador.context;
  }
  passos.add('limite de $limite iteracoes sem ponto fixo');
  return SubidaDoGoRouterState(DesfechoDaSubida.naoTermina, passos);
}
