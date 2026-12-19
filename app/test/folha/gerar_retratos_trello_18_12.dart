// GERADOR DOS RETRATOS DA FRENTE trello-rede-conta-mural-18-12.
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem. Roda so quando chamado pelo
// nome, de dentro de `app/`:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/trello-rede-conta-mural-18-12 \
//   BICHU_TEMA=claro \
//     flutter test test/folha/gerar_retratos_trello_18_12.dart
//
// Escreve em `$BICHU_PREVIAS_DIR/claro/<nome>-<largura>.png`, nas duas telas
// pedidas: 360 x 780 e 412 x 915 dp, a 3x.
//
// O app INTEIRO (`BichuApp`) roda sobre a rede dos retratos de
// `massa_dos_retratos.dart`. As unicas diferencas sao as que cada retrato
// precisa mostrar: a origem do evento (equipe ou comunidade) e, no Mural, uma
// publicacao minha cuja foto ainda esta sendo preparada.

import 'dart:convert';

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/telas/rede/criar_encontro.dart';
import 'package:bichu/widgets/imagem_da_rede.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'massa_da_casca.dart';
import 'massa_dos_retratos.dart';
import 'tema_do_retrato.dart';

const List<Size> _telas = <Size>[Size(360, 780), Size(412, 915)];

const String _refDaMinha = 'AaBbCcDdEeFfGgHhIiJjK9';

/// A rede dos retratos com a origem do evento trocada e, quando
/// [fotoEmPreparo], uma publicacao minha no alto do Mural com a foto ainda em
/// `processing`.
Future<http.Response> Function(http.Request) _rede({
  String origem = 'community',
  bool fotoEmPreparo = false,
}) {
  final base = redeDosRetratos();
  return (http.Request req) async {
    final caminho = req.url.path;
    if (req.method == 'GET' &&
        caminho == '/v1/network/events/encontro-na-praca') {
      final resposta = await base(req);
      final corpo = jsonDecode(resposta.body) as Map<String, dynamic>;
      corpo['origin'] = origem;
      return json200(corpo);
    }
    if (fotoEmPreparo && req.method == 'GET' && caminho == '/v1/timeline') {
      final resposta = await base(req);
      final corpo = jsonDecode(resposta.body) as Map<String, dynamic>;
      corpo['items'] = <dynamic>[
        <String, dynamic>{
          'ref': _refDaMinha,
          'body': 'O Bidu no parque hoje de manhã.',
          'created_at': '2026-12-18T12:00:00Z',
          'image': null,
          'author': <String, dynamic>{
            'handle': 'marina-duarte',
            'display_name': 'Marina Duarte',
            'photo_icon_url': foto('avatar-1.webp'),
            'contact_channel_verified': true,
          },
          'mine': true,
          'like_count': 0,
          'comment_count': 0,
          'liked_by_me': false,
        },
        ...corpo['items'] as List<dynamic>,
      ];
      return json200(corpo);
    }
    if (fotoEmPreparo &&
        req.method == 'GET' &&
        caminho == '/v1/me/publications') {
      return json200(<String, dynamic>{
        'items': <Map<String, dynamic>>[
          <String, dynamic>{
            'ref': _refDaMinha,
            'body': 'O Bidu no parque hoje de manhã.',
            'created_at': '2026-12-18T12:00:00Z',
            'image': <String, dynamic>{
              'upload_id': '01a15c10-9fe5-70a5-a87a-2e8a8b30bdab',
              'status': 'processing',
              'url': null,
              'rejection_reason': null,
              'alt_text': null,
            },
          },
        ],
        'next_cursor': null,
      });
    }
    return base(req);
  };
}

Future<void> _abrir(
  WidgetTester tester,
  Size tela, {
  String origem = 'community',
  bool fotoEmPreparo = false,
}) async {
  ligarOTema(tester);
  prepararAJanela(
    tester,
    largura: tela.width,
    altura: tela.height,
    densidade: densidadeDasTelas,
  );
  await abrirOApp(
    tester,
    rede: _rede(origem: origem, fotoEmPreparo: fotoEmPreparo),
    deposito: depositoLogado(
      nome: 'Marina Duarte',
      fotoUrl: foto('avatar-1.webp'),
      apelido: 'marina-duarte',
    ),
    localizacao: LocalizacaoDeTeste(PermissaoDeLocalizacao.negada),
  );
  AppConfig.carregar(
    apiBaseUrlDeTeste: urlBaseDeTeste,
    versaoDosTermosDeTeste: '2026-09-01',
  );
  addTearDown(AppConfig.limparParaTeste);
}

