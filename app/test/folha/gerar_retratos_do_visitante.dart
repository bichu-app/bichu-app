// GERADOR DOS RETRATOS DO `Perfil` SEM SESSAO (aprovado pelo cliente em
// 19/12/2026, a proposta C: `PortaDoVisitante`).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem. Roda so quando chamado pelo
// nome, de dentro de `app/`:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/visitante-19-12 \
//   BICHU_TEMA=claro \
//     flutter test test/folha/gerar_retratos_do_visitante.dart
//
// Escreve `$BICHU_PREVIAS_DIR/claro/final-393x852.png` e
// `final-360x780.png`, a 3x.
//
// O CAMINHO E O DO CLIENTE: o app inteiro sem sessao, o toque no avatar da
// barra de topo (`go(Rotas.perfil)`), e o retrato do que ele ve.

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'massa_dos_retratos.dart';
import 'tema_do_retrato.dart';

void main() {
  setUpAll(() async {
    await carregarAsFontes();
    instalarAsFotos();
  });

  for (final tamanho in const <(double, double)>[(393, 852), (360, 780)]) {
    final (largura, altura) = tamanho;
    final nome = 'final-${largura.toInt()}x${altura.toInt()}';
    testWidgets(nome, (tester) async {
      ligarOTema(tester);
      prepararAJanela(
        tester,
        largura: largura,
        altura: altura,
        densidade: densidadeDasTelas,
      );
      await abrirOApp(
        tester,
        rede: redeDosRetratos(),
        localizacao: LocalizacaoDeTeste(PermissaoDeLocalizacao.negada),
      );
      AppConfig.carregar(
        apiBaseUrlDeTeste: urlBaseDeTeste,
        versaoDosTermosDeTeste: '2026-09-01',
      );
      addTearDown(AppConfig.limparParaTeste);
      final contexto = tester.element(find.byType(Scaffold).first);
      GoRouter.of(contexto).go(Rotas.perfil);
      for (var i = 0; i < 12; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }
      await deixarAsImagensChegarem(tester, assentar: false);
      await capturar(tester, subpasta: '.', nome: nome);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(const Duration(seconds: 1));
    });
  }
}
