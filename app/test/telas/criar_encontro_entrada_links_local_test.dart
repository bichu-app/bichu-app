// O EVENTO CRIADO PELO APP: ENTRADA, LINKS, IDADE, AREA CERCADA E ESTRUTURA
// (cliente, 30/12/2026: "inclua os campos").
//
// Os campos que o evento do painel tem e o do app nao tinha. `dog_age`,
// `fenced_off_leash_area` e `amenities` o contrato ja aceitava e o app nao
// mandava; `admission`, `ticket_url` e `instagram_url` o servidor passou a
// aceitar na rota do usuario nesta mesma entrega, com as conferencias do
// painel. A pagina do evento ja mostrava os seis para qualquer origem.
//
// O que este arquivo cobra: o que a pessoa escolhe VAI no corpo do POST, os
// padroes sao os do contrato, pago sem valor e link sem https nao deixam tocar
// em criar, e a recusa do servidor marca o campo do link.

import 'package:bichu/telas/rede/criar_encontro.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../rede/fixtures_da_rede.dart';
import 'ajuda_de_tela.dart';
import 'criar_encontro_test.dart'
    show
        abrirAgenda,
        abrirAPorta,
        campoDoRotulo,
        corpoDoFormulario,
        preencherOMinimo,
        redeDaCriacao;

Finder _escolha(String rotulo) => find.widgetWithText(FilterChip, rotulo);

Finder get _botaoDeCriar =>
    find.widgetWithText(BotaoPrimario, TelaCriarEncontro.rotuloDeMarcar);

/// De cima OU de baixo: `Gratuito` fica ACIMA do valor, e quem acabou de
/// digitar o valor tem a lista rolada para baixo dele.
Future<void> _tocarNaEscolha(WidgetTester tester, Finder alvo) async {
  await rolarAteDeCimaOuDeBaixo(tester, alvo, scrollable: corpoDoFormulario);
  await tester.ensureVisible(alvo);
  await tester.pumpAndSettle();
  await tester.tap(alvo);
  await tester.pumpAndSettle();
}

Future<void> _digitar(WidgetTester tester, String rotulo, String valor) async {
  await rolarAteDeCimaOuDeBaixo(
    tester,
    campoDoRotulo(rotulo),
    scrollable: corpoDoFormulario,
  );
  await tester.enterText(campoDoRotulo(rotulo), valor);
  await tester.pumpAndSettle();
}

bool _botaoHabilitado(WidgetTester tester) =>
    tester.widget<BotaoPrimario>(_botaoDeCriar).aoTocar != null;