Future<void> _pulsar(WidgetTester tester) async {
  for (var i = 0; i < 12; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _empilhar(WidgetTester tester, String rota, {Object? extra}) async {
  final contexto = tester.element(find.byType(Scaffold).first);
  GoRouter.of(contexto).push(rota, extra: extra);
  await _pulsar(tester);
}

/// Rola a lista da tela [tela] ate [alvo] ficar no alto da janela.
Future<void> _trazer(WidgetTester tester, Finder alvo, {Type? tela}) async {
  final lista = tela == null
      ? find
          .ancestor(of: alvo.first, matching: find.byType(Scrollable))
          .first
      : find
          .descendant(of: find.byType(tela), matching: find.byType(Scrollable))
          .first;
  await tester.scrollUntilVisible(alvo, 300, scrollable: lista);
  await _pulsar(tester);
  final topo = tester.getRect(alvo.first).top;
  await tester.drag(lista, Offset(0, -(topo - 140)));
  await _pulsar(tester);
}

Future<void> _retratar(WidgetTester tester, String nome, Size tela) async {
  await _pulsar(tester);
  await deixarAsImagensChegarem(tester, assentar: false);
  await capturar(
    tester,
    subpasta: '.',
    nome: '$nome-${tela.width.toInt()}x${tela.height.toInt()}',
  );
}

Future<void> _desmontar(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pump(const Duration(seconds: 1));
}

void main() {
  setUpAll(() async {
    await carregarAsFontes();
    instalarAsFotos();
  });

  for (final tela in _telas) {
    final medida = '${tela.width.toInt()}x${tela.height.toInt()}';

    testWidgets('24 selo da equipe $medida', (tester) async {
      await _abrir(tester, tela, origem: 'admin');
      await _empilhar(tester, '/rede/encontros/encontro-na-praca');
      await _retratar(tester, '24-evento-selo-da-equipe', tela);
      await _desmontar(tester);
    });

    testWidgets('24 selo da comunidade $medida', (tester) async {
      await _abrir(tester, tela);
      await _empilhar(tester, '/rede/encontros/encontro-na-praca');
      await _retratar(tester, '24-evento-selo-da-comunidade', tela);
      await _desmontar(tester);
    });

    testWidgets('26 criar evento $medida', (tester) async {
      await _abrir(tester, tela);
      await _empilhar(tester, Rotas.criarEncontroDaRede);
      await _trazer(
        tester,
        find.text(TelaCriarEncontro.tituloDeQuemPodeIr),
        tela: TelaCriarEncontro,
      );
      await _retratar(tester, '26-criar-evento-portes-vacina-levar', tela);
      await _desmontar(tester);
    });

    testWidgets('35 pet cadastrado $medida', (tester) async {
      await _abrir(tester, tela);
      await _empilhar(
        tester,
        Rotas.petCadastrado,
        extra: petCadastradoDaMassa(),
      );
      await _retratar(tester, '35-pet-cadastrado-nfc', tela);
      await _desmontar(tester);
    });

    testWidgets('36 plaquinha $medida', (tester) async {
      await _abrir(tester, tela);
      await _empilhar(tester, Rotas.solicitarPlaquinha, extra: idDoPet);
      final alvo = find.textContaining('Observação', findRichText: true);
      final meio = Offset(tela.width / 2, tela.height / 2);
      for (var i = 0; i < 12 && alvo.evaluate().isEmpty; i++) {
        await tester.dragFrom(meio, const Offset(0, -250));
        await _pulsar(tester);
      }
      await tester.dragFrom(
        meio,
        Offset(0, -(tester.getRect(alvo.first).top - 140)),
      );
      await _pulsar(tester);
      await _retratar(tester, '36-plaquinha-observacao-sem-exemplo', tela);
      await _desmontar(tester);
    });

    testWidgets('37 e 38 mural $medida', (tester) async {
      await _abrir(tester, tela, fotoEmPreparo: true);
      await abrirAAba(tester, 'Mural');
      await _pulsar(tester);
      await _retratar(tester, '37-38-mural-foto-no-topo-e-foto-em-preparo', tela);

      final fotoDaOutra = find.byWidgetPredicate(
        (w) => w is ImagemDaRede && w.url == foto('post-mural-2.webp'),
      );
      await _trazer(tester, fotoDaOutra);
      await tester.tap(fotoDaOutra.first);
      await _pulsar(tester);
      await _retratar(tester, '37-mural-foto-aberta', tela);
      await _desmontar(tester);
    });
  }
}
