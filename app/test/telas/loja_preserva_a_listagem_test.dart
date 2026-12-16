// A `Loja` PRESERVA A LISTAGEM ENTRE VISITAS A ABA (12/12/2026).
//
// Ate esta data a vitrine recarregava a cada vez que voltava a aparecer: a
// lista era zerada, o esqueleto voltava e `GET /v1/store/items` saia de novo,
// mesmo dois segundos depois da visita anterior. `Pets`, `Rede` e `Comunidade`
// ja conferiam `PreservacaoDaListagem.vale` antes de recarregar (BICHUS-316);
// a `Loja` era a unica listagem da barra fora do mecanismo.
//
// A POLITICA (validade de cinco minutos, teto, assinatura) e medida sozinha em
// `rolagem_preservada_test.dart`, grupo `PreservacaoDaListagem`. Este arquivo
// mede a LIGACAO da vitrine a ela, pela tela.
//
// ISCA -- em `lib/telas/loja/vitrine_da_loja.dart`, em `didChangeDependencies`,
// apague o `if (_preservacao.vale(...)) return;`. Reprova o primeiro caso, com
// a lista das URLs pedidas na volta.

import 'package:bichu/telas/loja/vitrine_da_loja.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'ajuda_de_tela.dart';
import 'loja_com_dados_test.dart' as loja;

/// O deslocamento do rolavel que a casca controla e que contem os cartoes.
///
/// Os dois criterios juntos, pelos enganos 2 e 3 do cabecalho de
/// `rolagem_preservada_test.dart`: `IndexedStack` mantem os cinco ramos vivos.
double _deslocamento(WidgetTester tester) {
  final listas = find
      .ancestor(
        of: find.byType(CartaoDaLoja).first,
        matching: find.byType(ListView),
      )
      .evaluate()
      .map((e) => e.widget as ListView)
      .where((l) => l.controller != null && l.controller!.hasClients);
  expect(
    listas,
    isNotEmpty,
    reason: 'REPROVA: nenhum `ListView` com controlador contem os cartoes da '
        'vitrine, e o caso nao tem o que medir.',
  );
  return listas.first.controller!.positions.first.pixels;
}

/// Sessenta itens: tres paginas de vinte, uma a mais que o teto de capa (40).
List<Map<String, dynamic>> _sessentaItens() {
  return <Map<String, dynamic>>[
    for (var i = 1; i <= 60; i++)
      loja.itemDoContrato(slug: 'item-$i', title: 'Item $i'),
  ];
}

void main() {
  group('a Loja preserva a listagem entre visitas a aba', () {
    testWidgets(
        'ISCA -- voltar a aba dentro da validade NAO refaz a requisicao e '
        'mantem paginas e rolagem', (tester) async {
      final urls = <Uri>[];
      await loja.abrirLoja(
        tester,
        rede: loja.redeQuePaginaAVitrine(loja.vinteECincoItens(), urls: urls),
      );
      await loja.tocarEmCarregarMais(tester);
      expect(loja.titulosNaTela(tester), hasLength(25));
      final rolado = _deslocamento(tester);
      expect(
        rolado,
        greaterThan(0),
        reason: 'REPROVA: a lista nao rolou ate o rodape, e a medida da '
            'rolagem preservada ficaria verde no zero.',
      );

      final antesDeSair = urls.length;
      await abrirAAba(tester, 'Pets');
      await abrirAAba(tester, 'Loja');

      expect(
        urls.sublist(antesDeSair),
        isEmpty,
        reason: 'REPROVA: voltar para a aba foi a rede de novo. Pedidas: '
            '${urls.sublist(antesDeSair).map((u) => u.query).toList()}',
      );
      expect(
        loja.titulosNaTela(tester),
        hasLength(25),
        reason: 'REPROVA: a volta jogou fora o que o `Carregar mais` tinha '
            'acumulado.',
      );
      expect(
        _deslocamento(tester),
        rolado,
        reason: 'REPROVA: a lista voltou, mas em outro ponto da rolagem.',
      );
    });

    testWidgets('arrastar para atualizar continua indo a rede de verdade',
        (tester) async {
      final urls = <Uri>[];
      await loja.abrirLoja(
        tester,
        rede: loja.redeQuePaginaAVitrine(loja.vinteECincoItens(), urls: urls),
      );
      await loja.tocarEmCarregarMais(tester);
      expect(loja.titulosNaTela(tester), hasLength(25));

      // Sai e volta primeiro: o gesto tem de recarregar MESMO com a
      // preservacao valendo, que e o estado em que ele poderia ser engolido.
      await abrirAAba(tester, 'Pets');
      await abrirAAba(tester, 'Loja');
      final antes = urls.length;

      // `show()` e nao `fling`, e sem `await`: ver o caso irmao em
      // `rolagem_preservada_test.dart` (`o ARRASTAR-PARA-ATUALIZAR descarta`).
      final indicador = find.ancestor(
        of: find.byType(CartaoDaLoja).first,
        matching: find.byType(RefreshIndicator),
      );
      expect(indicador, findsWidgets);
      tester.state<RefreshIndicatorState>(indicador.first).show();
      await tester.pumpAndSettle();

      final depois = urls.sublist(antes);
      expect(
        depois,
        isNotEmpty,
        reason: 'REPROVA: o gesto de atualizar nao foi a rede. Preservar nao '
            'pode engolir um pedido EXPLICITO de dado novo.',
      );
      expect(depois.last.queryParameters['page'], '1');
      expect(
        loja.titulosNaTela(tester),
        hasLength(20),
        reason: 'REPROVA: atualizar manteve as paginas acumuladas.',
      );

      // E a lista recarregada volta a ser preservada.
      final aposAtualizar = urls.length;
      await abrirAAba(tester, 'Pets');
      await abrirAAba(tester, 'Loja');
      expect(urls.sublist(aposAtualizar), isEmpty);
      expect(loja.titulosNaTela(tester), hasLength(20));
    });

    testWidgets('acima do teto de capa a volta recarrega da pagina 1',
        (tester) async {
      final urls = <Uri>[];
      await loja.abrirLoja(
        tester,
        rede: loja.redeQuePaginaAVitrine(_sessentaItens(), urls: urls),
      );
      await loja.tocarEmCarregarMais(tester);
      await loja.tocarEmCarregarMais(tester);
      expect(loja.titulosNaTela(tester), hasLength(60));

      final antesDeSair = urls.length;
      await abrirAAba(tester, 'Pets');
      await abrirAAba(tester, 'Loja');

      final depois = urls.sublist(antesDeSair);
      expect(
        depois,
        hasLength(1),
        reason: 'REPROVA: sessenta cartoes de capa ficaram preservados. O teto '
            'e 40, o mesmo da agenda, e acima dele a lista recomeca.',
      );
      expect(depois.single.queryParameters['page'], '1');
      expect(loja.titulosNaTela(tester), hasLength(20));
    });
  });
}
