// A LOJA: CARTAO QUADRADO E OS DOIS FILTROS (Trello do cliente, 18/12/2026).
//
//   17. *"ajustar o layout de como os produtos aparecem, com foto quadrada e
//       descricao menor, para ficar melhor na listagem"*. SUBSTITUIDO em
//       23/12/2026 pelo cartao de duas colunas: ver
//       `loja_duas_colunas_23_12_test.dart`.
//   19. *"FILTRO: add campo de cachorro ou gato"*: a folha oferece `Espécie`,
//       e a escolha vai a rota como `species`.
//   20. *"FILTRO: a subcategoria so aparece depois que eu aplico a categoria,
//       fecho e abro novamente o filtro"*: escolher a categoria DENTRO da
//       folha mostra as subcategorias na hora.

import 'package:bichu/api/modelos_loja.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'loja_com_dados_test.dart'
    show abrirLoja, itemDoContrato, paginaDoContrato, redeDaVitrine;

/// Traz a pastilha a vista dentro da folha e toca nela.
Future<void> _tocarNaPastilha(WidgetTester tester, String texto) async {
  await tester.ensureVisible(find.text(texto));
  await tester.pumpAndSettle();
  await tester.tap(find.text(texto));
  await tester.pumpAndSettle();
}

void main() {
  // O grupo do item 17 (foto quadrada de 120 dp AO LADO do titulo e
  // descricao em tres linhas) foi SUBSTITUIDO em 23/12/2026, quando o cliente
  // pediu dois cartoes por linha: a foto foi para o topo, na largura do
  // cartao, e a descricao saiu do cartao. Os casos novos moram em
  // `loja_duas_colunas_23_12_test.dart`.

  group('item 19: filtro de cachorro ou gato', () {
    testWidgets('ISCA -- escolher `Gato` manda `species=cat` para a rota',
        (tester) async {
      // DESLIGAR PARA VER REPROVAR: em `RecorteDaLoja.query`, tire a linha
      // `'species': ?especie`. A escolha volta da folha e nao chega a rota.
      final urls = <Uri>[];
      await abrirLoja(
        tester,
        rede: redeDaVitrine(
          paginaDoContrato(<Map<String, dynamic>>[itemDoContrato()]),
          urls: urls,
        ),
      );

      await tester.tap(find.byIcon(Icons.tune));
      await tester.pumpAndSettle();
      expect(find.text('Espécie'), findsOneWidget);
      expect(find.text('Cachorro'), findsOneWidget);

      await _tocarNaPastilha(tester, 'Gato');
      await tester.tap(find.text('Aplicar'));
      await tester.pumpAndSettle();

      expect(urls.last.queryParameters['species'], 'cat');
    });
  });

  group('item 20: a subcategoria aparece na hora, dentro da folha', () {
    testWidgets('ISCA -- escolher a categoria mostra as subcategorias sem '
        'aplicar, fechar e abrir de novo', (tester) async {
      // DESLIGAR PARA VER REPROVAR: em `vitrine_da_loja.dart`, tire o
      // `opcoesPorPai: porCategoria` do grupo `subcategory`. A folha volta a
      // esconder o grupo ate a categoria ser APLICADA, e o caso reprova.
      final urls = <Uri>[];
      await abrirLoja(
        tester,
        rede: redeDaVitrine(
          paginaDoContrato(<Map<String, dynamic>>[itemDoContrato()]),
          urls: urls,
        ),
      );

      await tester.tap(find.byIcon(Icons.tune));
      await tester.pumpAndSettle();
      expect(find.text('Subcategoria'), findsNothing);

      await _tocarNaPastilha(tester, 'Rações');

      expect(find.text('Subcategoria'), findsOneWidget);
      expect(find.text('Ração seca'), findsOneWidget);
      expect(find.text('Vermífugos'), findsNothing);

      // E a troca de categoria troca as opcoes, ainda dentro da folha.
      await _tocarNaPastilha(tester, 'Medicamentos');
      expect(find.text('Ração seca'), findsNothing);
      expect(find.text('Vermífugos'), findsOneWidget);

      await _tocarNaPastilha(tester, 'Vermífugos');
      await tester.tap(find.text('Aplicar'));
      await tester.pumpAndSettle();

      expect(urls.last.queryParameters['category'], 'health');
      expect(urls.last.queryParameters['subcategory'], 'vermifugos');
    });
  });

  test('a especie conta como filtro e sai do recorte quando limpa', () {
    final recorte = const RecorteDaLoja().com(especie: 'dog');
    expect(recorte.quantidadeDeFiltros, 1);
    expect(recorte.query['species'], 'dog');
    expect(
      recorte.com(limparEspecie: true).query.containsKey('species'),
      isFalse,
    );
    // Trocar a categoria nao solta a especie.
    expect(recorte.com(categoria: 'food').especie, 'dog');
  });
}
