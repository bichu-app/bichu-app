/// A UNICA PORTA para abrir uma folha de baixo no app (defeito de 18/12/2026).
///
/// O `showModalBottomSheet` do Flutter abre no navegador MAIS PROXIMO
/// (`useRootNavigator: false`). Nas abas, o mais proximo e o do ramo do
/// `StatefulShellRoute`, e a barra de baixo (`CascaComAbas`) mora FORA dele:
/// a folha nascia acima da barra, o veu nao a cobria e ela continuava tocavel
/// por baixo do modal. Com a sombra e a borda do visual de 17/12 o corte
/// ficou visivel, e o cliente relatou todos os modais como quebrados.
///
/// Aqui a folha nasce SEMPRE no navegador raiz, por cima da pagina inteira e
/// da barra de baixo. E, por padrao, com `isScrollControlled` e a area segura:
/// sem isso a folha fica presa a 9/16 da tela, e em 360 x 780 com a fonte em
/// 1,3 o botao de confirmar saia da tela. Quem tem conteudo de altura
/// variavel ainda precisa rolar por dentro (ver [ConteudoDaFolha]).
///
/// `test/widgets/folha_por_cima_test.dart` reprova qualquer
/// `showModalBottomSheet` em `lib/` fora deste arquivo.
library;

import 'package:flutter/material.dart';

/// Abre [builder] como folha modal de baixo, no navegador raiz.
Future<T?> abrirFolha<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool? showDragHandle,
  bool isScrollControlled = true,
  bool useSafeArea = true,
  bool enableDrag = true,
  Color? backgroundColor,
  Color? barrierColor,
  ShapeBorder? shape,
}) {
  return showModalBottomSheet<T>(
    context: context,
    useRootNavigator: true,
    builder: builder,
    showDragHandle: showDragHandle,
    isScrollControlled: isScrollControlled,
    useSafeArea: useSafeArea,
    enableDrag: enableDrag,
    backgroundColor: backgroundColor,
    barrierColor: barrierColor,
    shape: shape,
  );
}

/// O conteudo de uma folha de altura variavel: rola quando nao cabe, e nao
/// estica quando cabe.
class ConteudoDaFolha extends StatelessWidget {
  const ConteudoDaFolha({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(child: child);
}
