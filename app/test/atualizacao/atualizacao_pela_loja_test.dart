// A ATUALIZACAO PELA PLAY (pedido do cliente de 18/12/2026).
//
// Tres andares, e cada um cobra uma coisa:
//
// 1. A PORTA DE VERDADE (`AtualizacaoPelaPlay`), com os dois canais de
//    plataforma simulados: iOS e Android fora da Play nao chegam a falar com a
//    Play, e falha da Play nunca lanca.
// 2. O CONTROLE E O VIGIA, com uma porta falsa: Play com flexivel permitido
//    comeca o download; download concluido mostra a snackbar com `Reiniciar`;
//    nada disso acontece sem Play, sem flexivel ou com falha; ao voltar do
//    segundo plano so se OLHA, sem download novo.
// 3. A TELA DE BLOQUEIO: `update_required` tenta a imediata e, quando ela nao
//    abre, cai no link da loja.

import 'dart:async';

import 'package:bichu/api/api_client.dart';
import 'package:bichu/api/versao_api.dart';
import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/atualizacao_pela_loja.dart';
import 'package:bichu/dispositivo/saida_do_app.dart';
import 'package:bichu/telas/atualizacao/atualizacao_em_segundo_plano.dart';
import 'package:bichu/telas/atualizacao/portao_de_versao.dart';
import 'package:bichu/telas/atualizacao/tela_de_bloqueio_por_versao.dart';
import 'package:bichu/telas/atualizacao/textos_da_atualizacao.dart';
import 'package:bichu/theme/bichu_theme.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

const MethodChannel _origem = MethodChannel('app.bichu/origem');
const MethodChannel _play = MethodChannel('de.ffuf.in_app_update/methods');

const Map<String, Object?> _haVersaoNova = <String, Object?>{
  'updateAvailability': 2,
  'immediateAllowed': true,
  'immediateAllowedPreconditions': <int>[],
  'flexibleAllowed': true,
  'flexibleAllowedPreconditions': <int>[],
  'availableVersionCode': 2011,
  'installStatus': 0,
  'packageName': 'app.bichu',
  'clientVersionStalenessDays': 0,
  'updatePriority': 0,
};

/// Os dois canais simulados, contando o que foi pedido a cada um.
class _Canais {
  _Canais({this.instalador = 'com.android.vending'});

  final String? instalador;
  final List<String> pedidosAOrigem = <String>[];
  final List<String> pedidosAPlay = <String>[];

  /// O que cada metodo da Play responde. Ausente: responde nulo.
  final Map<String, Future<Object?> Function()> play =
      <String, Future<Object?> Function()>{};

  void ligar() {
    final mensageiro =
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    mensageiro.setMockMethodCallHandler(_origem, (chamada) async {
      pedidosAOrigem.add(chamada.method);
      return instalador;
    });
    mensageiro.setMockMethodCallHandler(_play, (chamada) async {
      pedidosAPlay.add(chamada.method);
      final resposta = play[chamada.method];
      return resposta == null ? null : resposta();
    });
  }

  static void desligar() {
    final mensageiro =
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    mensageiro.setMockMethodCallHandler(_origem, null);
    mensageiro.setMockMethodCallHandler(_play, null);
  }
}

/// A porta falsa do andar 2 e 3.
class _LojaFalsa extends AtualizacaoPelaLoja {
  _LojaFalsa({
    this.situacao = const SituacaoNaLoja.nada(),
    this.imediataAbre = false,
  });

  SituacaoNaLoja situacao;
  bool imediataAbre;
  final Completer<bool> download = Completer<bool>();
  int consultas = 0;
  int downloads = 0;
  int instalacoes = 0;
  int imediatas = 0;

  @override
  Future<SituacaoNaLoja> consultar() async {
    consultas += 1;
    return situacao;
  }

  @override
  Future<bool> baixarEmSegundoPlano() {
    downloads += 1;
    return download.future;
  }

  @override
  Future<void> instalarOBaixado() async => instalacoes += 1;

