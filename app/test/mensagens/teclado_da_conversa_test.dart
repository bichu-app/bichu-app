// O TECLADO DA CONVERSA (relato do cliente, 23/12/2026): "o teclado para
// enviar mensagem esta com bug, depois que ele abre, mesmo depois que envia a
// mensagem, ele nao some da tela".
//
// O que estes casos medem, e o par de cada um:
//
//   (a) envio aceito (201): o campo PERDE o foco e e limpo
//       contrapeso: envio que falha MANTEM o texto (o foco nao e cobrado)
//   (b) tocar na lista de mensagens tira o foco do campo (ja fechava antes da
//       correcao, pelo `onTapOutside`; o caso guarda o comportamento)
//
// A rede e um `MockClient` atravessando o caminho de verdade (tela -> api ->
// `ApiClient`), pela bancada de `area_de_mensagens_test.dart`.

import 'package:bichu/telas/mensagens/area_de_mensagens.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'area_de_mensagens_test.dart'
    show
        ServidorDeConversas,
        abrirAMensagens,
        conversa,
        idDaMinha,
        json200,
        mensagem;

const String _digitado = 'Passo aí às 17h para buscar o Tobias';

/// O foco do campo de escrever, lido do `EditableText` que o `TextField` monta.
FocusNode _focoDoCampo(WidgetTester tester) => tester
    .widget<EditableText>(
      find.descendant(
        of: find.byType(TextField),
        matching: find.byType(EditableText),
      ),
    )
    .focusNode;

String? _textoDoCampo(WidgetTester tester) =>
    tester.widget<TextField>(find.byType(TextField)).controller?.text;

/// Aciona o botao de enviar SEM passar pelo gesto de ponteiro.
///
/// Por que assim, medido em 23/12/2026: o `onTapOutside` do campo desfoca no
/// TOQUE (no `PointerDown`) fora dele, e o botao de enviar fica fora do campo.
/// Um `tester.tap` no botao fecha o teclado por esse efeito colateral, com ou
/// sem a correcao, e o caso do dedo abaixo passa nos dois. O que a correcao
/// muda e a decisao do proprio envio: o envio aceito solta o foco do campo, e
/// nao depende mais de o toque ter caido fora dele. Este acionamento mede essa
/// decisao sozinha, e e ele que reprova com a correcao revertida.
Future<void> _acionarEnviar(WidgetTester tester) async {
  final botao = tester.widget<IconButton>(
    find.widgetWithIcon(IconButton, Icons.arrow_upward),
  );
  expect(botao.onPressed, isNotNull, reason: 'o botao de enviar desabilitado');
  botao.onPressed!.call();
  await tester.pumpAndSettle();
}

