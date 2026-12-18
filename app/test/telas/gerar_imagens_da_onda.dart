// O GERADOR DAS IMAGENS DA ONDA DO CABECALHO ILUSTRADO (16/12/2026).
//
// Ele existe porque **o cliente aprova pelas imagens**, e porque em
// 26/10/2026 um desenho ja reprovado foi reapresentado a ele justamente por
// ninguem ter visto nada em tela.
//
// ---------------------------------------------------------------------------
// COMO RODAR
// ---------------------------------------------------------------------------
//
//   cd app && BICHU_PREVIAS_DIR=/caminho/absoluto/da/pasta \
//     BICHU_PREVIAS_SUFIXO=depois \
//     flutter test test/telas/gerar_imagens_da_onda.dart
//
// `BICHU_PREVIAS_SUFIXO` e `antes` ou `depois`, e entra no nome do arquivo:
// `<tela>-antes.png` e `<tela>-depois.png`. O `antes` sai de um worktree na
// BASE da frente, com este mesmo arquivo copiado para la -- as duas imagens
// tem de vir do MESMO gerador, ou a comparacao mede o gerador e nao a tela.
//
// **ELE NAO E UM PORTAO, de proposito.** O nome nao termina em `_test.dart`:
// `flutter test` nao o descobre, a suite nao muda de contagem e nenhuma
// esteira passa a comparar pixel entre maquinas -- que e como uma imagem de
// referencia costuma apodrecer (a esteira roda Linux e esta maquina e macOS;
// a mesma fonte rasteriza diferente nos dois). E o mesmo arranjo de
// `gerar_imagem_do_cartao.dart`, de onde este arquivo tira o molde.
//
// ---------------------------------------------------------------------------
// O QUE O AMBIENTE DE TESTE ESTRAGA, E COMO CADA UM FOI RESOLVIDO
// ---------------------------------------------------------------------------
// 1. **A FONTE.** `flutter test` troca toda familia por uma fonte que desenha
//    RETANGULO no lugar de cada letra. Uma imagem assim nao mostra nada a
//    ninguem. As fontes do produto entram por `FontLoader`, e os glifos vem do
//    `MaterialIcons-Regular.otf` do SDK.
//
// 2. **A LEITURA DE ARQUIVO.** `File.readAsBytes()` NUNCA completa sob o
//    relogio falso do `AutomatedTestWidgetsFlutterBinding`. Por isso os bytes
//    entram por `readAsBytesSync` embrulhado em `Future.value`.
//
// 3. **O ASSET NAO PINTA SOZINHO.** `Image.asset` resolve o PNG/WebP por E/S
//    de verdade, que so anda dentro de `runAsync`. Sem o `runAsync` antes da
//    captura, a ilustracao sai como um buraco -- e um buraco numa imagem de
//    aprovacao le como "a imagem nao entrou", que e o oposto do que esta
//    entrega afirma. **E ESTE E O MOTIVO DO GUARDA DE BYTES LA EMBAIXO.**
//
// ---------------------------------------------------------------------------
// O QUE A IMAGEM NAO E
// ---------------------------------------------------------------------------
// **Nao e o aparelho dele.** E o mesmo widget, o mesmo tema e as mesmas fontes
// do produto, rasterizados pelo motor do Flutter em macOS, numa janela de
// 390x844 dp (iPhone 14 / Pixel 7 em dp). Tamanho de fonte do sistema, tema
// escuro e recorte de tela do aparelho dele NAO estao nestas imagens.

import 'dart:io';
import 'dart:ui' as ui;

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

/// A janela, em dp. 390x844 e um iPhone 14 / Pixel 7.
const double _largura = 390;
const double _altura = 844;

/// A densidade. 3 e a dos aparelhos que o produto mira.
const double _densidade = 3;

/// A altura do teclado nas variantes com teclado, em dp.
const double _teclado = 336;

// ===========================================================================
// AS FONTES
// ===========================================================================

Future<ByteData> _bytesDe(String caminho) {
  final arquivo = File(caminho);
  if (!arquivo.existsSync()) {
    throw StateError(
      'REPROVA: nao achei a fonte "$caminho" a partir de '
      '"${Directory.current.path}". Sem ela a imagem sai com retangulos no '
      'lugar das letras, e uma imagem assim nao mostra nada a ninguem.',
    );
  }
  return Future<ByteData>.value(
    ByteData.view(Uint8List.fromList(arquivo.readAsBytesSync()).buffer),
  );
}

