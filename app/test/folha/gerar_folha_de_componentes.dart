// GERADOR DA FOLHA DE COMPONENTES (17/12/2026).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem. Roda so quando chamado pelo
// nome, de dentro de `app/`:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/app-redesign-17-12 \
//   BICHU_DIRECAO=hoje \
//     flutter test test/folha/gerar_folha_de_componentes.dart
//
// Escreve em `$BICHU_PREVIAS_DIR/<direcao>/componentes/`.
//
// O QUE ELE PINTA: os componentes REAIS de `app/lib` (o tema e os widgets de
// `lib/widgets/`), cada um nos seus estados, com o nome e o estado escritos ao
// lado. Nada aqui e redesenhado: a prancha e o retrato do que o app pinta.
//
// A direcao visual e uma chave so, em `direcao.dart`. Ver a prosa de la.

import 'package:bichu/config/app_config.dart';
import 'package:flutter_test/flutter_test.dart';

import 'apoio_de_previa.dart';
import 'bancada.dart';
import 'direcao.dart';
import 'pranchas.dart';
import 'pranchas_dos_widgets.dart';
import 'quadros.dart';

void main() {
  setUpAll(() async {
    await carregarAsFontes();
    instalarAsFotos();
    // O `CarimboDoBuild` le a configuracao do processo. Endereco local de
    // teste: nenhuma peca da folha fala com rede de API.
    AppConfig.carregar(
      apiBaseUrlDeTeste: 'http://localhost:3000',
      versaoDoAppDeTeste: '1.0.0+2009',
      commitDoBuildDeTeste: '37019f7cbf31b3535727f0b537a9c4eb6fe9540a',
    );
  });
  tearDownAll(AppConfig.limparParaTeste);

  final pranchas = todasAsPranchas();

  for (final prancha in pranchas) {
    testWidgets('prancha ${prancha.arquivo}', (tester) async {
      ligarADirecao(direcaoPedida);
      await pintarAPrancha(tester, prancha);
    });
  }

  final quadros = todosOsQuadros();

  for (final quadro in quadros) {
    testWidgets('quadro ${quadro.arquivo}', (tester) async {
      ligarADirecao(direcaoPedida);
      await pintarOQuadro(tester, quadro);
    });
  }

  test('a contagem de pecas das pranchas', () {
    final total = pranchas.fold<int>(0, (soma, p) => soma + p.quantasPecas);
    // ignore: avoid_print
    print(
      'FOLHA: ${pranchas.length} pranchas com $total pecas, e '
      '${quadros.length} quadros',
    );
    for (final fora in foraDaFolha.entries) {
      // ignore: avoid_print
      print('FORA DA FOLHA: ${fora.key}: ${fora.value}');
    }
    // ignore: avoid_print
    print('FOTOS SERVIDAS: $fotosServidas');
    if (fotosQueFaltaram.isNotEmpty) {
      // ignore: avoid_print
      print('FOTOS QUE FALTARAM (404): ${fotosQueFaltaram.join(', ')}');
    }
  });
}
