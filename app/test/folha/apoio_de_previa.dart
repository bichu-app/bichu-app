// APOIO DOS GERADORES DA FOLHA DE COMPONENTES E DAS TELAS DA CASCA (17/12/2026).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem.
//
// O molde e `test/telas/gerar_imagens_da_onda.dart`, e as tres licoes dele
// valem aqui sem mudanca:
//
// 1. A FONTE. `flutter test` troca toda familia por uma que desenha retangulo
//    no lugar de cada letra. As fontes do produto entram por `FontLoader`, e a
//    falta de qualquer arquivo REPROVA.
// 2. A LEITURA DE ARQUIVO. `File.readAsBytes()` nunca completa sob o relogio
//    falso do binding de teste. Tudo aqui le com `readAsBytesSync`.
// 3. A CAPTURA. A camada raiz do `RenderView` ja carrega a escala da
//    densidade: os limites vao em pixel fisico e `pixelRatio` e 1.
//
// E uma quarta, que e desta frente:
//
// 4. A IMAGEM DE REDE. O binding de teste instala um `HttpOverrides` que
//    responde 400 a tudo, e toda foto sairia como o glifo de falha. Um retrato
//    do app em que nenhuma foto carrega nao e o app de hoje. [instalarAsFotos]
//    troca o cliente por um que serve as fotos do proprio repositorio
//    (`web/src/assets/fotos/`), pelo NOME do arquivo no fim do endereco. Nome
//    que nao existe responde 404, e a tela pinta a falha de verdade.

import 'dart:async';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'direcao.dart';

/// A janela do celular, em dp. 390x844 e um iPhone 14 / Pixel 7.
const double larguraDoCelular = 390;
const double alturaDoCelular = 844;

/// A densidade das telas. 3 e a dos aparelhos que o produto mira.
const double densidadeDasTelas = 3;

/// A densidade das pranchas. 2 basta para ler o rotulo e mantem a prancha
/// longa abaixo do teto de textura do motor.
const double densidadeDasPranchas = 2;

// ===========================================================================
// ONDE AS IMAGENS SAO ESCRITAS
// ===========================================================================

/// A pasta da direcao em uso: `$BICHU_PREVIAS_DIR/<direcao>`.
String get pastaDaDirecao {
  final destino = Platform.environment['BICHU_PREVIAS_DIR'];
  if (destino == null || destino.isEmpty) {
    throw StateError(
      'REPROVA: defina `BICHU_PREVIAS_DIR` com o caminho ABSOLUTO da pasta a '
      'escrever. Este arquivo so existe para produzir as imagens; ficar verde '
      'sem escrever nada seria a aparencia de sucesso que ele existe para '
      'evitar.',
    );
  }
  if (destino.startsWith('/tmp') || destino.startsWith('/private/tmp')) {
    throw StateError(
      'REPROVA: `BICHU_PREVIAS_DIR` aponta para o temporario do sistema '
      '("$destino"), que a maquina apaga sem aviso. Use um caminho duravel.',
    );
  }
  return '$destino/$direcaoPedida';
}

// ===========================================================================
// AS FONTES
// ===========================================================================

Future<ByteData> _bytesDe(String caminho) {
  final arquivo = File(caminho);
  if (!arquivo.existsSync()) {
    throw StateError(
      'REPROVA: nao achei a fonte "$caminho" a partir de '
      '"${Directory.current.path}". Sem ela a imagem sai com retangulos no '
      'lugar das letras. Rode de dentro de `app/`.',
    );
  }
  return Future<ByteData>.value(
    ByteData.view(Uint8List.fromList(arquivo.readAsBytesSync()).buffer),
  );
}

/// A monoespacada que faz as vezes da do aparelho nas imagens.
const String monoespacadaDoSistema = '/System/Library/Fonts/SFNSMono.ttf';

/// Carrega Inter, Plus Jakarta Sans, os glifos do Material e a monoespacada.
Future<void> carregarAsFontes() async {
  final raizDoSdk = Platform.environment['FLUTTER_ROOT'];
  if (raizDoSdk == null || raizDoSdk.isEmpty) {
    throw StateError(
      'REPROVA: `FLUTTER_ROOT` nao esta no ambiente. `flutter test` sempre a '
      'define; sem ela nao da para achar `MaterialIcons-Regular.otf`, e todo '
      'glifo sairia como um quadrado.',
    );
  }

  final deIcones = FontLoader('MaterialIcons')
    ..addFont(
      _bytesDe(
        '$raizDoSdk/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf',
      ),
    );
  await deIcones.load();

  final inter = FontLoader('Inter');
  for (final peso in <String>['Regular', 'Medium', 'SemiBold', 'Bold']) {
    inter.addFont(_bytesDe('assets/fonts/Inter-$peso.ttf'));
  }
  await inter.load();

  final jakarta = FontLoader('Plus Jakarta Sans');
  for (final peso in <String>['Bold', 'ExtraBold']) {
    jakarta.addFont(_bytesDe('assets/fonts/PlusJakartaSans-$peso.ttf'));
  }
  await jakarta.load();

  // A FAMILIA `monospace`. O produto pede a monoespacada DO SISTEMA em dois
  // lugares (numero do pedido e codigo de rastreio), e no aparelho quem
  // responde e o Android. Aqui responde a do macOS, que e o que esta maquina
  // tem: a letra NAO e a do aparelho, so deixa de ser um retangulo preto. Sem
  // o arquivo a imagem sai com o retangulo, e o gerador avisa.
  final mono = File(monoespacadaDoSistema);
  if (mono.existsSync()) {
    final deMono = FontLoader('monospace')
      ..addFont(_bytesDe(monoespacadaDoSistema));
    await deMono.load();
  } else {
    // ignore: avoid_print
    print(
      'AVISO: sem "$monoespacadaDoSistema". Texto em `monospace` sai como '
      'retangulo nas imagens.',
    );
  }
}

