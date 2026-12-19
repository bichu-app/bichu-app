// MEUS DADOS: A FOTO SALVA APARECE QUANDO FICA PRONTA (Trello, CONTA | APP,
// 18/12/2026).
//
// Cliente, literal: *"eu cadastrei uma foto, ela subiu, mas fica aparecendo um
// simbolo de ampulheta no lugar da foto, como se estivesse carregando e nada
// acontece (mas quando atualiza, a foto esta OK)"*.
//
// A causa: o `PATCH /v1/me` que amarra a foto a conta devolve a foto em
// `processing` (a derivada e feita pelo worker, depois). A tela trocava a
// previa local pelo que o PATCH devolveu, desenhava a ampulheta de
// `processing` e nunca mais lia `GET /v1/me`. So reabrir a tela trazia a foto.
//
// O caso reproduz o caminho: escolhe a foto, salva, o PATCH volta
// `processing`, o `GET /v1/me` seguinte ja diz `ready` com a URL.

import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/widgets/imagem_da_rede.dart';
import 'package:bichu/widgets/previa_da_foto.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';
import 'foto_do_usuario_e_selo_test.dart'
    show abrirOsDados, armazenamento, fotoDerivada, me, uploadId;

void main() {
  testWidgets(
      'a foto salva em `processing` vira a foto pronta sem reabrir a tela',
      (tester) async {
    var salvou = false;
    var leiturasDepoisDoSalvar = 0;
    Future<http.Response> rede(http.Request req) async {
      if (req.url.toString().startsWith(armazenamento)) {
        return http.Response('', 204);
      }
      if (req.url.path.endsWith('/media/my-photo-intents')) {
        return json200(
          <String, dynamic>{
            'upload_id': uploadId,
            'method': 'POST',
            'url': armazenamento,
            'fields': <String, String>{'key': 'people/original/abc'},
            'max_bytes': 5 * 1024 * 1024,
          },
          status: 201,
        );
      }
      if (req.url.path == '/v1/me' && req.method == 'PATCH') {
        salvou = true;
        return json200(me(statusDaFoto: 'processing'));
      }
      if (req.url.path == '/v1/me' && req.method == 'GET') {
        if (!salvou) return json200(me());
        leiturasDepoisDoSalvar += 1;
        return json200(me(urlDaFoto: fotoDerivada));
      }
      if (req.url.path == '/v1/pets' && req.method == 'GET') {
        return json200(<String, dynamic>{'items': <Map<String, dynamic>>[]});
      }
      return problema('not-found', 404);
    }

    await abrirOsDados(
      tester,
      rede: rede,
      camera: CameraDeTeste(
        EstadoDaPermissao.concedida,
        foto: fotoEscolhidaDeTeste,
      ),
    );
    await tester.ensureVisible(find.text('Escolher da galeria'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Escolher da galeria'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Salvar'));
    await tester.pumpAndSettle();

    // Logo depois de salvar: a previa local continua no lugar, e nao a
    // ampulheta. A foto e a que a pessoa acabou de escolher.
    expect(
      find.byIcon(Icons.hourglass_top),
      findsNothing,
      reason: 'REPROVA: depois de salvar, a foto virou ampulheta.',
    );
    expect(find.byType(PreviaDaFoto), findsOneWidget);

    for (var i = 0; i < 3; i++) {
      await tester.pump(const Duration(seconds: 2));
    }
    await tester.pumpAndSettle();

    expect(
      leiturasDepoisDoSalvar,
      greaterThan(0),
      reason: 'REPROVA: a tela nao releu `GET /v1/me` depois de salvar a foto '
          'em `processing`; a foto pronta so apareceria reabrindo a tela.',
    );
    expect(
      find.byWidgetPredicate(
        (w) => w is ImagemDaRede && w.url == fotoDerivada,
      ),
      findsOneWidget,
      reason: 'REPROVA: a foto ficou pronta e a tela nao a mostrou.',
    );
    expect(find.byIcon(Icons.hourglass_top), findsNothing);
  });
}