Future<void> _carregarAsFontes() async {
  final raizDoSdk = Platform.environment['FLUTTER_ROOT'];
  if (raizDoSdk == null || raizDoSdk.isEmpty) {
    throw StateError(
      'REPROVA: `FLUTTER_ROOT` nao esta no ambiente. `flutter test` sempre a '
      'define; sem ela nao da para achar `MaterialIcons-Regular.otf`, e todo '
      'glifo sairia como um quadrado.',
    );
  }

  final deIcones = FontLoader('MaterialIcons')
    ..addFont(_bytesDe(
      '$raizDoSdk/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf',
    ));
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
}

// ===========================================================================
// A REDE DAS DEZ TELAS
// ===========================================================================

const String _idDoPet = '3f1d7a9e-0000-7000-8000-000000000001';

Map<String, dynamic> _pet() => <String, dynamic>{
      'id': _idDoPet,
      'name': 'Nina',
      'species': 'dog',
      'size': 'M',
      'status': 'active',
      'active_tag_count': 1,
      'photos': <Map<String, dynamic>>[],
      'open_case_id': null,
      'created_at': '2026-09-20T12:00:00Z',
    };

Map<String, dynamic> _me() => <String, dynamic>{
      'id': 'u-1',
      'email': 'marina@exemplo.com.br',
      'email_verified': true,
      'display_name': 'Marina',
      'phone_verified': false,
      'pending_profile_fields': <String>[],
      'can_open_lost_case': true,
    };

Future<http.Response> _rede(http.Request req) async {
  final String caminho = req.url.path;

  if (caminho.endsWith('/reference-data')) return json200(referenciaDeTeste());
  if (caminho == '/v1/me' && req.method == 'GET') return json200(_me());
  if (caminho == '/v1/pets' && req.method == 'GET') {
    return json200(<String, dynamic>{
      'items': <dynamic>[_pet()],
    });
  }
  if (caminho == '/v1/pets/$_idDoPet/delivery-address' && req.method == 'GET') {
    return http.Response(
      'null',
      200,
      headers: const <String, String>{'content-type': 'application/json'},
    );
  }
  if (caminho == '/v1/network/events' && req.method == 'GET') {
    return json200(<String, dynamic>{
      'items': <Map<String, dynamic>>[],
      'page': 1,
      'limit': 20,
      'total': 0,
      'effective_sort': 'proximos',
      'effective_when': 'upcoming',
      'applied_filters': <String, String>{'scope': 'all'},
    });
  }
  if (caminho == '/v1/directory/entries' && req.method == 'GET') {
    return json200(<String, dynamic>{
      'items': <Map<String, dynamic>>[],
      'page': 1,
      'limit': 20,
      'total': 0,
      'distance_available': false,
      'applied_filters': <String, String>{'scope': 'all'},
    });
  }
  return problema('not-found', 404);
}

// ===========================================================================
// A CAPTURA
// ===========================================================================

String get _pasta {
  final destino = Platform.environment['BICHU_PREVIAS_DIR'];
  if (destino == null || destino.isEmpty) {
    throw StateError(
      'REPROVA: defina `BICHU_PREVIAS_DIR` com o caminho ABSOLUTO da pasta a '
      'escrever. Este arquivo so existe para produzir as imagens; ficar verde '
      'sem escrever nada seria exatamente a aparencia de sucesso que ele '
      'existe para evitar.',
    );
  }
  return destino;
}

String get _sufixo {
  final s = Platform.environment['BICHU_PREVIAS_SUFIXO'];
  if (s != 'antes' && s != 'depois') {
    throw StateError(
      'REPROVA: `BICHU_PREVIAS_SUFIXO` tem de ser `antes` ou `depois`, e veio '
      '"$s". O sufixo entra no NOME do arquivo, e um nome errado troca as duas '
      'imagens na conversa com o cliente.',
    );
  }
  return s!;
}

/// Prepara a janela. Com [comTeclado], crava `viewInsets.bottom`.
void _janela(WidgetTester tester, {required bool comTeclado}) {
  tester.view.physicalSize = const Size(_largura * _densidade, _altura * _densidade);
  tester.view.devicePixelRatio = _densidade;
  if (comTeclado) {
    tester.view.viewInsets =
        const FakeViewPadding(bottom: _teclado * _densidade);
  }
  addTearDown(tester.view.reset);
  addTearDown(tester.view.resetViewInsets);
}