// ===========================================================================
// AS FOTOS
// ===========================================================================

/// O endereco de uma foto de teste. O ULTIMO segmento e o nome do arquivo em
/// `web/src/assets/fotos/`.
String foto(String arquivo) => 'https://fotos.previa.bichu/$arquivo';

/// A pasta das fotos, a partir de `app/`.
const String pastaDasFotos = '../web/src/assets/fotos';

/// Quantas fotos o cliente falso serviu. O gerador confere contra zero: massa
/// com foto e nenhuma foto servida e a bancada sem a fiacao que ela afirma ter.
int fotosServidas = 0;

/// Os nomes pedidos que nao existem na pasta. Cada um virou um 404.
final Set<String> fotosQueFaltaram = <String>{};

/// Troca o cliente HTTP do isolado por um que serve as fotos do repositorio.
///
/// Chame DEPOIS de o binding existir (dentro de `testWidgets`): o binding de
/// teste instala o proprio `HttpOverrides` ao nascer, e o ultimo a escrever
/// vence.
void instalarAsFotos() {
  if (!Directory(pastaDasFotos).existsSync()) {
    throw StateError(
      'REPROVA: nao achei "$pastaDasFotos" a partir de '
      '"${Directory.current.path}". As fotos da massa moram no site do '
      'proprio repositorio; sem a pasta toda foto viraria o glifo de falha.',
    );
  }
  HttpOverrides.global = _FotosDoRepositorio();
}

class _FotosDoRepositorio extends HttpOverrides {
  @override
  HttpClient createHttpClient(SecurityContext? context) => _ClienteDeFotos();
}

class _ClienteDeFotos implements HttpClient {
  @override
  bool autoUncompress = true;

  @override
  Duration? connectionTimeout;

  @override
  Duration idleTimeout = const Duration(seconds: 15);

  @override
  int? maxConnectionsPerHost;

  @override
  String? userAgent;

  @override
  Future<HttpClientRequest> getUrl(Uri url) async => _PedidoDeFoto(url);

  @override
  Future<HttpClientRequest> openUrl(String method, Uri url) async =>
      _PedidoDeFoto(url);

  @override
  Future<HttpClientRequest> get(String host, int port, String path) async =>
      _PedidoDeFoto(Uri(scheme: 'https', host: host, port: port, path: path));