void main() {
  group('(a) o envio fecha o teclado', () {
    testWidgets(
      'ISCA: envio aceito tira o foco do campo e limpa o texto',
      (tester) async {
        final servidor = ServidorDeConversas(
          <String, http.Response Function(http.Request)>{
            'GET /v1/conversations/$idDaMinha': (_) => json200(conversa()),
            'POST /v1/conversations/$idDaMinha/messages': (_) => json200(
              mensagem(papel: 'tutor', corpo: _digitado),
              status: 201,
            ),
          },
        );
        await abrirAMensagens(
          tester,
          servidor: servidor,
          rotaInicial: RotasDeMensagens.conversaDe(idDaMinha),
        );

        await tester.showKeyboard(find.byType(TextField));
        await tester.enterText(find.byType(TextField), _digitado);
        await tester.pump();
        expect(_focoDoCampo(tester).hasFocus, isTrue,
            reason: 'a bancada nao abriu o teclado: o caso mediria nada');
        expect(tester.testTextInput.isVisible, isTrue);

        await _acionarEnviar(tester);

        expect(
          servidor.chamadasA('POST /v1/conversations/$idDaMinha/messages'),
          hasLength(1),
        );
        expect(_textoDoCampo(tester), isEmpty);
        expect(
          _focoDoCampo(tester).hasFocus,
          isFalse,
          reason: 'REPROVA: a mensagem foi enviada e o campo continuou com o '
              'foco. E o relato do cliente: o teclado nao some depois de '
              'enviar.',
        );
        expect(
          FocusManager.instance.primaryFocus,
          isNot(same(_focoDoCampo(tester))),
        );
        expect(
          tester.testTextInput.isVisible,
          isFalse,
          reason: 'REPROVA: o teclado do sistema continuou aberto.',
        );
        expect(find.text(_digitado), findsOneWidget);
      },
    );

    // Passa com e sem a correcao: o toque fora do campo ja desfoca. Fica para
    // guardar o caminho que a pessoa usa de ponta a ponta.
    testWidgets(
      'tocar em Enviar com o dedo fecha o teclado e limpa o campo',
      (tester) async {
        final servidor = ServidorDeConversas(
          <String, http.Response Function(http.Request)>{
            'GET /v1/conversations/$idDaMinha': (_) => json200(conversa()),
            'POST /v1/conversations/$idDaMinha/messages': (_) => json200(
              mensagem(papel: 'tutor', corpo: _digitado),
              status: 201,
            ),
          },
        );
        await abrirAMensagens(
          tester,
          servidor: servidor,
          rotaInicial: RotasDeMensagens.conversaDe(idDaMinha),
        );

        await tester.showKeyboard(find.byType(TextField));
        await tester.enterText(find.byType(TextField), _digitado);
        await tester.pump();
        expect(_focoDoCampo(tester).hasFocus, isTrue);

        await tester.tap(find.byTooltip('Enviar a mensagem'));
        await tester.pumpAndSettle();

        expect(_textoDoCampo(tester), isEmpty);
        expect(_focoDoCampo(tester).hasFocus, isFalse);
        expect(tester.testTextInput.isVisible, isFalse);
      },
    );

    testWidgets(
      'CONTRAPESO: envio que falha mantem o texto digitado',
      (tester) async {
        final servidor = ServidorDeConversas(
          <String, http.Response Function(http.Request)>{
            'GET /v1/conversations/$idDaMinha': (_) => json200(conversa()),
            'POST /v1/conversations/$idDaMinha/messages': (_) =>
                throw http.ClientException('sem rede'),
          },
        );
        await abrirAMensagens(
          tester,
          servidor: servidor,
          rotaInicial: RotasDeMensagens.conversaDe(idDaMinha),
        );

        await tester.showKeyboard(find.byType(TextField));
        await tester.enterText(find.byType(TextField), _digitado);
        await tester.pump();

        await _acionarEnviar(tester);

        expect(
          _textoDoCampo(tester),
          _digitado,
          reason: 'REPROVA: o envio falhou e o texto da pessoa foi apagado.',
        );
        expect(find.text('Tentar de novo'), findsOneWidget);
      },
    );
  });

  group('(b) tocar fora do campo fecha o teclado', () {
    testWidgets('tocar na lista de mensagens tira o foco do campo', (
      tester,
    ) async {
      final servidor = ServidorDeConversas(
        <String, http.Response Function(http.Request)>{
          'GET /v1/conversations/$idDaMinha': (_) => json200(
            conversa(mensagens: <Map<String, dynamic>>[mensagem()]),
          ),
        },
      );
      await abrirAMensagens(
        tester,
        servidor: servidor,
        rotaInicial: RotasDeMensagens.conversaDe(idDaMinha),
      );

      await tester.showKeyboard(find.byType(TextField));
      await tester.enterText(find.byType(TextField), _digitado);
      await tester.pump();
      expect(_focoDoCampo(tester).hasFocus, isTrue);

      await tester.tap(
        find.text('Achei ele na praça da Matriz, está bem'),
        warnIfMissed: false,
      );
      await tester.pumpAndSettle();

      expect(
        _focoDoCampo(tester).hasFocus,
        isFalse,
        reason: 'REPROVA: tocar na lista de mensagens nao fechou o teclado.',
      );
      expect(tester.testTextInput.isVisible, isFalse);
      // O texto digitado fica: fechar o teclado nao e descartar o rascunho.
      expect(_textoDoCampo(tester), _digitado);
    });
  });
}