/// Captura a tela inteira e escreve o PNG.
Future<void> _capturar(WidgetTester tester, String nome) async {
  // OS ASSETS SO RESOLVEM DENTRO DE `runAsync`: ver o item 3 da prosa do topo.
  await tester.runAsync(() async {
    await Future<void>.delayed(const Duration(milliseconds: 600));
  });
  await tester.pumpAndSettle();

  final estouro = tester.takeException();
  if (estouro != null) {
    throw StateError(
      'REPROVA: a arvore estourou antes da captura de "$nome" ($estouro). A '
      'imagem sairia cortada, e imagem cortada e pior que imagem nenhuma: ela '
      'parece entrega.',
    );
  }

  Uint8List? png;
  await tester.runAsync(() async {
    final vista = tester.binding.renderViews.first;
    // `RenderObject.layer` e protegido, e o aviso do analisador esta CERTO para
    // codigo de produto: quem mexe na camada de fora do `RenderObject` costuma
    // estar contornando o pipeline. Aqui o alvo e exatamente a camada RAIZ, que
    // e a unica que contem a tela inteira ja composta, e nao existe caminho
    // publico ate ela. A alternativa seria um `RepaintBoundary` em volta da
    // tela, e ai a imagem deixaria de ser o que o aparelho desenha para ser o
    // que o teste montou. Este arquivo NAO e de produto nem roda na suite (o
    // nome nao termina em `_test.dart`): ele so existe para gerar as imagens de
    // aprovacao do cliente.
    // ignore: invalid_use_of_protected_member
    final camada = vista.layer! as OffsetLayer;
    // OS LIMITES VAO EM PIXEL FISICO, E NAO EM dp -- E ISTO CUSTOU UMA RODADA
    // INTEIRA DE IMAGENS ERRADAS. A camada raiz de um `RenderView` e uma
    // `TransformLayer` que JA CARREGA a escala da densidade, entao o espaco de
    // coordenadas dela e o do aparelho, nao o do layout. Pedir
    // `Offset.zero & vista.size` (390x844 dp) recortava o canto superior
    // esquerdo de 390x844 PIXELS -- 130x281 dp -- e ampliava por 3: as doze
    // imagens sairam com a seta de voltar ocupando um quarto da tela, e todas
    // passaram pelo guarda de bytes, porque arquivo ampliado e GRANDE.
    //
    // Com os limites em pixel fisico, `pixelRatio` tem de ser 1: a densidade
    // ja esta na transformacao.
    final imagem = await camada.toImage(
      Offset.zero & tester.view.physicalSize,
      pixelRatio: 1,
    );
    final dados = await imagem.toByteData(format: ui.ImageByteFormat.png);
    png = dados!.buffer.asUint8List();
  });

  // O GUARDA CONTRA ESCREVER UM ARQUIVO VAZIO OU BRANCO. Um PNG de poucos KB
  // nesta area e tela em branco, e tela em branco e o jeito mais facil de este
  // arquivo mentir: ele escreveria o arquivo, sairia verde, e o cliente
  // olharia para nada.
  if (png == null || png!.length < 20000) {
    throw StateError(
      'REPROVA: o PNG de "$nome" saiu com ${png?.length ?? 0} bytes. Numa '
      'janela de ${_largura.toInt()}x${_altura.toInt()} dp a 3x isso e tela em '
      'branco ou quase.',
    );
  }

  final destino = '$_pasta/$nome-$_sufixo.png';
  Directory(_pasta).createSync(recursive: true);
  File(destino).writeAsBytesSync(png!);
  // ignore: avoid_print
  print('IMAGEM ESCRITA: $destino (${png!.length} bytes)');
}

// ===========================================================================
// AS ABERTURAS
// ===========================================================================

Future<void> _cadastrarIdentificacao(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede);
  await irPara(tester, Rotas.cadastrarPet);
}

Future<void> _cadastrarFoto(WidgetTester tester) async {
  await abrirOApp(
    tester,
    rede: _rede,
    camera: CameraDeTeste(EstadoDaPermissao.concedida),
  );
  await irPara(tester, Rotas.cadastrarPetFoto, extra: rascunhoParaFoto());
}

Future<void> _cadastrarSinais(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede);
  await irPara(tester, Rotas.cadastrarPetSinais, extra: rascunhoParaFoto());
}

Future<void> _solicitarPlaquinha(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
  await irPara(tester, Rotas.solicitarPlaquinha, extra: _idDoPet);
}

Future<void> _enderecoDeEntrega(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
  await irPara(tester, Rotas.enderecoDeEntregaDoPet(_idDoPet));
}

