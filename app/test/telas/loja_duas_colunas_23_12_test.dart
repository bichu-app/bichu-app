// A LOJA EM DUAS COLUNAS (pedido do cliente, 23/12/2026).
//
// *"a listagem da loja, eu to achando os cards muito vazios, vamos tentar
// colocar dois por linha, por mais que vamos cortar o titulo, resumido"*.
//
// Substitui o grupo `item 17` de `loja_cartao_e_filtros_18_12_test.dart`
// (foto quadrada de 120 dp AO LADO do titulo, descricao em tres linhas): a
// foto agora vai em cima, na largura do cartao, e a descricao saiu do cartao.
//
// O que se cobra aqui:
//   - dois cartoes por linha, em 390 e em 320 dp;
//   - a foto quadrada no topo, acima do titulo;
//   - o titulo em ate duas linhas com reticencias, e o leitor de tela ouvindo
//     o titulo INTEIRO;
//   - a descricao fora do cartao;
//   - os dois cartoes de uma linha com a mesma altura, e o botao de saida na
//     mesma linha de base;
//   - a 320 dp e 200% de fonte, nada estoura e o botao tem alvo de 48 dp.

import 'package:bichu/theme/bichu_tokens.g.dart';
import 'package:bichu/telas/loja/vitrine_da_loja.dart';
import 'package:bichu/widgets/carrossel_de_fotos.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'ajuda_de_tela.dart';
import 'loja_com_dados_test.dart'
    show itemDoContrato, paginaDoContrato, redeDaVitrine;

const String _tituloLongo =
    'Ração Premium Especial para Cães Adultos de Porte Médio e Grande, sabor '
    'Frango e Arroz, pacote de 15 kg';

const String _descricaoLonga =
    'Bola de borracha atóxica que flutua, feita para cães de porte médio e '
    'grande. Resiste a mordidas fortes e pode ser lavada na máquina.';

/// Quatro produtos: um de titulo longo, um curto, e dois para a segunda linha.
List<Map<String, dynamic>> _quatroItens() => <Map<String, dynamic>>[
  itemDoContrato(
    slug: 'racao',
    title: _tituloLongo,
    summary: _descricaoLonga,
    imageUrl: 'https://midia.bichu.test/a.webp',
  ),
  itemDoContrato(
    slug: 'bola',
    title: 'Bola Pop',
    imageUrl: 'https://midia.bichu.test/b.webp',
  ),
  itemDoContrato(
    slug: 'guia',
    title: 'Guia refletiva',
    imageUrl: 'https://midia.bichu.test/c.webp',
  ),
  itemDoContrato(
    slug: 'cama',
    title: 'Cama redonda',
    imageUrl: 'https://midia.bichu.test/d.webp',
  ),
];