void main() {
  testWidgets('sem mexer: gratuito, qualquer idade, sem area cercada, sem links',
      (tester) async {
    final enviados = <Map<String, dynamic>>[];
    await abrirAgenda(tester, rede: redeDaCriacao(enviados: enviados));
    await abrirAPorta(tester);
    await preencherOMinimo(tester);

    for (final rotulo in <String>[
      TelaCriarEncontro.tituloDaEntrada,
      TelaCriarEncontro.tituloDosLinks,
      TelaCriarEncontro.rotuloDaIdade,
      TelaCriarEncontro.rotuloDaAreaCercada,
      TelaCriarEncontro.rotuloDaEstrutura,
    ]) {
      await rolarAteDeCimaOuDeBaixo(
        tester,
        find.text(rotulo),
        scrollable: corpoDoFormulario,
      );
      expect(
        find.text(rotulo),
        findsOneWidget,
        reason: 'REPROVA: o formulario do app nao tem "$rotulo".',
      );
    }

    await tocar(tester, _botaoDeCriar);
    final corpo = enviados.single;
    expect(corpo['admission'], <String, dynamic>{'kind': 'free'});
    expect(corpo['dog_age'], 'any');
    expect(corpo['fenced_off_leash_area'], isFalse);
    expect(corpo.containsKey('amenities'), isFalse);
    expect(
      corpo.containsKey('ticket_url'),
      isFalse,
      reason: 'REPROVA: link em branco foi no corpo. Campo opcional vazio fica '
          'FORA, e nao vai como texto vazio nem como `null`.',
    );
    expect(corpo.containsKey('instagram_url'), isFalse);
  });

  testWidgets('o que a pessoa escolhe vai no corpo do POST', (tester) async {
    final enviados = <Map<String, dynamic>>[];
    await abrirAgenda(tester, rede: redeDaCriacao(enviados: enviados));
    await abrirAPorta(tester);
    await preencherOMinimo(tester);

    await _tocarNaEscolha(tester, _escolha('Pago'));
    await _digitar(tester, TelaCriarEncontro.rotuloDoValor, '25,50');
    await _tocarNaEscolha(tester, _escolha('por humano'));
    expect(
      find.text('Na página do evento: R\$ 25,50 por humano'),
      findsOneWidget,
      reason: 'REPROVA: a previa do valor nao diz o que a pagina vai mostrar.',
    );
    await _digitar(
      tester,
      TelaCriarEncontro.rotuloDoIngresso,
      'https://www.sympla.com.br/evento/caminhada',
    );
    await _digitar(
      tester,
      TelaCriarEncontro.rotuloDoInstagram,
      'https://www.instagram.com/bichu.app',
    );
    await _tocarNaEscolha(tester, _escolha('A partir de 1 ano'));
    await _tocarNaEscolha(
      tester,
      find.byKey(TelaCriarEncontro.chaveDaAreaCercada),
    );
    await _tocarNaEscolha(tester, _escolha('Sombra'));
    await _tocarNaEscolha(tester, _escolha('Bebedouro para cachorros'));

    await tocar(tester, _botaoDeCriar);
    final corpo = enviados.single;
    expect(
      corpo['admission'],
      <String, dynamic>{
        'kind': 'paid',
        'price': <String, dynamic>{
          'amount': 2550,
          'currency': 'BRL',
          'unit': 'per_person',
        },
      },
      reason: 'REPROVA: a entrada paga nao foi no corpo com valor e unidade.',
    );
    expect(corpo['ticket_url'], 'https://www.sympla.com.br/evento/caminhada');
    expect(corpo['instagram_url'], 'https://www.instagram.com/bichu.app');
    expect(corpo['dog_age'], 'from_1_year');
    expect(corpo['fenced_off_leash_area'], isTrue);
    expect(corpo['amenities'], <String>['shade', 'dog_water_fountain']);
  });

  testWidgets('pago sem valor nao deixa criar, e diz o motivo', (tester) async {
    final enviados = <Map<String, dynamic>>[];
    await abrirAgenda(tester, rede: redeDaCriacao(enviados: enviados));
    await abrirAPorta(tester);
    await preencherOMinimo(tester);
    expect(_botaoHabilitado(tester), isTrue);

    await _tocarNaEscolha(tester, _escolha('Pago'));
    expect(
      _botaoHabilitado(tester),
      isFalse,
      reason: 'REPROVA: pago sem valor deixou tocar em criar; o servidor '
          'responderia `admission_incomplete`.',
    );
    expect(find.text('Diga o valor da entrada, por exemplo 25,00.'), findsOneWidget);

    await _digitar(tester, TelaCriarEncontro.rotuloDoValor, '0');
    expect(_botaoHabilitado(tester), isFalse, reason: 'REPROVA: valor zero.');

    await _digitar(tester, TelaCriarEncontro.rotuloDoValor, '30');
    expect(_botaoHabilitado(tester), isTrue);

    // Voltar para gratuito tira o valor do corpo, e nao manda `price`.
    await _tocarNaEscolha(tester, _escolha('Gratuito'));
    await tocar(tester, _botaoDeCriar);
    expect(enviados.single['admission'], <String, dynamic>{'kind': 'free'});
  });

  testWidgets('link sem https nao deixa criar, nos dois campos', (tester) async {
    await abrirAgenda(
      tester,
      rede: redeDaCriacao(enviados: <Map<String, dynamic>>[]),
    );
    await abrirAPorta(tester);
    await preencherOMinimo(tester);

    for (final (String rotulo, String motivo) in <(String, String)>[
      (
        TelaCriarEncontro.rotuloDoIngresso,
        'O link do ingresso precisa começar com https://.',
      ),
      (
        TelaCriarEncontro.rotuloDoInstagram,
        'O Instagram precisa ser o endereço completo, com https://.',
      ),
    ]) {
      for (final ruim in <String>[
        'http://exemplo.com.br/x',
        'javascript:alert(1)',
        'www.instagram.com/perfil',
      ]) {
        await _digitar(tester, rotulo, ruim);
        expect(_botaoHabilitado(tester), isFalse, reason: '$rotulo: $ruim');
        expect(find.text(motivo), findsOneWidget, reason: '$rotulo: $ruim');
      }
      await _digitar(tester, rotulo, '');
      expect(_botaoHabilitado(tester), isTrue);
    }
  });

  testWidgets('a recusa do servidor no Instagram MARCA o campo', (tester) async {
    const frase = 'O endereço precisa ser de um perfil do instagram.com.';
    await abrirAgenda(
      tester,
      rede: redeDaCriacao(
        enviados: <Map<String, dynamic>>[],
        respostaDaCriacao: () => problema(
          'validation-failed',
          400,
          extra: <String, dynamic>{
            'errors': <Map<String, dynamic>>[
              <String, dynamic>{
                'field': 'instagram_url',
                'code': 'instagram_url_not_instagram',
                'message': frase,
              },
            ],
          },
        ),
      ),
    );
    await abrirAPorta(tester);
    await preencherOMinimo(tester);
    await _digitar(
      tester,
      TelaCriarEncontro.rotuloDoInstagram,
      'https://www.facebook.com/perfil',
    );
    await tocar(tester, _botaoDeCriar);

    await rolarAteDeCimaOuDeBaixo(
      tester,
      find.text(frase),
      scrollable: corpoDoFormulario,
    );
    expect(
      find.text(frase),
      findsOneWidget,
      reason: 'REPROVA: a recusa do Instagram nao marcou o campo.',
    );
  });
}