/// `Criar conta` GANHA UMA VERSAO DE TERMOS ANTES DE SER ABERTA, e o motivo
/// e a imagem.
///
/// `abrirOApp` nao expoe `versaoDosTermosDeTeste`, entao
/// `AppConfig.versaoDosTermos` chega NULA e a tela monta, com razao, a faixa
/// vermelha *"Nao conseguimos registrar o aceite dos termos nesta versao do
/// app"*. Aquela faixa e um estado real da tela e esta certa no app -- mas
/// numa imagem de APROVACAO ela e ruido que convida a uma reprovacao pelo
/// motivo errado: o cliente olharia um alerta vermelho e nao a decoracao que
/// ele pediu.
///
/// `AppConfig.carregar` so sobrescreve o singleton, e a tela le
/// `AppConfig.instancia` no `build`. Entao carregar de novo DEPOIS de
/// `abrirOApp` e antes de empilhar a rota poe a tela no estado em que ela roda
/// no aparelho dele, sem montar o app a mao -- montar a mao perderia as portas
/// falsas de aparelho que `abrirOApp` injeta, e a primeira tentativa morreu
/// exatamente assim (`MissingPluginException` em `checkPermission`).
Future<void> _criarConta(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede);
  AppConfig.carregar(
    apiBaseUrlDeTeste: urlBaseDeTeste,
    versaoDosTermosDeTeste: '2026-09-01',
  );
  await irPara(tester, Rotas.criarConta);
}


Future<void> _dadosPessoais(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
  await irPara(tester, Rotas.dadosPessoais);
}

Future<void> _publicarNoMural(WidgetTester tester) async {
  await abrirOApp(
    tester,
    rede: _rede,
    deposito: depositoLogado(),
    camera: CameraDeTeste(
      EstadoDaPermissao.concedida,
      foto: fotoEscolhidaDeTeste,
    ),
  );
  await irPara(tester, Rotas.publicarNoMural);
}

Future<void> _criarEncontro(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
  await irPara(tester, Rotas.criarEncontroDaRede);
}

Future<void> _sugerirProfissional(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
  await irPara(tester, Rotas.sugerirProfissional);
}

typedef _Abertura = Future<void> Function(WidgetTester);

/// As dez telas, com o nome que entra no arquivo.
const List<String> _nomes = <String>[
  'cadastrar-identificacao',
  'cadastrar-foto',
  'cadastrar-sinais',
  'solicitar-plaquinha',
  'endereco-de-entrega',
  'criar-conta',
  'dados-pessoais',
  'publicar-no-mural',
  'criar-encontro',
  'sugerir-profissional',
];

final List<_Abertura> _aberturas = <_Abertura>[
  _cadastrarIdentificacao,
  _cadastrarFoto,
  _cadastrarSinais,
  _solicitarPlaquinha,
  _enderecoDeEntrega,
  _criarConta,
  _dadosPessoais,
  _publicarNoMural,
  _criarEncontro,
  _sugerirProfissional,
];

void main() {
  for (int i = 0; i < _nomes.length; i++) {
    final nome = _nomes[i];
    final abrir = _aberturas[i];

    testWidgets('imagem de $nome', (tester) async {
      _janela(tester, comTeclado: false);
      await _carregarAsFontes();
      await abrir(tester);
      await _capturar(tester, nome);
    });
  }

  // AS DUAS COM O TECLADO ABERTO, e nao uma: sao as duas telas em que o
  // teclado ja foi defeito medido. `Endereco de entrega` e a de maior risco da
  // onda (o grupo G de `endereco_de_entrega_do_pet_test.dart` mede o alcance
  // do ultimo campo), e `Meus dados` e a tela do relato do cliente no iPhone
  // dele: *"o teclado vem aberto o que impede de clicar no botao de salvar"*.
  //
  // ELAS SAO A PROVA VISUAL DE QUE A DECORACAO SAI. O portao
  // `cabecalho_ilustrado_nos_formularios_test.dart` ja mede isso nas dez, mas
  // o cliente aprova por imagem, e "some com o teclado" e exatamente o tipo de
  // afirmacao que ele nao tem como conferir lendo um placar.
  testWidgets('imagem de endereco-de-entrega COM TECLADO', (tester) async {
    _janela(tester, comTeclado: true);
    await _carregarAsFontes();
    await _enderecoDeEntrega(tester);
    await _capturar(tester, 'endereco-de-entrega-com-teclado');
  });

  testWidgets('imagem de dados-pessoais COM TECLADO', (tester) async {
    _janela(tester, comTeclado: true);
    await _carregarAsFontes();
    await _dadosPessoais(tester);
    await _capturar(tester, 'dados-pessoais-com-teclado');
  });
}