Future<void> _abrir(
  WidgetTester tester, {
  required double largura,
  double? escala,
  List<Map<String, dynamic>>? itens,
}) async {
  tester.view.physicalSize = Size(largura * 3, 2400 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await abrirOApp(
    tester,
    rede: redeDaVitrine(paginaDoContrato(itens ?? _quatroItens())),
    deposito: depositoLogado(),
    escala: escala,
  );
  await tester.tap(find.widgetWithText(NavigationDestination, 'Loja'));
  await tester.pumpAndSettle();
  expect(
    find.byType(CartaoDaLoja),
    findsNWidgets((itens ?? _quatroItens()).length),
    reason: 'REPROVA NA ANCORA: os cartoes nao estao na tela, e nada medido '
        'abaixo falaria da grade.',
  );
}

Finder _cartaoDe(String titulo) => find.byWidgetPredicate(
  (w) => w is CartaoDaLoja && w.item.titulo == titulo,
);

Finder _tituloDe(String titulo) => find.descendant(
  of: _cartaoDe(titulo),
  matching: find.text(titulo),
);

void main() {
  group('dois cartoes por linha', () {
    for (final largura in <double>[390, 320]) {
      testWidgets('ISCA -- a $largura dp os dois primeiros dividem a linha',
          (tester) async {
        // DESLIGAR PARA VER REPROVAR: em `GradeDaVitrine`, troque `colunas`
        // por 1. Os dois primeiros cartoes deixam de dividir a linha.
        await _abrir(tester, largura: largura);

        final primeiro = tester.getRect(_cartaoDe(_tituloLongo));
        final segundo = tester.getRect(_cartaoDe('Bola Pop'));
        final terceiro = tester.getRect(_cartaoDe('Guia refletiva'));

        expect(segundo.top, primeiro.top,
            reason: 'REPROVA: o segundo cartao nao esta na linha do primeiro.');
        expect(segundo.left, greaterThan(primeiro.right));
        expect(terceiro.top, greaterThan(primeiro.bottom),
            reason: 'REPROVA: o terceiro cartao nao desceu para a linha 2.');

        // Cada cartao tem meia largura, menos a medianiz, e nada passa da
        // tela.
        final coluna = GradeDaVitrine.larguraDaColuna(largura - 2 * BichuEspaco.e4);
        expect(primeiro.width, closeTo(coluna, 0.5));
        expect(segundo.right, lessThanOrEqualTo(largura - BichuEspaco.e4 + 0.5));
      });
    }

    testWidgets('os dois cartoes de uma linha tem a mesma altura, e o botao '
        'de saida a mesma base', (tester) async {
      await _abrir(tester, largura: 390);

      final longo = tester.getRect(_cartaoDe(_tituloLongo));
      final curto = tester.getRect(_cartaoDe('Bola Pop'));
      expect(curto.height, closeTo(longo.height, 0.5));

      final botoes = find.text(CartaoDaLoja.rotuloDeSaida);
      final base0 = tester.getRect(botoes.at(0)).bottom;
      final base1 = tester.getRect(botoes.at(1)).bottom;
      expect(base1, closeTo(base0, 0.5));
    });
  });

  group('o cartao resumido', () {
    testWidgets('ISCA -- a foto e quadrada, no topo, na largura do cartao',
        (tester) async {
      // DESLIGAR PARA VER REPROVAR: em `CartaoDaLoja.build`, troque o
      // `largura: ladoDaFoto` do `CarrosselDeFotos` por `largura: 120`.
      await _abrir(tester, largura: 390);

      final cartao = tester.getRect(_cartaoDe('Bola Pop'));
      final foto = tester.widget<Image>(
        find.descendant(of: _cartaoDe('Bola Pop'), matching: find.byType(Image)),
      );
      final lado = CartaoDaLoja.ladoDaFotoPara(cartao.width);
      expect(foto.width, closeTo(lado, 0.5));
      expect(foto.height, closeTo(lado, 0.5));

      // EM CIMA do titulo, e nao ao lado.
      final caixaDaFoto = tester.getRect(
        find.descendant(
          of: _cartaoDe('Bola Pop'),
          matching: find.byType(CarrosselDeFotos),
        ),
      );
      final titulo = tester.getRect(_tituloDe('Bola Pop'));
      expect(titulo.top, greaterThan(caixaDaFoto.bottom - 0.5));
    });

    testWidgets('ISCA -- o titulo longo para em duas linhas, com reticencias',
        (tester) async {
      // DESLIGAR PARA VER REPROVAR: em `CartaoDaLoja`, troque
      // `linhasDoTitulo` por 3.
      await _abrir(tester, largura: 320);

      final paragrafo = tester.renderObject<RenderParagraph>(
        _tituloDe(_tituloLongo),
      );
      expect(paragrafo.maxLines, 2);
      expect(paragrafo.overflow, TextOverflow.ellipsis);
      expect(paragrafo.didExceedMaxLines, isTrue,
          reason: 'o titulo longo e cortado no cartao, e nao inteiro');
    });

    testWidgets('o leitor de tela ouve o titulo INTEIRO, e nao o cortado',
        (tester) async {
      final semantica = tester.ensureSemantics();
      await _abrir(tester, largura: 320);

      expect(find.bySemanticsLabel(_tituloLongo), findsOneWidget,
          reason: 'REPROVA: o no do titulo nao carrega o titulo completo.');
      semantica.dispose();
    });

    testWidgets('a descricao nao esta mais no cartao', (tester) async {
      await _abrir(tester, largura: 390);
      expect(
        find.descendant(
          of: find.byType(CartaoDaLoja),
          matching: find.textContaining('Bola de borracha atóxica'),
        ),
        findsNothing,
      );
    });

    testWidgets('o cartao inteiro continua levando ao parceiro', (tester) async {
      // O `InkWell` que cobre o cartao inteiro (foto, titulo e folga) tem
      // acao: o toque fora do botao tambem sai para o parceiro.
      await _abrir(tester, largura: 390);
      final inkwell = find.descendant(
        of: _cartaoDe('Bola Pop'),
        matching: find.byType(InkWell),
      );
      expect(tester.widget<InkWell>(inkwell.first).onTap, isNotNull);
    });
  });

  group('o carrossel nao alonga o cartao', () {
    testWidgets('ISCA -- com 3 fotos o cartao tem a MESMA altura de um com 1',
        (tester) async {
      // DESLIGAR PARA VER REPROVAR: em `CartaoDaLoja.build`, troque
      // `controlesSobreAFoto: true` por `false` e a altura do `SizedBox` por
      // `fotos.length > 1 ? ladoDaFoto + 56 : ladoDaFoto` (o desenho
      // anterior, setas embaixo da foto). Medido: o cartao com 3 fotos passa
      // a 339 dp e o de 1 foto fica em 283, o vao que o cliente viu no cartao
      // vizinho em 23/12/2026.
      final tresFotos = itemDoContrato(
        slug: 'tres',
        title: 'Com tres fotos',
        imageUrl: 'https://midia.bichu.test/1.webp',
      )..['images'] = <Map<String, dynamic>>[
          for (final n in <int>[1, 2, 3])
            <String, dynamic>{
              'url': 'https://midia.bichu.test/$n.webp',
              'alt_text': null,
            },
        ];
      Map<String, dynamic> umaFoto(String slug, String titulo) => itemDoContrato(
        slug: slug,
        title: titulo,
        imageUrl: 'https://midia.bichu.test/$slug.webp',
      );
      await _abrir(
        tester,
        largura: 390,
        itens: <Map<String, dynamic>>[
          tresFotos,
          umaFoto('um', 'Com uma foto'),
          umaFoto('dois', 'Outra com uma'),
          umaFoto('tres-b', 'Mais uma foto'),
        ],
      );

      final comTres = tester.getRect(_cartaoDe('Com tres fotos'));
      final segundaLinha = tester.getRect(_cartaoDe('Outra com uma'));
      expect(segundaLinha.top, greaterThan(comTres.bottom),
          reason: 'controle: os dois cartoes estao em linhas diferentes');
      expect(comTres.height, closeTo(segundaLinha.height, 0.5),
          reason: 'REPROVA: o cartao com 3 fotos mede ${comTres.height} dp e '
              'o de 1 foto ${segundaLinha.height} dp. As setas voltaram a '
              'ocupar altura embaixo da foto.');
    });
  });

  group('tela estreita e fonte grande', () {
    testWidgets('a 320 dp e 200% nada estoura, e o botao tem alvo de 48 dp',
        (tester) async {
      await _abrir(tester, largura: 320, escala: 2.0);

      expect(tester.takeException(), isNull,
          reason: 'REPROVA: a grade estourou a 320 dp e 200% de fonte.');

      // Continua em duas colunas.
      final primeiro = tester.getRect(_cartaoDe(_tituloLongo));
      final segundo = tester.getRect(_cartaoDe('Bola Pop'));
      expect(segundo.top, primeiro.top);
      expect(segundo.right, lessThanOrEqualTo(320 - BichuEspaco.e4 + 0.5));

      for (final botao in find
          .byType(OutlinedButton)
          .evaluate()
          .map((e) => tester.getSize(find.byWidget(e.widget)))) {
        expect(botao.height, greaterThanOrEqualTo(BichuAlvoDeToque.min));
      }
    });

    testWidgets('um item so ocupa meia largura e nao estica', (tester) async {
      await _abrir(
        tester,
        largura: 390,
        itens: <Map<String, dynamic>>[
          itemDoContrato(imageUrl: 'https://midia.bichu.test/a.webp'),
        ],
      );
      final cartao = tester.getRect(find.byType(CartaoDaLoja));
      final coluna = GradeDaVitrine.larguraDaColuna(390 - 2 * BichuEspaco.e4);
      expect(cartao.width, closeTo(coluna, 0.5));
    });
  });
}
