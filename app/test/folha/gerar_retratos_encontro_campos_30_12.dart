// GERADOR DOS RETRATOS DA FRENTE encontro-campos-30-12.
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem. Roda so quando chamado pelo
// nome, de dentro de `app/`:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/encontro-campos-30-12 \
//   BICHU_TEMA=claro \
//     flutter test test/folha/gerar_retratos_encontro_campos_30_12.dart
//
// Escreve em `$BICHU_PREVIAS_DIR/claro/<nome>.png`, a 3x:
//
// - `Marcar encontro` com os campos novos preenchidos (cliente, 30/12/2026:
//   *"inclua os campos"*): a tela INTEIRA numa janela alta, e os recortes de
//   cada bloco novo numa janela de 412 x 915 dp;
// - a pagina do evento da COMUNIDADE com os mesmos dados: o selo do valor, os
//   links, a idade e a estrutura do local.

import 'dart:convert';

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/telas/rede/criar_encontro.dart';
import 'package:bichu/telas/rede/encontro_da_rede.dart';
import 'package:bichu/widgets/bichu_field.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'massa_dos_retratos.dart';
import 'tema_do_retrato.dart';

const Size _tela = Size(412, 915);

/// A janela alta da tela INTEIRA: o formulario cabe sem rolar.
const Size _telaInteira = Size(412, 4400);

/// A rede dos retratos com o evento da comunidade levando entrada paga, links,
/// idade, area cercada e estrutura, como `Marcar encontro` passou a criar.
Future<http.Response> Function(http.Request) _rede() {
  final base = redeDosRetratos();
  return (http.Request req) async {
    if (req.method == 'GET' &&
        req.url.path == '/v1/network/events/encontro-na-praca') {
      final resposta = await base(req);
      final corpo = jsonDecode(resposta.body) as Map<String, dynamic>;
      corpo['origin'] = 'community';
      corpo['admission'] = <String, dynamic>{
        'kind': 'paid',
        'price': <String, dynamic>{
          'amount': 2500,
          'currency': 'BRL',
          'unit': 'per_pet',
        },
      };
      corpo['ticket_url'] = 'https://www.sympla.com.br/evento/encontro-na-praca';
      corpo['instagram_handle'] = 'bichu.app';
      corpo['instagram_url'] = 'https://www.instagram.com/bichu.app/';
      corpo['dog_age'] = 'from_4_months';
      corpo['fenced_off_leash_area'] = true;
      corpo['amenities'] = <String>['shade', 'benches', 'dog_water_fountain'];
      return json200(corpo);
    }
    return base(req);
  };
}

