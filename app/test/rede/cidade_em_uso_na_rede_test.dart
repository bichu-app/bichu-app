// A CIDADE EM USO, A MOSTRA NA `Rede` -- cliente, 18/12/2026.
//
// O recorte pela cidade do aparelho e decisao de 20/10/2026
// (`localizacao_nas_abas_da_rede_test.dart`) e FICA. O defeito era ele ser
// MUDO: o cliente abriu a `Rede` em Lins, onde nao ha evento nem profissional,
// e viu as duas abas vazias sem saber por que. Ele aprovou os tres itens com
// "pode seguir com os tres":
//
//  1. a cidade em uso aparece no topo das duas abas (`Em Lins`), e o toque nela
//     troca de cidade ou ve todas, pela folha de filtros que ja existia;
//  2. o vazio de uma cidade sem resultado diz qual e (`Ainda não há eventos em
//     Lins`) e oferece `Ver de todas as cidades`;
//  3. os defeitos: `Limpar` da agenda trazia a cidade do aparelho de volta; a
//     cidade nao contava como filtro na `Comunidade`; a lista de cidades da
//     folha repetia a mesma cidade em grafias diferentes.
//
// DESLIGAR PARA VER REPROVAR (medido, com o nome do caso):
//
//  - em `agenda_da_rede.dart`, apague `_folhaDecidiuACidade = true;` do
//    `onPressed` do `Limpar` em `_vazio`
//    -> reprova `Eventos: Limpar tira a cidade, e ela nao volta`;
//  - em `modelos_diretorio.dart`, tire a linha da cidade de
//    `quantidadeDeFiltros`
//    -> reprova `a cidade conta como filtro do diretorio` e `Em Lins no topo,
//       vazio de Lins com Ver de todas as cidades`;
//  - em `cidade_por_localizacao.dart`, troque o corpo de `chaveDaCidade` por
//    `cidade`
//    -> reprova os casos de grafia e `a folha mostra a cidade uma vez so`.

import 'package:bichu/api/modelos_diretorio.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/telas/rede/cartao_do_encontro.dart';
import 'package:bichu/widgets/cidade_por_localizacao.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';
import 'fixtures_da_rede.dart';

/// `São Paulo` com o til COMBINANTE (NFD), como o evento `cao-silvestre-2026`.
const String saoPauloEmNfd = 'São Paulo';

/// A porta que resolve LINS, a cidade do relato.
LocalizacaoDeTeste emLins() => LocalizacaoDeTeste(
      PermissaoDeLocalizacao.concedida,
      resultadoDaCidade: CidadeResolvida('Lins'),
    );

/// A agenda de duas cidades, nenhuma delas Lins. O duble compara pela mesma
/// chave do servidor (sem acento e sem caixa), e a busca `q` recorta pelo
/// titulo.
RedeDeTeste agendaSemLins() {
  return RedeDeTeste(<String, http.Response Function(http.Request)>{
    'GET /v1/network/events': (req) {
      final cidade = req.url.queryParameters['city'];
      final termo = req.url.queryParameters['q'];
      // (cidade, titulo, encontro): o encontro guarda a cidade dentro de
      // `place`, e o duble filtra pelos dois primeiros.
      final todos = <(String, String, Map<String, dynamic>)>[
        (
          'São Paulo',
          'Passeio em São Paulo',
          encontroPublico(
            slug: 'passeio-sp',
            title: 'Passeio em São Paulo',
            city: 'São Paulo',
          ),
        ),
        (
          'Campinas',
          'Feira em Campinas',
          encontroPublico(
            slug: 'feira-campinas',
            title: 'Feira em Campinas',
            city: 'Campinas',
            placeName: 'Parque Portugal',
            neighborhood: 'Taquaral',
          ),
        ),
      ];
      return json200(
        pagina(<Map<String, dynamic>>[
          for (final (c, titulo, e) in todos)
            if ((cidade == null || chaveDaCidade(c) == chaveDaCidade(cidade)) &&
                (termo == null ||
                    titulo.toLowerCase().contains(termo.toLowerCase())))
              e,
        ]),
      );
    },
    'GET /v1/network/events/nearby': (req) => json200(paginaPorPerto(
          const <Map<String, dynamic>>[],
        )),
  });
}