  @override
  Future<bool> atualizarAgora() async {
    imediatas += 1;
    return imediataAbre;
  }
}

class _SaidaEspia extends SaidaDoApp {
  final List<Uri> abertos = <Uri>[];

  @override
  Future<bool> abrirLink(Uri link) async {
    abertos.add(link);
    return true;
  }

  @override
  Future<bool> abrirNoAppDeMapas({
    required double lat,
    required double lon,
    required String nomeDoLugar,
  }) async => false;

  @override
  Future<bool> abrirEnderecoNoAppDeMapas({required String endereco}) async =>
      false;

  @override
  Future<bool> adicionarAoCalendario(EventoDeCalendario evento) async => false;

  @override
  Future<bool> compartilharTexto({
    required String texto,
    required String assunto,
  }) async => false;
}

/// O app como `app.dart` o monta: o vigia no `builder`, acima do Navigator e
/// abaixo do `ScaffoldMessenger`.
Widget _app(AtualizacaoEmSegundoPlano controle) {
  return MaterialApp(
    theme: BichuTheme.claro,
    builder: (context, filho) => VigiaDaAtualizacaoPelaLoja(
      controle: controle,
      child: filho ?? const SizedBox.shrink(),
    ),
    home: const Scaffold(body: Center(child: Text('o app inteiro'))),
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  tearDown(() {
    _Canais.desligar();
    debugDefaultTargetPlatformOverride = null;
    AtualizacaoPelaLoja.restaurar();
    SaidaDoApp.restaurar();
  });

  // ========================================================================
  // 1. A PORTA DE VERDADE
  // ========================================================================

  group('a porta de verdade (AtualizacaoPelaPlay)', () {
    const porta = AtualizacaoPelaPlay();

    test('iOS: nada, e NENHUM canal e chamado', () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
      final canais = _Canais()..ligar();
      canais.play['checkForUpdate'] = () async => _haVersaoNova;

      final situacao = await porta.consultar();

      expect(situacao.haVersaoNova, isFalse);
      expect(situacao.flexivelPermitida, isFalse);
      expect(canais.pedidosAOrigem, isEmpty);
      expect(canais.pedidosAPlay, isEmpty);
      expect(await porta.atualizarAgora(), isFalse);
    });

    for (final fora in <String?>[
      'com.google.android.packageinstaller',
      null,
    ]) {
      test('Android FORA da Play (instalador $fora): nada, e a Play nem e '
          'consultada', () async {
        debugDefaultTargetPlatformOverride = TargetPlatform.android;
        final canais = _Canais(instalador: fora)..ligar();
        canais.play['checkForUpdate'] = () async => _haVersaoNova;

        final situacao = await porta.consultar();

        expect(situacao.flexivelPermitida, isFalse);
        expect(canais.pedidosAOrigem, <String>['instalador']);
        expect(canais.pedidosAPlay, isEmpty);
        expect(await porta.atualizarAgora(), isFalse);
      });
    }

    test('Android sem o canal de origem (plugin ausente): nada, sem lancar',
        () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      final situacao = await porta.consultar();
      expect(situacao.flexivelPermitida, isFalse);
      expect(await porta.baixarEmSegundoPlano(), isFalse);
      expect(await porta.atualizarAgora(), isFalse);
      await porta.instalarOBaixado();
    });

    test('ISCA DA ISCA: Android da Play com versao nova e flexivel permitido',
        () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      final canais = _Canais()..ligar();
      canais.play['checkForUpdate'] = () async => _haVersaoNova;

      final situacao = await porta.consultar();

      expect(situacao.haVersaoNova, isTrue);
      expect(situacao.flexivelPermitida, isTrue);
      expect(situacao.imediataPermitida, isTrue);
      expect(situacao.jaBaixada, isFalse);
      expect(canais.pedidosAPlay, <String>['checkForUpdate']);
    });

    test('download ja concluido aparece como `jaBaixada`', () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      final canais = _Canais()..ligar();
      canais.play['checkForUpdate'] = () async => <String, Object?>{
            ..._haVersaoNova,
            'installStatus': 11,
          };
      expect((await porta.consultar()).jaBaixada, isTrue);
    });

    test('ERRO DA API DO PLAY na consulta: nada, sem lancar', () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      final canais = _Canais()..ligar();
      canais.play['checkForUpdate'] =
          () async => throw PlatformException(code: 'TASK_FAILURE');

      final situacao = await porta.consultar();

      expect(situacao.flexivelPermitida, isFalse);
      expect(situacao.jaBaixada, isFalse);
    });

    test('ERRO DA API DO PLAY no download: `false`, sem lancar', () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      final canais = _Canais()..ligar();
      canais.play['startFlexibleUpdate'] = () async =>
          throw PlatformException(code: 'Error during installation');
      expect(await porta.baixarEmSegundoPlano(), isFalse);

      canais.play['startFlexibleUpdate'] =
          () async => throw PlatformException(code: 'USER_DENIED_UPDATE');
      expect(await porta.baixarEmSegundoPlano(), isFalse);

      canais.play['startFlexibleUpdate'] = () async => null;
      expect(await porta.baixarEmSegundoPlano(), isTrue);
    });

    test('instalar nao espera a resposta que o plugin nunca da', () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      final canais = _Canais()..ligar();
      canais.play['completeFlexibleUpdate'] = () => Completer<Object?>().future;
      await porta.instalarOBaixado();
      await Future<void>.delayed(Duration.zero);
      expect(canais.pedidosAPlay, <String>['completeFlexibleUpdate']);
    });

    test('imediata: so pede a Play quando ela permite, e falha vira `false`',
        () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      final canais = _Canais()..ligar();

      canais.play['checkForUpdate'] = () async => <String, Object?>{
            ..._haVersaoNova,
            'immediateAllowed': false,
          };
      expect(await porta.atualizarAgora(), isFalse);
      expect(canais.pedidosAPlay, isNot(contains('performImmediateUpdate')));

      canais.play['checkForUpdate'] = () async => _haVersaoNova;
      canais.play['performImmediateUpdate'] =
          () async => throw PlatformException(code: 'IN_APP_UPDATE_FAILED');
      expect(await porta.atualizarAgora(), isFalse);

      canais.play['performImmediateUpdate'] =
          () async => throw PlatformException(code: 'TASK_FAILURE');
      expect(await porta.atualizarAgora(), isFalse);

      // Fechada pela pessoa: a Play ASSUMIU, e o link nao vem por cima.
      canais.play['performImmediateUpdate'] =
          () async => throw PlatformException(code: 'USER_DENIED_UPDATE');
      expect(await porta.atualizarAgora(), isTrue);

      canais.play['performImmediateUpdate'] = () async => null;
      expect(await porta.atualizarAgora(), isTrue);
    });
  });

  // ========================================================================
  // 2. O CONTROLE E O VIGIA
  // ========================================================================

  group('o download flexivel e o aviso de reiniciar', () {
    testWidgets(
        'Play com flexivel permitido COMECA o download, e o app segue na tela',
        (tester) async {
      final loja = _LojaFalsa(
        situacao: const SituacaoNaLoja(
          haVersaoNova: true,
          flexivelPermitida: true,
        ),
      );
      final controle = AtualizacaoEmSegundoPlano(loja: loja);
      await tester.pumpWidget(_app(controle));
      unawaited(controle.aoAbrir());
      await tester.pump();

      expect(loja.downloads, 1);
      expect(find.text('o app inteiro'), findsOneWidget);
      expect(find.text(TextosDaAtualizacao.versaoNovaBaixada), findsNothing,
          reason: 'o aviso so vem quando o download TERMINA');
    });

    testWidgets('download CONCLUIDO mostra a snackbar, e `Reiniciar` instala',
        (tester) async {
      final loja = _LojaFalsa(
        situacao: const SituacaoNaLoja(
          haVersaoNova: true,
          flexivelPermitida: true,
        ),
      );
      final controle = AtualizacaoEmSegundoPlano(loja: loja);
      await tester.pumpWidget(_app(controle));
      final abertura = controle.aoAbrir();
      await tester.pump();
      loja.download.complete(true);
      await abertura;
      await tester.pumpAndSettle();

      expect(find.byType(SnackBar), findsOneWidget);
      expect(find.text(TextosDaAtualizacao.versaoNovaBaixada), findsOneWidget);
      expect(find.text('o app inteiro'), findsOneWidget);

      await tester.tap(find.text(TextosDaAtualizacao.reiniciar));
      await tester.pumpAndSettle();
      expect(loja.instalacoes, 1);
    });

    testWidgets('a snackbar NAO some sozinha: a versao nova espera o toque',
        (tester) async {
      final loja = _LojaFalsa(
        situacao: const SituacaoNaLoja(
          haVersaoNova: true,
          flexivelPermitida: true,
          jaBaixada: true,
        ),
      );
      final controle = AtualizacaoEmSegundoPlano(loja: loja);
      await tester.pumpWidget(_app(controle));
      await controle.aoAbrir();
      await tester.pumpAndSettle();
      await tester.pump(const Duration(minutes: 1));
      await tester.pumpAndSettle();
      expect(find.text(TextosDaAtualizacao.versaoNovaBaixada), findsOneWidget);
      expect(loja.downloads, 0,
          reason: 'ja baixado na abertura: nao ha o que baixar de novo');
    });

    for (final caso in <String, SituacaoNaLoja>{
      'iOS ou Android fora da Play (nada)': const SituacaoNaLoja.nada(),
      'versao nova SEM flexivel permitido': const SituacaoNaLoja(
        haVersaoNova: true,
        imediataPermitida: true,
      ),
    }.entries) {
      testWidgets('${caso.key}: nao baixa e nao avisa', (tester) async {
        final loja = _LojaFalsa(situacao: caso.value);
        final controle = AtualizacaoEmSegundoPlano(loja: loja);
        await tester.pumpWidget(_app(controle));
        await controle.aoAbrir();
        await tester.pumpAndSettle();

        expect(loja.consultas, 1);
        expect(loja.downloads, 0);
        expect(find.byType(SnackBar), findsNothing);
        expect(find.text('o app inteiro'), findsOneWidget);
      });
    }

    testWidgets('download RECUSADO ou com FALHA: nada aparece', (tester) async {
      final loja = _LojaFalsa(
        situacao: const SituacaoNaLoja(
          haVersaoNova: true,
          flexivelPermitida: true,
        ),
      );
      final controle = AtualizacaoEmSegundoPlano(loja: loja);
      await tester.pumpWidget(_app(controle));
      final abertura = controle.aoAbrir();
      loja.download.complete(false);
      await abertura;
      await tester.pumpAndSettle();
      expect(find.byType(SnackBar), findsNothing);
      expect(controle.pronta.value, isFalse);
    });

    testWidgets('a abertura vale UMA vez por processo', (tester) async {
      final loja = _LojaFalsa(
        situacao: const SituacaoNaLoja(
          haVersaoNova: true,
          flexivelPermitida: true,
        ),
      );
      final controle = AtualizacaoEmSegundoPlano(loja: loja);
      await tester.pumpWidget(_app(controle));
      unawaited(controle.aoAbrir());
      unawaited(controle.aoAbrir());
      await tester.pump();
      expect(loja.downloads, 1);
      expect(loja.consultas, 1);
    });

    testWidgets(
        'AO VOLTAR: so olha; achando o download pronto, avisa, e NAO comeca '
        'download novo', (tester) async {
      final loja = _LojaFalsa();
      final controle = AtualizacaoEmSegundoPlano(loja: loja);
      await tester.pumpWidget(_app(controle));
      await controle.aoAbrir();
      await tester.pumpAndSettle();
      expect(find.byType(SnackBar), findsNothing);

      loja.situacao = const SituacaoNaLoja(
        haVersaoNova: true,
        flexivelPermitida: true,
        jaBaixada: true,
      );
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();

      expect(loja.consultas, 2);
      expect(loja.downloads, 0);
      expect(find.text(TextosDaAtualizacao.versaoNovaBaixada), findsOneWidget);
    });

    testWidgets('AO VOLTAR com download em curso: nem consulta', (tester) async {
      final loja = _LojaFalsa(
        situacao: const SituacaoNaLoja(
          haVersaoNova: true,
          flexivelPermitida: true,
        ),
      );
      final controle = AtualizacaoEmSegundoPlano(loja: loja);
      await tester.pumpWidget(_app(controle));
      unawaited(controle.aoAbrir());
      await tester.pump();
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pump();
      expect(loja.consultas, 1);
    });
  });

  // ========================================================================
  // 3. O PORTAO DE VERSAO E A TELA DE BLOQUEIO
  // ========================================================================

  group('o veredito decide se o download comeca', () {
    VersaoApi apiQueResponde(String corpo) => VersaoApi(
          ApiClient(
            config:
                AppConfig.carregar(apiBaseUrlDeTeste: 'http://localhost:3000'),
            cliente: _Responde(corpo),
          ),
        );

    for (final caso in <String, VereditoDeVersao>{
      'update_required': VereditoDeVersao.bloqueado,
      'update_recommended': VereditoDeVersao.recomendado,
      'supported': VereditoDeVersao.liberado,
    }.entries) {
      testWidgets('`${caso.key}` chega em `aoDecidir`', (tester) async {
        AppConfig.limparParaTeste();
        final decididos = <VereditoDeVersao>[];
        await tester.pumpWidget(
          MaterialApp(
            theme: BichuTheme.claro,
            home: PortaoDeVersao(
              versaoApi:
                  apiQueResponde('{"verdict":"${caso.key}","store_url":null}'),
              versaoDoApp: '1.0.1',
              aoDecidir: decididos.add,
              child: const Text('o app inteiro'),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(decididos, <VereditoDeVersao>[caso.value]);
      });
    }

    testWidgets('sem versao no build o veredito e LIBERADO, e ele chega',
        (tester) async {
      final decididos = <VereditoDeVersao>[];
      await tester.pumpWidget(
        MaterialApp(
          home: PortaoDeVersao(
            versaoApi: apiQueResponde('{}'),
            versaoDoApp: null,
            aoDecidir: decididos.add,
            child: const Text('o app inteiro'),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(decididos, <VereditoDeVersao>[VereditoDeVersao.liberado]);
    });
  });

  group('`update_required`: a imediata da Play, e o link quando ela nao abre',
      () {
    final loja = Uri.parse(
      'https://play.google.com/store/apps/details?id=app.bichu',
    );

    Future<_SaidaEspia> tocar(WidgetTester tester, _LojaFalsa falsa) async {
      final saida = _SaidaEspia();
      SaidaDoApp.atual = saida;
      AtualizacaoPelaLoja.atual = falsa;
      await tester.pumpWidget(
        MaterialApp(
          theme: BichuTheme.claro,
          home: TelaDeBloqueioPorVersao(loja: loja),
        ),
      );
      await tester.tap(find.text(TextosDaAtualizacao.irParaALoja));
      await tester.pumpAndSettle();
      return saida;
    }

    testWidgets('a Play ASSUMIU: o link NAO abre por cima', (tester) async {
      final falsa = _LojaFalsa(imediataAbre: true);
      final saida = await tocar(tester, falsa);
      expect(falsa.imediatas, 1);
      expect(saida.abertos, isEmpty);
    });

    testWidgets('a Play NAO abre (iOS, fora da Play, falha): cai no link',
        (tester) async {
      final falsa = _LojaFalsa();
      final saida = await tocar(tester, falsa);
      expect(falsa.imediatas, 1);
      expect(saida.abertos, <Uri>[loja]);
    });
  });
}

class _Responde extends http.BaseClient {
  _Responde(this.corpo);

  final String corpo;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final bytes = corpo.codeUnits;
    return http.StreamedResponse(
      Stream<List<int>>.value(bytes),
      200,
      headers: const <String, String>{'content-type': 'application/json'},
      contentLength: bytes.length,
    );
  }
}