  @override
  void close({bool force = false}) {}

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _PedidoDeFoto implements HttpClientRequest {
  _PedidoDeFoto(this.uri);

  @override
  final Uri uri;

  @override
  final HttpHeaders headers = _Cabecalhos();

  @override
  bool followRedirects = true;

  @override
  int maxRedirects = 5;

  @override
  int contentLength = -1;

  @override
  bool persistentConnection = true;

  @override
  bool bufferOutput = true;

  @override
  Future<dynamic> addStream(Stream<List<int>> stream) => stream.drain<void>();

  @override
  void add(List<int> data) {}

  @override
  Future<HttpClientResponse> close() async => _RespostaDeFoto(uri);

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _Cabecalhos implements HttpHeaders {
  @override
  void add(String name, Object value, {bool preserveHeaderCase = false}) {}

  @override
  void set(String name, Object value, {bool preserveHeaderCase = false}) {}

  @override
  void forEach(void Function(String name, List<String> values) action) {}

  @override
  String? value(String name) => null;

  @override
  List<String>? operator [](String name) => null;

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _RespostaDeFoto extends Stream<List<int>> implements HttpClientResponse {
  _RespostaDeFoto(Uri uri) : _bytes = _ler(uri);

  final Uint8List? _bytes;

  static Uint8List? _ler(Uri uri) {
    final nome = uri.pathSegments.isEmpty ? '' : uri.pathSegments.last;
    final arquivo = File('$pastaDasFotos/$nome');
    if (nome.isEmpty || !arquivo.existsSync()) {
      fotosQueFaltaram.add(uri.toString());
      return null;
    }
    fotosServidas += 1;
    return arquivo.readAsBytesSync();
  }

  @override
  int get statusCode => _bytes == null ? HttpStatus.notFound : HttpStatus.ok;

  @override
  int get contentLength => _bytes?.length ?? 0;

  @override
  HttpClientResponseCompressionState get compressionState =>
      HttpClientResponseCompressionState.notCompressed;

  @override
  final HttpHeaders headers = _Cabecalhos();

  @override
  bool get isRedirect => false;

  @override
  bool get persistentConnection => false;

  @override
  String get reasonPhrase => _bytes == null ? 'Not Found' : 'OK';

  @override
  List<RedirectInfo> get redirects => const <RedirectInfo>[];

  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int> event)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) {
    final bytes = _bytes;
    return Stream<List<int>>.fromIterable(<List<int>>[?bytes]).listen(
      onData,
      onError: onError,
      onDone: onDone,
      cancelOnError: cancelOnError,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

// ===========================================================================
// A JANELA E A CAPTURA
// ===========================================================================

/// Prepara a janela em dp, na densidade pedida.
void prepararAJanela(
  WidgetTester tester, {
  required double largura,
  required double altura,
  required double densidade,
  double teclado = 0,
}) {
  tester.view.physicalSize = Size(largura * densidade, altura * densidade);
  tester.view.devicePixelRatio = densidade;
  if (teclado > 0) {
    tester.view.viewInsets = FakeViewPadding(bottom: teclado * densidade);
  }
  addTearDown(tester.view.reset);
  addTearDown(tester.view.resetViewInsets);
}

/// Deixa asset e foto de rede resolverem. Os dois decodificam por E/S de
/// verdade, que so anda dentro de `runAsync`.
///
/// Com [assentar] falso a arvore nao e esperada ate parar: prancha com
/// indicador de progresso ou esqueleto nunca para, e `pumpAndSettle` estouraria
/// o prazo.
Future<void> deixarAsImagensChegarem(
  WidgetTester tester, {
  bool assentar = true,
}) async {
  for (var volta = 0; volta < 3; volta++) {
    await tester.runAsync(() async {
      await Future<void>.delayed(const Duration(milliseconds: 250));
    });
    if (assentar) {
      await tester.pumpAndSettle();
    } else {
      await tester.pump(const Duration(milliseconds: 120));
    }
  }
}

/// Captura a janela inteira e escreve `<pastaDaDirecao>/<subpasta>/<nome>.png`.
///
/// [minimoDeBytes] e o guarda contra escrever tela em branco: um PNG pequeno
/// demais para a area e arvore que nao pintou.
Future<String> capturar(
  WidgetTester tester, {
  required String subpasta,
  required String nome,
  int minimoDeBytes = 20000,
}) async {
  final estouro = tester.takeException();
  if (estouro != null) {
    throw StateError(
      'REPROVA: a arvore estourou antes da captura de "$nome" ($estouro). A '
      'imagem sairia cortada, e imagem cortada parece entrega.',
    );
  }

  Uint8List? png;
  await tester.runAsync(() async {
    final vista = tester.binding.renderViews.first;
    // A camada raiz e a unica que contem a janela inteira ja composta, com
    // dialogo, folha e snackbar por cima. Nao ha caminho publico ate ela, e
    // este arquivo nao e de produto nem roda na suite.
    // ignore: invalid_use_of_protected_member
    final camada = vista.layer! as OffsetLayer;
    final imagem = await camada.toImage(
      Offset.zero & tester.view.physicalSize,
      pixelRatio: 1,
    );
    final dados = await imagem.toByteData(format: ui.ImageByteFormat.png);
    png = dados!.buffer.asUint8List();
  });

  // A captura e o ULTIMO passo de cada caso. A direcao nova liga a sombra de
  // verdade (`direcao.dart`), e o `flutter test` reprova o caso que termina
  // com uma variavel de depuracao de pintura fora do lugar: a conferencia roda
  // ANTES dos `addTearDown`. A imagem ja esta composta; devolve aqui. No
  // retrato `hoje` a variavel nunca saiu do lugar, e esta linha nao muda nada.
  debugDisableShadows = true;

  final bytes = png;
  if (bytes == null || bytes.length < minimoDeBytes) {
    throw StateError(
      'REPROVA: o PNG de "$nome" saiu com ${bytes?.length ?? 0} bytes, abaixo '
      'do piso de $minimoDeBytes. Isso e janela em branco ou quase.',
    );
  }

  final pasta = '$pastaDaDirecao/$subpasta';
  Directory(pasta).createSync(recursive: true);
  final destino = '$pasta/$nome.png';
  File(destino).writeAsBytesSync(bytes);
  // ignore: avoid_print
  print('IMAGEM ESCRITA: $destino (${bytes.length} bytes)');
  return destino;
}
