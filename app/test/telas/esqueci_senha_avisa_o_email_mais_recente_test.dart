// C.4 avisa que pedir de novo deixa so o e-mail mais recente valendo.
//
// O DEFEITO QUE ESTE ARQUIVO GUARDA (Trello, CONTA | APP, medido em 15/12):
// quem pede a recuperacao de novo invalida o link anterior, e a tutora clicou
// no e-mail mais antigo. A pagina dizia "Este link expirou" a quem tinha
// acabado de clicar. Nada na confirmacao contava que o reenvio troca o link.
// O cliente aprovou a orientacao em texto, nas tres pontas: aqui, na pagina do
// site que diz que o link expirou e no proprio e-mail.

import 'package:bichu/config/app_config.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

void main() {
  setUp(AppConfig.limparParaTeste);

  testWidgets('depois do pedido, a confirmacao diz que so o e-mail mais recente vale', (
    tester,
  ) async {
    await abrirOApp(
      tester,
      rede: (req) async {
        if (req.url.path.endsWith('/auth/password-reset')) {
          return http.Response(
            '',
            204,
            headers: const <String, String>{'content-type': 'application/json'},
          );
        }
        return problema('not-found', 404);
      },
    );
    await irPara(tester, Rotas.esqueciMinhaSenha, extra: 'marina@exemplo.com.br');

    expect(
      find.textContaining('e-mail mais recente'),
      findsNothing,
      reason: 'Antes do pedido a tela so pede o e-mail; o aviso e da confirmacao.',
    );

    await tocar(tester, find.widgetWithText(FilledButton, 'Enviar o link'));

    expect(
      find.text('Se essa conta existir, o link já está a caminho.'),
      findsOneWidget,
      reason: 'A confirmacao nao abriu; o caso abaixo estaria olhando outra tela.',
    );
    expect(
      find.textContaining(
        'Ele vale por 30 minutos. Se reenviar, só vale o link do e-mail mais recente.',
      ),
      findsOneWidget,
      reason: 'REPROVA: a confirmacao deixou de avisar que reenviar invalida o '
          'link anterior. Foi exatamente o caso do cartao: a tutora abriu o '
          'e-mail mais antigo e a pagina disse que o link expirou.',
    );
  });
}