Future<void> abrirEventosEmLins(WidgetTester tester, RedeDeTeste rede) async {
  await abrirOApp(
    tester,
    rede: rede.call,
    localizacao: emLins(),
    deposito: depositoLogado(regiaoDeReferencia: regiaoDeTeste),
  );
  await tester.tap(find.widgetWithText(NavigationDestination, 'Rede'));
  await tester.pumpAndSettle();
}

List<String?> cidadesPedidas(RedeDeTeste rede) => rede
    .chamadasA('GET /v1/network/events')
    .map((r) => r.url.queryParameters['city'])
    .toList();

/// Na folha aberta, marca [opcao] e aplica.
Future<void> escolherNaFolha(WidgetTester tester, String opcao) async {
  final naFolha = find.descendant(
    of: find.byType(BottomSheet),
    matching: find.text(opcao),
  );
  await tester.ensureVisible(naFolha);
  await tester.tap(naFolha);
  await tester.pumpAndSettle();
  await tester.tap(find.text('Aplicar'));
  await tester.pumpAndSettle();
}

/// O vazio com a cena e mais alto que a tela de teste: rola ate o alvo antes
/// de tocar, senao o toque cai em outro lugar.
Future<void> tocar(WidgetTester tester, Finder alvo) async {
  await tester.ensureVisible(alvo);
  await tester.pumpAndSettle();
  await tester.tap(alvo);
  await tester.pumpAndSettle();
}

/// Toca na pastilha `Em <cidade>`. Ela mora no topo do corpo rolavel, e
/// depois de rolar ate um vazio ela fica sob o topo fixo da secao: o caso
/// volta a lista para o comeco antes de tocar, como a pessoa faria.
Future<void> tocarNaCidade(WidgetTester tester, String cidade) async {
  await tester.dragFrom(const Offset(400, 300), const Offset(0, 600));
  await tester.pumpAndSettle();
  await tester.tap(find.text(CidadeEmUso.rotulo(cidade)));
  await tester.pumpAndSettle();
}

Future<void> buscar(WidgetTester tester, String termo) async {
  await tester.enterText(find.byType(TextField).first, termo);
  await tester.testTextInput.receiveAction(TextInputAction.search);
  await tester.pumpAndSettle();
}

Map<String, dynamic> entradaDoDiretorio({
  required String slug,
  required String nome,
  required String cidade,
}) =>
    <String, dynamic>{
      'slug': slug,
      'kind': 'clinic',
      'display_name': nome,
      'city': cidade,
      'state': 'SP',
      'neighborhood': 'Centro',
      'about': null,
      'phone_e164': null,
      'verification': <String, dynamic>{
        'level': 'none',
        'evidence_kinds': <String>[],
      },
      'distance_m': null,
    };

Map<String, dynamic> paginaDoDiretorio(List<Map<String, dynamic>> itens) =>
    <String, dynamic>{
      'items': itens,
      'page': 1,
      'limit': 20,
      'total': itens.length,
      'distance_available': false,
      'applied_filters': <String, String>{'scope': 'all'},
    };

