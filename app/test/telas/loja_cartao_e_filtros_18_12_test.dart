// A LOJA: CARTAO QUADRADO E OS DOIS FILTROS (Trello do cliente, 18/12/2026).
//
//   17. *"ajustar o layout de como os produtos aparecem, com foto quadrada e
//       descricao menor, para ficar melhor na listagem"*: a foto do cartao e
//       QUADRADA (120 x 120 dp) ao lado do titulo, e a descricao entra curta,
//       em ate tres linhas.
//   19. *"FILTRO: add campo de cachorro ou gato"*: a folha oferece `Espécie`,
//       e a escolha vai a rota como `species`.
//   20. *"FILTRO: a subcategoria so aparece depois que eu aplico a categoria,
//       fecho e abro novamente o filtro"*: escolher a categoria DENTRO da
//       folha mostra as subcategorias na hora.

import 'package:bichu/api/modelos_loja.dart';
import 'package:bichu/telas/loja/vitrine_da_loja.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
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

/// Uma descricao longa, de varias frases, para o corte do cartao aparecer.
const String _descricaoLonga =
    'Bola de borracha atóxica que flutua, feita para cães de porte médio e '
    'grande. Resiste a mordidas fortes e pode ser lavada na máquina. '
    'Acompanha manual com dicas de brincadeiras e cuidados de higiene, e '
    'tem garantia de seis meses contra defeitos de fabricação.';

void main() {
  group('item 17: o cartao da Loja tem foto quadrada e descricao curta', () {
    testWidgets('ISCA -- a foto do cartao e quadrada, de 120 dp', (tester) async {
      // DESLIGAR PARA VER REPROVAR: em `CartaoDaLoja.build`, volte o
      // `CarrosselDeFotos` a `altura: 160` sem `largura`, fora da `Row`. A foto
      // volta a ser faixa na largura toda e o caso reprova.
      await abrirLoja(
        tester,
        rede: redeDaVitrine(
          paginaDoContrato(<Map<String, dynamic>>[
            itemDoContrato(imageUrl: 'https://midia.bichu.test/a.webp'),
          ]),
        ),
      );

      // O tamanho DECLARADO da imagem: no ambiente de teste a rede nao entrega
      // bytes e a imagem cai no `errorBuilder`, entao a caixa medida seria a
      // da falha, e nao a da foto.
      final foto = tester.widget<Image>(
        find.descendant(
          of: find.byType(CartaoDaLoja),
          matching: find.byType(Image),
        ),
      );
      expect(foto.width, CartaoDaLoja.ladoDaFoto);
      expect(foto.height, CartaoDaLoja.ladoDaFoto);
      // E a coluna da foto tem a largura do lado, e nao a do cartao.
      final coluna = tester.getSize(
        find.ancestor(
          of: find.byType(Image),
          matching: find.byWidgetPredicate(
            (w) => w is SizedBox && w.width == CartaoDaLoja.ladoDaFoto,
          ),
        ),
      );
      expect(coluna.width, CartaoDaLoja.ladoDaFoto);
    });

    testWidgets('a descricao entra curta, em ate tres linhas, ao lado da foto',
        (tester) async {
      await abrirLoja(
        tester,
        rede: redeDaVitrine(
          paginaDoContrato(<Map<String, dynamic>>[
            itemDoContrato(
              imageUrl: 'https://midia.bichu.test/a.webp',
              summary: _descricaoLonga,
            ),
          ]),
        ),
      );

      final descricao = find.descendant(
        of: find.byType(CartaoDaLoja),
        matching: find.textContaining('Bola de borracha atóxica'),
      );
      expect(descricao, findsOneWidget);
      final paragrafo = tester.renderObject<RenderParagraph>(descricao);
      expect(paragrafo.maxLines, 3);
      expect(
        paragrafo.didExceedMaxLines,
        isTrue,
        reason: 'a descricao longa e cortada no cartao, e nao inteira',
      );

      // AO LADO da foto, e nao embaixo dela.
      final foto = tester.getRect(
        find.ancestor(
          of: find.byType(Image),
          matching: find.byWidgetPredicate(
            (w) => w is SizedBox && w.width == CartaoDaLoja.ladoDaFoto,
          ),
        ),
      );
      final texto = tester.getRect(descricao);
      expect(texto.left, greaterThan(foto.right));
    });

    testWidgets('produto sem descricao nao deixa linha vazia', (tester) async {
      await abrirLoja(
        tester,
        rede: redeDaVitrine(
          paginaDoContrato(<Map<String, dynamic>>[
            itemDoContrato(summary: null),
          ]),
        ),
      );

      expect(find.text('Bola Pop'), findsOneWidget);
      expect(find.textContaining('borracha'), findsNothing);
    });
  });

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
