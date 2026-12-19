// O EVENTO CRIADO PELO APP: PORTES, VACINACAO E O QUE LEVAR (Trello, REDE |
// APP, 18/12/2026).
//
// Cliente: *"CADASTRO PELO USUARIO: nao aparece todos os campos que nem no
// backoffice (...) preenchimento se e so para cachorros grandes ou pequenos,
// se precisa estar vacinado ou nao, o que precisa levar..."*.
//
// O servidor ja aceitava `accepted_sizes`, `vaccination_required` e
// `bring_items` em `CommunityNetworkEventInput`, e a pagina do evento ja os
// mostra; faltava o formulario do app. Gratuito ou pago e o link de convite
// ou Instagram NAO entram: estao pendentes de decisao do cliente.

import 'package:bichu/telas/rede/criar_encontro.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'ajuda_de_tela.dart';
import 'criar_encontro_test.dart'
    show abrirAgenda, abrirAPorta, corpoDoFormulario, preencherOMinimo,
        redeDaCriacao;

Finder _escolha(String rotulo) => find.widgetWithText(FilterChip, rotulo);

Future<void> _tocarNaEscolha(WidgetTester tester, Finder alvo) async {
  await rolarAte(tester, alvo, scrollable: corpoDoFormulario);
  await tester.ensureVisible(alvo);
  await tester.pumpAndSettle();
  await tester.tap(alvo);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('sem mexer: todos os portes, vacinacao exigida, nada a levar',
      (tester) async {
    final enviados = <Map<String, dynamic>>[];
    await abrirAgenda(tester, rede: redeDaCriacao(enviados: enviados));
    await abrirAPorta(tester);
    await preencherOMinimo(tester);

    for (final rotulo in <String>[
      TelaCriarEncontro.rotuloDosPortes,
      TelaCriarEncontro.rotuloDaVacinacao,
      TelaCriarEncontro.rotuloDoQueLevar,
    ]) {
      await rolarAte(tester, find.text(rotulo), scrollable: corpoDoFormulario);
      expect(
        find.text(rotulo),
        findsOneWidget,
        reason: 'REPROVA: o formulario do app nao tem "$rotulo".',
      );
    }

    await tocar(tester, find.widgetWithText(BotaoPrimario, 'Criar evento'));
    final corpo = enviados.single;
    expect(corpo['accepted_sizes'], <String>['P', 'M', 'G', 'GG']);
    expect(corpo['vaccination_required'], isTrue);
    expect(corpo.containsKey('bring_items'), isFalse);
  });

  testWidgets('o que a pessoa marca vai no corpo do POST', (tester) async {
    final enviados = <Map<String, dynamic>>[];
    await abrirAgenda(tester, rede: redeDaCriacao(enviados: enviados));
    await abrirAPorta(tester);
    await preencherOMinimo(tester);

    await _tocarNaEscolha(tester, _escolha('Gigante'));
    await _tocarNaEscolha(tester, _escolha('Grande'));
    await _tocarNaEscolha(
      tester,
      find.byKey(TelaCriarEncontro.chaveDaVacinacao),
    );
    await _tocarNaEscolha(tester, _escolha('Água'));
    await _tocarNaEscolha(tester, _escolha('Guia'));

    await tocar(tester, find.widgetWithText(BotaoPrimario, 'Criar evento'));
    final corpo = enviados.single;
    expect(
      corpo['accepted_sizes'],
      <String>['P', 'M'],
      reason: 'REPROVA: os portes marcados nao foram no corpo.',
    );
    expect(corpo['vaccination_required'], isFalse);
    expect(corpo['bring_items'], <String>['water', 'leash']);
  });

  testWidgets('o ultimo porte marcado nao desmarca: o contrato pede um ou mais',
      (tester) async {
    final enviados = <Map<String, dynamic>>[];
    await abrirAgenda(tester, rede: redeDaCriacao(enviados: enviados));
    await abrirAPorta(tester);
    await preencherOMinimo(tester);

    for (final porte in <String>['Pequeno', 'Médio', 'Grande', 'Gigante']) {
      await _tocarNaEscolha(tester, _escolha(porte));
    }

    await tocar(tester, find.widgetWithText(BotaoPrimario, 'Criar evento'));
    expect(enviados.single['accepted_sizes'], <String>['GG']);
  });
}
