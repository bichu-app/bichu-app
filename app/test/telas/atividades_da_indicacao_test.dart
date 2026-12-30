// AS ATIVIDADES DA INDICACAO, DE MULTIPLA ESCOLHA (cliente, 30/12/2026, cartao
// PERTO do Trello): a tela "Indicar um lugar/profissional" deixava escolher UMA
// atividade, e um lugar pode ter mais de uma -- veterinario E banho e tosa.
//
// O campo deixou de ser `SeletorDeLista` (escolha unica, numa folha) e passou a
// ser a fila de `FilterChip` que `criar_encontro.dart` ja usa para portes. O
// corpo passou a mandar `kinds`, a lista, na ordem em que a pessoa marcou.
//
// DESLIGAR PARA VER REPROVAR:
//  - em `corpoDaSugestao`, mandar `'kinds': [atividades.first.codigo]`: o
//    primeiro caso reprova com a lista de um;
//  - em `_SeletorDasAtividades`, trocar o `remove`/`add` por "limpa e poe so
//    esta": o segundo caso reprova com um chip marcado em vez de dois;
//  - em `_impedimento`, apagar a linha de `semAtividade`: o terceiro caso envia.
//
// Os tres desligamentos foram MEDIDOS em 30/12/2026, um de cada vez. O segundo
// derruba os tres casos: o primeiro sai so com `groomer`, e no terceiro tocar
// de novo em "Clínica" deixa de desmarcar, entao a indicacao sai.

import 'package:bichu/telas/perto/sugerir_profissional.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'ajuda_de_tela.dart';
import 'sugerir_profissional_test.dart'
    show
        abrirAPorta,
        abrirPerto,
        marcarAtividade,
        preencherOMinimo,
        redeDaIndicacao;

/// Os chips MARCADOS do campo de atividade, pelo rotulo.
List<String> _marcados(WidgetTester tester) {
  final chips = tester.widgetList<FilterChip>(
    find.descendant(
      of: find.byKey(const ValueKey<String>('indicar/atividade')),
      matching: find.byType(FilterChip),
    ),
  );
  return <String>[
    for (final chip in chips)
      if (chip.selected) (chip.label as Text).data ?? '',
  ];
}

Future<void> _enviar(WidgetTester tester) async {
  await tocar(tester, find.widgetWithText(BotaoPrimario, 'Enviar indicação'));
}

void main() {
  group('as atividades da indicação (multipla escolha)', () {
    testWidgets(
        'marcar duas atividades manda as DUAS em `kinds`, na ordem marcada',
        (tester) async {
      final enviados = <Map<String, dynamic>>[];
      await abrirPerto(tester, rede: redeDaIndicacao(enviados: enviados));
      await abrirAPorta(tester);
      // `preencherOMinimo` marca "Clínica"; o caso acrescenta "Banho e tosa".
      await preencherOMinimo(tester);
      await marcarAtividade(tester, 'Banho e tosa');
      await _enviar(tester);

      expect(enviados, hasLength(1), reason: 'REPROVA: nada foi enviado.');
      expect(
        enviados.single['kinds'],
        <String>['clinic', 'groomer'],
        reason: 'REPROVA: a pessoa marcou Clínica e depois Banho e tosa, e o '
            'corpo nao levou as duas, nessa ordem. A primeira e o `kind` que '
            'a entrada aprovada publica.',
      );
      expect(
        enviados.single.containsKey('kind'),
        isFalse,
        reason: 'O formulario de hoje manda so `kinds`: `kind` e o campo do '
            'APK publicado, e o servidor ignora `kind` quando `kinds` vem.',
      );
    });

    testWidgets('o seletor deixa marcar VARIAS, e tocar de novo desmarca',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDaIndicacao(enviados: <Map<String, dynamic>>[]),
      );
      await abrirAPorta(tester);

      await marcarAtividade(tester, 'Veterinário');
      await marcarAtividade(tester, 'Banho e tosa');
      expect(_marcados(tester), <String>['Veterinário', 'Banho e tosa']);

      await marcarAtividade(tester, 'Veterinário');
      expect(
        _marcados(tester),
        <String>['Banho e tosa'],
        reason: 'tocar no chip marcado desmarca, e o outro continua marcado',
      );
    });

    testWidgets('sem nenhuma atividade marcada, nada e enviado',
        (tester) async {
      final enviados = <Map<String, dynamic>>[];
      await abrirPerto(tester, rede: redeDaIndicacao(enviados: enviados));
      await abrirAPorta(tester);
      await preencherOMinimo(tester);
      // Desmarca a unica que `preencherOMinimo` marcou.
      await marcarAtividade(tester, 'Clínica');
      await _enviar(tester);

      expect(enviados, isEmpty,
          reason: 'REPROVA: a indicacao saiu sem atividade.');
    });

    testWidgets('o campo oferece as DEZ atividades, e diz que pode mais de uma',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDaIndicacao(enviados: <Map<String, dynamic>>[]),
      );
      await abrirAPorta(tester);
      await rolarAte(
        tester,
        find.byKey(const ValueKey<String>('indicar/atividade')),
      );

      expect(
        find.descendant(
          of: find.byKey(const ValueKey<String>('indicar/atividade')),
          matching: find.byType(FilterChip),
        ),
        findsNWidgets(10),
      );
      expect(find.text(TelaSugerirProfissional.ajudaDaAtividade), findsOneWidget);
    });
  });
}
