// O `Perfil` SEM SESSAO: a porta do visitante (`PortaDoVisitante`).
//
// APROVADO PELO CLIENTE EM 19/12/2026, a proposta C (a "versao com a
// tagzinha"): a barra carmim desce e vira um palco com a foto da plaquinha, a
// saudacao em marfim, a onda, uma frase sobre a conta e os dois botoes.
//
// O QUE ESTES CASOS GUARDAM:
//
// 1. **Os textos aprovados**, pelo literal: trocar uma palavra do retrato
//    aprovado reprova aqui, e nao no aparelho dele.
// 2. **Os dois destinos de sempre.** `Entrar` abre `Rotas.entrar` e
//    `Criar conta` abre `Rotas.criarConta`: o desenho mudou, as portas nao.
// 3. **A tela baixa e a fonte grande.** O palco come a parte de cima da tela;
//    em 360 x 640 com fonte 1,3x o conteudo passa da altura e TEM de rolar, sem
//    estouro de `RenderFlex` e com `Criar conta` alcancavel.
//
// O QUE ESTES CASOS NAO MEDEM: pixel. O desenho e o dos retratos aprovados,
// refeitos pelo gerador `test/folha/gerar_retratos_do_visitante.dart`.

import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/telas/conta/tela_criar_conta.dart';
import 'package:bichu/telas/conta/tela_entrar.dart';
import 'package:bichu/telas/perfil/porta_do_visitante.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

Future<http.Response> _semServidor(http.Request _) async =>
    http.Response('', 404);

/// A plaquinha do palco: a MESMA peca que o app ja embarca para o
/// acompanhamento do pedido (arte do cliente, `04-tag-frente.png`). O literal,
/// e nao a constante, pelo mesmo motivo dos portoes dos cabecalhos ilustrados.
const String _daPlaquinha = 'assets/ilustracoes/plaquinha-da-coleira.webp';

void _janela(
  WidgetTester tester, {
  required double largura,
  required double altura,
}) {
  tester.view.physicalSize = Size(largura * 3, altura * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

/// A rota da pagina do TOPO da pilha. `Entrar` e `Criar conta` entram por
/// `push`, e a pagina empurrada e o ULTIMO casamento da configuracao: o `uri`
/// da configuracao continua sendo o da aba de baixo.
String _ondeEstou(WidgetTester tester) =>
    GoRouter.of(tester.element(find.byType(Scaffold).first))
        .routerDelegate
        .currentConfiguration
        .last
        .matchedLocation;

/// Rola ate o botao e toca nele. Em tela baixa ele pode estar abaixo da dobra.
Future<void> _tocar(WidgetTester tester, String rotulo) async {
  final botao = find.descendant(
    of: find.byType(PortaDoVisitante),
    matching: find.text(rotulo),
  );
  expect(botao, findsOne);
  await tester.ensureVisible(botao);
  await tester.pumpAndSettle();
  await tester.tap(botao);
  await tester.pumpAndSettle();
}

void main() {
  group('Perfil sem sessao: a porta do visitante (aprovada em 19/12)', () {
    testWidgets('mostra o palco, a frase e os dois botoes', (tester) async {
      _janela(tester, largura: 393, altura: 852);
      await abrirOApp(tester, rede: _semServidor);
      await irParaAConta(tester);

      expect(find.byType(PortaDoVisitante), findsOne);
      for (final texto in <String>[
        'Que bom ter você aqui',
        'A comunidade dos pets do seu bairro.',
        'Entre ou crie a sua conta para cadastrar seus pets, pedir a '
            'plaquinha e participar dos eventos.',
        'Entrar',
        'Criar conta',
      ]) {
        expect(
          find.descendant(
            of: find.byType(PortaDoVisitante),
            matching: find.text(texto),
          ),
          findsOne,
          reason:
              'REPROVA: "$texto" sumiu da porta do visitante. E o texto '
              'do retrato aprovado pelo cliente em 19/12/2026.',
        );
      }

      final plaquinha = find.descendant(
        of: find.byType(PortaDoVisitante),
        matching: find.byWidgetPredicate(
          (w) =>
              w is Image &&
              w.image is AssetImage &&
              (w.image as AssetImage).assetName == _daPlaquinha,
        ),
      );
      expect(
        plaquinha,
        findsOne,
        reason:
            'REPROVA: a foto da plaquinha saiu do palco. Ela e a "tagzinha" '
            'que o cliente escolheu em 19/12/2026, no lugar do logotipo.',
      );
      expect(
        find.ancestor(of: plaquinha, matching: find.byType(ExcludeSemantics)),
        findsWidgets,
        reason:
            'REPROVA: a plaquinha e decorativa e tem de ficar fora da '
            'arvore de semantica.',
      );
    });

    testWidgets('"Entrar" abre Rotas.entrar', (tester) async {
      _janela(tester, largura: 393, altura: 852);
      await abrirOApp(tester, rede: _semServidor);
      await irParaAConta(tester);

      await _tocar(tester, 'Entrar');

      expect(_ondeEstou(tester), Rotas.entrar);
      expect(find.byType(TelaEntrar), findsOne);
    });

    testWidgets('"Criar conta" abre Rotas.criarConta', (tester) async {
      _janela(tester, largura: 393, altura: 852);
      await abrirOApp(tester, rede: _semServidor);
      await irParaAConta(tester);

      await _tocar(tester, 'Criar conta');

      expect(_ondeEstou(tester), Rotas.criarConta);
      expect(find.byType(TelaCriarConta), findsOne);
    });

    for (final escala in const <double>[1, 1.3]) {
      testWidgets('em 360 x 640 com fonte ${escala}x rola sem estouro e '
          '"Criar conta" continua alcancavel', (tester) async {
        _janela(tester, largura: 360, altura: 640);
        tester.platformDispatcher.textScaleFactorTestValue = escala;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        await abrirOApp(tester, rede: _semServidor);
        await irParaAConta(tester);

        // Estouro de `RenderFlex` sai como excecao da moldura e reprovaria o
        // caso sozinho; o `takeException` deixa a pergunta escrita.
        expect(tester.takeException(), isNull);

        final rolavel = find.descendant(
          of: find.byType(PortaDoVisitante),
          matching: find.byType(SingleChildScrollView),
        );
        expect(rolavel, findsOne);

        await _tocar(tester, 'Criar conta');

        expect(tester.takeException(), isNull);
        expect(_ondeEstou(tester), Rotas.criarConta);
      });
    }
  });
}
