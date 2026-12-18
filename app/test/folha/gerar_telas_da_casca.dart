// GERADOR DAS TELAS DA CASCA COMO ESTAO HOJE (17/12/2026).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem. Roda so quando chamado pelo
// nome, de dentro de `app/`:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/app-redesign-17-12 \
//   BICHU_DIRECAO=hoje \
//     flutter test test/folha/gerar_telas_da_casca.dart
//
// Escreve em `$BICHU_PREVIAS_DIR/<direcao>/telas/`, 390 x 844 dp a 3x.
//
// O QUE ELE PINTA: o `BichuApp` INTEIRO (roteador, casca, tema, portoes), com
// uma rede falsa (`massa_da_casca.dart`). Nenhuma tela e montada solta: a
// barra de baixo, a barra de topo e o corpo sao os que o aparelho pinta.
//
// A direcao visual e uma chave so, em `direcao.dart`. Ver a prosa de la.

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/theme/direcao_de_previa.dart';
import 'package:bichu/widgets/barra_de_listagem.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'direcao.dart';
import 'massa_da_casca.dart';

/// Abre o app na janela do celular.
Future<void> _abrir(
  WidgetTester tester, {
  Cenario cenario = const Cenario(),
  bool logado = true,
}) async {
  ligarADirecao(direcaoPedida);
  prepararAJanela(
    tester,
    largura: larguraDoCelular,
    altura: alturaDoCelular,
    densidade: densidadeDasTelas,
  );
  await abrirOApp(
    tester,
    rede: redeDaCasca(cenario),
    deposito: logado
        ? depositoLogado(nome: 'Marina Duarte', fotoUrl: foto('avatar-1.webp'))
        : null,
    localizacao: LocalizacaoDeTeste(PermissaoDeLocalizacao.negada),
  );
  // `abrirOApp` nao expoe a versao dos termos, e sem ela a tela de entrar e a
  // de criar conta montam a faixa vermelha de "nao conseguimos registrar o
  // aceite". E um estado real, mas nao e o que o aparelho de producao pinta.
  AppConfig.carregar(
    apiBaseUrlDeTeste: urlBaseDeTeste,
    versaoDosTermosDeTeste: '2026-09-01',
  );
  addTearDown(AppConfig.limparParaTeste);
}

Future<void> _capturar(WidgetTester tester, String nome) async {
  await deixarAsImagensChegarem(tester);
  await capturar(tester, subpasta: 'telas', nome: nome);
}

void main() {
  setUpAll(() async {
    await carregarAsFontes();
    instalarAsFotos();
    final dados = await QrPainter(
      data: 'https://bichu.app/t/BCH7A7K2',
      version: QrVersions.auto,
      gapless: true,
    ).toImageData(600);
    pngDoQr = dados?.buffer.asUint8List();
    if (pngDoQr == null) {
      throw StateError(
        'REPROVA: o QR da plaquinha nao foi pintado. A pagina do pet sairia '
        'com o aviso de falha no lugar da imagem.',
      );
    }
  });

  testWidgets('01 aba Pets', (tester) async {
    await _abrir(tester);
    await abrirAAba(tester, 'Pets');
    await _capturar(tester, '01-aba-pets');
  });

  // SO NA DIRECAO NOVA: a mesma tela com os cinco icones da marca na barra de
  // baixo, para o cliente comparar com a de glifos. O retrato `hoje` nao
  // ganha tela.
  if (direcaoPedida != 'hoje') {
    testWidgets('01 aba Pets, icones da marca', (tester) async {
      BancadaDePrevia.iconesDaMarcaNaBarra = true;
      addTearDown(() => BancadaDePrevia.iconesDaMarcaNaBarra = false);
      await _abrir(tester);
      await abrirAAba(tester, 'Pets');
      await _capturar(tester, '01-aba-pets-icones-da-marca');
    });
  }

  testWidgets('02 aba Rede', (tester) async {
    await _abrir(tester);
    await abrirAAba(tester, 'Rede');
    await _capturar(tester, '02-aba-rede-eventos');
  });

  testWidgets('03 aba Mural', (tester) async {
    await _abrir(tester);
    await abrirAAba(tester, 'Mural');
    await _capturar(tester, '03-aba-mural');
  });

  testWidgets('04 aba Loja', (tester) async {
    await _abrir(tester);
    await abrirAAba(tester, 'Loja');
    await _capturar(tester, '04-aba-loja');
  });

  testWidgets('05 aba AuAu', (tester) async {
    await _abrir(tester);
    await abrirAAba(tester, 'AuAu');
    await _capturar(tester, '05-aba-auau');
  });

  testWidgets('06 perfil, no lugar da gaveta', (tester) async {
    await _abrir(tester);
    await irParaAConta(tester);
    await _capturar(tester, '06-perfil-no-lugar-da-gaveta');
  });

  testWidgets('07 detalhe do pet', (tester) async {
    await _abrir(tester);
    await irPara(tester, Rotas.detalheDoPetDe(idDoPet));
    await _capturar(tester, '07-detalhe-do-pet');
  });

  testWidgets('08 listagem com busca e filtro', (tester) async {
    await _abrir(tester);
    await abrirAComunidade(tester);
    await _capturar(tester, '08-listagem-com-busca-e-filtro');

    final gatilho = find.byType(GatilhoDeRecorteNoCorpo);
    if (gatilho.evaluate().isEmpty) {
      throw StateError(
        'REPROVA: a listagem nao tem gatilho de filtro na tela. A imagem da '
        'folha de filtros sairia igual a da listagem.',
      );
    }
    religarASombraDaDirecao();
    await tester.tap(gatilho.first);
    await tester.pumpAndSettle();
    await _capturar(tester, '09-listagem-folha-de-filtros');
  });

  testWidgets('10 estado vazio', (tester) async {
    await _abrir(tester, cenario: const Cenario(semPerdidos: true));
    await abrirAAba(tester, 'Pets');
    await _capturar(tester, '10-estado-vazio');
  });

  testWidgets('11 estado de erro', (tester) async {
    await _abrir(tester, cenario: const Cenario(perdidosFalham: true));
    await abrirAAba(tester, 'Pets');
    await _capturar(tester, '11-estado-de-erro');
  });

  testWidgets('12 entrar', (tester) async {
    await _abrir(tester, logado: false);
    await irPara(tester, Rotas.entrar);
    await _capturar(tester, '12-entrar');
  });

  testWidgets('13 aba sem conta', (tester) async {
    await _abrir(tester, logado: false);
    await abrirAAba(tester, 'Mural');
    await _capturar(tester, '13-aba-mural-sem-conta');
  });

  test('o que a massa nao cobriu', () {
    // ignore: avoid_print
    print('FOTOS SERVIDAS: $fotosServidas');
    for (final faltou in fotosQueFaltaram) {
      // ignore: avoid_print
      print('FOTO QUE FALTOU (404): $faltou');
    }
    for (final pedido in pedidosSemResposta.toList()..sort()) {
      // ignore: avoid_print
      print('REDE SEM RESPOSTA: $pedido');
    }
    // ignore: avoid_print
    print(
      'ENDERECOS ATENDIDOS: ${(pedidosAtendidos.toSet().toList()..sort()).join(', ')}',
    );
  });
}