void main() {
  group('Eventos: a cidade em uso aparece e se troca', () {
    testWidgets('a cidade do aparelho aparece no topo: Em Lins',
        (tester) async {
      final rede = agendaSemLins();
      await abrirEventosEmLins(tester, rede);

      expect(cidadesPedidas(rede), contains('Lins'));
      expect(
        find.text('Em Lins'),
        findsOneWidget,
        reason:
            'REPROVA: a agenda recorta por Lins e nao diz. E o relato de '
            '18/12: as abas vazias sem saber por que.',
      );
    });

    testWidgets(
        'vazio por cidade: diz a cidade e oferece Ver de todas as cidades',
        (tester) async {
      final rede = agendaSemLins();
      await abrirEventosEmLins(tester, rede);

      expect(find.text('Ainda não há eventos em Lins'), findsOneWidget);
      expect(
        find.text('Nenhum evento com esses filtros'),
        findsNothing,
        reason:
            'REPROVA: a cidade do aparelho, sozinha, desenhou o vazio de quem '
            'filtrou. Ninguem filtrou nada.',
      );

      await tocar(tester, find.text('Ver de todas as cidades'));

      expect(cidadesPedidas(rede).last, isNull);
      expect(find.byType(CartaoDoEncontro), findsNWidgets(2));
      expect(find.text('Em Lins'), findsNothing);
      expect(
        find.text(CaixaDeLocalizacao.rotuloDeUsarLocalizacao),
        findsOneWidget,
        reason:
            'REPROVA: depois de ver todas as cidades nao ha caminho de volta '
            'para a propria. A caixa de 20/10 e esse caminho.',
      );
    });

    testWidgets('Ver de todas as cidades nao volta sozinha na mesma tela',
        (tester) async {
      final rede = agendaSemLins();
      await abrirEventosEmLins(tester, rede);
      await tocar(tester, find.text('Ver de todas as cidades'));

      // Uma carga nova qualquer: a busca.
      await buscar(tester, 'Feira');
      expect(
        cidadesPedidas(rede).last,
        isNull,
        reason:
            'REPROVA: a cidade do aparelho voltou na carga seguinte, por cima '
            'de quem acabou de pedir todas as cidades.',
      );
    });

    testWidgets('o toque em Em Lins troca de cidade e ve todas pela folha',
        (tester) async {
      final rede = agendaSemLins();
      await abrirEventosEmLins(tester, rede);
      // As cidades da folha vem das cargas: ver todas uma vez as traz, e o
      // toque em Usar minha localizacao volta para Lins.
      await tocar(tester, find.text('Ver de todas as cidades'));
      await tocar(
        tester,
        find.text(CaixaDeLocalizacao.rotuloDeUsarLocalizacao),
      );
      expect(cidadesPedidas(rede).last, 'Lins');

      await tocarNaCidade(tester, 'Lins');
      expect(
        find.descendant(
          of: find.byType(BottomSheet),
          matching: find.text(rotuloDeTodasAsCidades),
        ),
        findsOneWidget,
      );
      await escolherNaFolha(tester, 'Campinas');
      expect(cidadesPedidas(rede).last, 'Campinas');
      expect(find.text('Em Campinas'), findsOneWidget);
      expect(find.byType(CartaoDoEncontro), findsOneWidget);

      await tocarNaCidade(tester, 'Campinas');
      await escolherNaFolha(tester, rotuloDeTodasAsCidades);
      expect(cidadesPedidas(rede).last, isNull);
      expect(find.byType(CartaoDoEncontro), findsNWidgets(2));
    });

    testWidgets('Eventos: Limpar tira a cidade, e ela nao volta',
        (tester) async {
      // O DEFEITO 3a: o `Limpar` recriava o recorte sem a cidade, mas a marca
      // de quem decide a cidade continuava falsa, e `_cidadeEmUso` voltava a
      // ler a do aparelho -- a consulta seguinte saia com Lins de novo.
      final rede = agendaSemLins();
      await abrirEventosEmLins(tester, rede);
      await buscar(tester, 'nada');
      expect(cidadesPedidas(rede).last, 'Lins');
      final limpar = find.widgetWithText(OutlinedButton, 'Limpar busca e filtro');
      expect(limpar, findsOneWidget);

      await tocar(tester, limpar);
      expect(
        cidadesPedidas(rede).last,
        isNull,
        reason: 'REPROVA: Limpar nao tirou a cidade do recorte.',
      );
      expect(find.byType(CartaoDoEncontro), findsNWidgets(2));

      await buscar(tester, 'Passeio');
      expect(
        cidadesPedidas(rede).last,
        isNull,
        reason:
            'REPROVA: a cidade do aparelho voltou sozinha na carga seguinte '
            'ao Limpar.',
      );
    });
  });

  group('Comunidade: a cidade em uso aparece e o vazio tem saida', () {
    Future<http.Response> Function(http.Request) diretorioSemLins(
      List<Uri> urls,
    ) {
      return (req) async {
        if (req.url.path != '/v1/directory/entries' || req.method != 'GET') {
          return problema('not-found', 404);
        }
        urls.add(req.url);
        final cidade = req.url.queryParameters['city'];
        final todas = <Map<String, dynamic>>[
          entradaDoDiretorio(
            slug: 'clinica-sp',
            nome: 'Clínica Paulista',
            cidade: 'São Paulo',
          ),
          entradaDoDiretorio(
            slug: 'clinica-campinas',
            nome: 'Clínica Campineira',
            cidade: 'Campinas',
          ),
        ];
        return json200(
          paginaDoDiretorio(<Map<String, dynamic>>[
            for (final e in todas)
              if (cidade == null ||
                  chaveDaCidade(e['city'] as String) == chaveDaCidade(cidade))
                e,
          ]),
        );
      };
    }

    testWidgets(
        'Em Lins no topo, vazio de Lins com Ver de todas as cidades',
        (tester) async {
      final urls = <Uri>[];
      await abrirOApp(
        tester,
        rede: diretorioSemLins(urls),
        localizacao: emLins(),
        deposito: depositoLogado(),
      );
      await abrirAComunidade(tester);

      expect(urls.last.queryParameters['city'], 'Lins');
      expect(find.text('Em Lins'), findsOneWidget);
      expect(
        find.text('Ainda não há profissionais em Lins'),
        findsOneWidget,
        reason:
            'REPROVA: a Comunidade recortada por Lins desenhou o vazio de quem '
            'nao filtrou nada (`Ainda não há profissionais por aqui`), sem '
            'saida.',
      );
      expect(find.text('Ainda não há profissionais por aqui'), findsNothing);

      await tocar(tester, find.text('Ver de todas as cidades'));

      expect(urls.last.queryParameters.containsKey('city'), isFalse);
      expect(find.text('Clínica Paulista'), findsOneWidget);
      expect(find.text('Clínica Campineira'), findsOneWidget);
      expect(find.text('Em Lins'), findsNothing);
    });

    test('a cidade conta como filtro do diretorio', () {
      expect(const RecorteDoDiretorio(cidade: 'Lins').quantidadeDeFiltros, 1);
      expect(
        const RecorteDoDiretorio(cidade: 'Lins', bairro: 'Centro')
            .quantidadeDeFiltros,
        2,
      );
      // Um caractere so nao vai para a rota, entao nao recorta nada.
      expect(const RecorteDoDiretorio(cidade: 'L').quantidadeDeFiltros, 0);
    });
  });

  group('a lista de cidades sem duplicata', () {
    test('NFD, NFC, sem acento e caixa alta sao a mesma cidade', () {
      expect(chaveDaCidade(saoPauloEmNfd), chaveDaCidade('São Paulo'));
      expect(chaveDaCidade('SÃO PAULO'), 'sao paulo');
      expect(chaveDaCidade('Sao  Paulo '), 'sao paulo');
      expect(cidadeComposta(saoPauloEmNfd), 'São Paulo');
    });

    test('as quatro grafias viram UMA opcao, composta e com acento', () {
      final cidades = CidadesConhecidas()
        ..addAll(<String>[
          'Sao Paulo',
          saoPauloEmNfd,
          'São Paulo',
          'SÃO PAULO',
          'Campinas',
        ]);
      expect(cidades.toList(), <String>['Campinas', 'São Paulo']);
    });

    testWidgets('a folha mostra a cidade uma vez so', (tester) async {
      final rede = RedeDeTeste(<String, http.Response Function(http.Request)>{
        'GET /v1/network/events': (req) => json200(
              pagina(<Map<String, dynamic>>[
                encontroPublico(slug: 'a', title: 'A', city: 'São Paulo'),
                encontroPublico(slug: 'b', title: 'B', city: saoPauloEmNfd),
                encontroPublico(slug: 'c', title: 'C', city: 'Sao Paulo'),
              ]),
            ),
      });
      await abrirOApp(
        tester,
        rede: rede.call,
        localizacao: LocalizacaoDeTeste(PermissaoDeLocalizacao.negada),
        deposito: depositoLogado(regiaoDeReferencia: regiaoDeTeste),
      );
      await tester.tap(find.widgetWithText(NavigationDestination, 'Rede'));
      await tester.pumpAndSettle();

      await tester.tap(find.byIcon(Icons.tune));
      await tester.pumpAndSettle();
      final naFolha = find.descendant(
        of: find.byType(BottomSheet),
        matching: find.textContaining('Paulo'),
      );
      expect(
        naFolha,
        findsOneWidget,
        reason:
            'REPROVA: a folha oferece a mesma cidade em mais de uma grafia. As '
            'opcoes recortam a mesma lista no servidor.',
      );
    });
  });
}