Future<void> _abrir(WidgetTester tester, Size tela) async {
  ligarOTema(tester);
  prepararAJanela(
    tester,
    largura: tela.width,
    altura: tela.height,
    densidade: densidadeDasTelas,
  );
  await abrirOApp(
    tester,
    rede: _rede(),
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

Future<void> _empilhar(WidgetTester tester, String rota) async {
  final contexto = tester.element(find.byType(Scaffold).first);
  GoRouter.of(contexto).push(rota);
  await _pulsar(tester);
}

Finder _lista(Type tela) => find
    .descendant(of: find.byType(tela), matching: find.byType(Scrollable))
    .first;

/// Rola a lista da tela [tela] ate [alvo] ficar a [folga] dp do alto.
Future<void> _trazer(
  WidgetTester tester,
  Finder alvo, {
  required Type tela,
  double folga = 140,
}) async {
  final lista = _lista(tela);
  // O alvo pode ter ficado ACIMA (o preenchimento rola ate o fim): volta ao
  // topo e desce, que e o unico sentido de `scrollUntilVisible` aqui.
  await _aoTopo(tester, tela);
  await tester.scrollUntilVisible(alvo, 300, scrollable: lista);
  await _pulsar(tester);
  final topo = tester.getRect(alvo.first).top;
  await tester.drag(lista, Offset(0, -(topo - folga)));
  await _pulsar(tester);
}

/// Volta a lista da tela [tela] ao topo.
Future<void> _aoTopo(WidgetTester tester, Type tela) async {
  for (var i = 0; i < 8; i++) {
    await tester.drag(_lista(tela), const Offset(0, 1500));
    await _pulsar(tester);
  }
}

Finder _campo(String rotulo) => find.descendant(
      of: find.byWidgetPredicate((w) => w is BichuField && w.rotulo == rotulo),
      matching: find.byType(EditableText),
    );

Future<void> _digitar(WidgetTester tester, String rotulo, String texto) async {
  await tester.scrollUntilVisible(
    _campo(rotulo),
    300,
    scrollable: _lista(TelaCriarEncontro),
  );
  await tester.enterText(_campo(rotulo), texto);
  await _pulsar(tester);
}

Future<void> _tocar(WidgetTester tester, Finder alvo) async {
  await tester.scrollUntilVisible(
    alvo,
    300,
    scrollable: _lista(TelaCriarEncontro),
  );
  await tester.ensureVisible(alvo);
  await _pulsar(tester);
  await tester.tap(alvo);
  await _pulsar(tester);
}

Finder _escolha(String rotulo) => find.widgetWithText(FilterChip, rotulo);

/// Preenche o formulario como uma pessoa faria, de cima para baixo, e tira o
/// foco no fim (o teclado fechado e o estado que a tela mostra ao rolar).
Future<void> _preencher(WidgetTester tester) async {
  await _digitar(tester, 'Nome do evento', 'Encontro de vizinhos na praça');
  await _digitar(
    tester,
    'O que vai acontecer',
    'Manhã de passeio, água fresca e conversa entre tutores.',
  );
  await _digitar(tester, 'Nome do lugar', 'Praça Benedito Calixto');
  await _digitar(tester, 'Bairro', 'Pinheiros');
  await _digitar(tester, 'Cidade', 'São Paulo');
  await _tocar(tester, _escolha('Pago'));
  await _digitar(tester, TelaCriarEncontro.rotuloDoValor, '25,00');
  await _tocar(tester, _escolha('por pet'));
  await _digitar(
    tester,
    TelaCriarEncontro.rotuloDoIngresso,
    'https://www.sympla.com.br/evento/encontro-na-praca',
  );
  await _digitar(
    tester,
    TelaCriarEncontro.rotuloDoInstagram,
    'https://www.instagram.com/bichu.app',
  );
  await _tocar(tester, _escolha('A partir de 4 meses'));
  await _tocar(tester, find.byKey(TelaCriarEncontro.chaveDaAreaCercada));
  await _tocar(tester, _escolha('Sombra'));
  await _tocar(tester, _escolha('Bancos'));
  await _tocar(tester, _escolha('Bebedouro para cachorros'));
  FocusManager.instance.primaryFocus?.unfocus();
  await _pulsar(tester);
}

Future<void> _retratar(WidgetTester tester, String nome) async {
  await _pulsar(tester);
  await deixarAsImagensChegarem(tester, assentar: false);
  await capturar(tester, subpasta: '.', nome: nome);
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

  testWidgets('marcar encontro, a tela inteira preenchida', (tester) async {
    await _abrir(tester, _telaInteira);
    await _empilhar(tester, Rotas.criarEncontroDaRede);
    await _preencher(tester);
    await _aoTopo(tester, TelaCriarEncontro);
    await _retratar(tester, '01-marcar-encontro-inteira');
    await _desmontar(tester);
  });

  testWidgets('marcar encontro, vazia (o estado de quem abre)', (tester) async {
    await _abrir(tester, _telaInteira);
    await _empilhar(tester, Rotas.criarEncontroDaRede);
    await _retratar(tester, '02-marcar-encontro-inteira-vazia');
    await _desmontar(tester);
  });

  testWidgets('marcar encontro, os recortes de cada bloco novo', (tester) async {
    await _abrir(tester, _tela);
    await _empilhar(tester, Rotas.criarEncontroDaRede);
    await _preencher(tester);

    await _trazer(
      tester,
      find.text(TelaCriarEncontro.tituloDaEntrada),
      tela: TelaCriarEncontro,
    );
    await _retratar(tester, '03-recorte-entrada-e-links');

    await _trazer(
      tester,
      find.text(TelaCriarEncontro.tituloDeQuemPodeIr),
      tela: TelaCriarEncontro,
    );
    await _retratar(tester, '04-recorte-para-quais-cachorros-idade');

    await _trazer(
      tester,
      find.text(TelaCriarEncontro.tituloDoLocal),
      tela: TelaCriarEncontro,
    );
    await _retratar(tester, '05-recorte-acessibilidade-e-estrutura');
    await _desmontar(tester);
  });

  testWidgets('marcar encontro, pago sem valor e link sem https', (tester) async {
    await _abrir(tester, _tela);
    await _empilhar(tester, Rotas.criarEncontroDaRede);
    await _digitar(tester, 'Nome do evento', 'Encontro de vizinhos na praça');
    await _digitar(
      tester,
      'O que vai acontecer',
      'Manhã de passeio, água fresca e conversa entre tutores.',
    );
    await _digitar(tester, 'Nome do lugar', 'Praça Benedito Calixto');
    await _digitar(tester, 'Bairro', 'Pinheiros');
    await _digitar(tester, 'Cidade', 'São Paulo');
    await _tocar(tester, _escolha('Pago'));
    FocusManager.instance.primaryFocus?.unfocus();
    await _trazer(
      tester,
      find.text(TelaCriarEncontro.tituloDaEntrada),
      tela: TelaCriarEncontro,
    );
    await _retratar(tester, '06-recorte-pago-sem-valor-sem-data');

    await _digitar(tester, TelaCriarEncontro.rotuloDoValor, '25,00');
    await _digitar(
      tester,
      TelaCriarEncontro.rotuloDoIngresso,
      'http://www.sympla.com.br/evento',
    );
    FocusManager.instance.primaryFocus?.unfocus();
    await _trazer(
      tester,
      find.text(TelaCriarEncontro.tituloDosLinks),
      tela: TelaCriarEncontro,
    );
    await _retratar(tester, '07-recorte-ingresso-sem-https');
    await _desmontar(tester);
  });

  testWidgets('pagina do evento da comunidade com os dados', (tester) async {
    await _abrir(tester, _tela);
    await _empilhar(tester, '/rede/encontros/encontro-na-praca');
    await _retratar(tester, '08-pagina-do-evento-topo-com-valor');

    await _trazer(tester, find.text('Links'), tela: TelaDoEncontro);
    await _retratar(tester, '09-pagina-do-evento-links');

    // A idade sai no mesmo quadro da estrutura: a pagina termina antes de
    // `Para quais cachorros` subir ate o alto, e um quadro separado repetiria
    // o 11 byte a byte.
    await _trazer(
      tester,
      find.text('Acessibilidade e estrutura'),
      tela: TelaDoEncontro,
    );
    await _retratar(tester, '11-pagina-do-evento-estrutura');
    await _desmontar(tester);
  });

  testWidgets('pagina do evento da comunidade, inteira', (tester) async {
    await _abrir(tester, const Size(412, 3000));
    await _empilhar(tester, '/rede/encontros/encontro-na-praca');
    await _retratar(tester, '12-pagina-do-evento-inteira');
    await _desmontar(tester);
  });
}
