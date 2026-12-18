// O LINK DO SITE ABRE A TELA CERTA, A FRIO E A QUENTE (App Links, 18/12/2026).
//
// Pelo app montado e pelo roteador de verdade, e nao por `rotaDoLinkDoSite`
// solta: o que importa aqui e a costura com o `redirect` de `criarRoteador`.
//
//  - A FRIO o sistema entrega o endereco como rota inicial
//    (`defaultRouteName`), e a sessao ainda esta sendo lida do chaveiro. A
//    regra de sempre manda tudo esperar na abertura; sem o `linkPendente` o
//    link se perdia ali e o app abria na `Rede`. Isca: apague o
//    `if (pendente != null) return pendente;` de `rotas.dart` e os casos a frio
//    reprovam na rota.
//  - A QUENTE o `onNewIntent` da atividade manda `pushRouteInformation` pelo
//    canal `flutter/navigation`, e o binding o repassa ao provedor do
//    roteador (aqui entregue direto ao provedor; ver `empurrarAQuente`). Isca:
//    apague a traducao de `rotaDoLinkDoSite` no `redirect` e o encontro cai na
//    pagina de erro do roteador (`/encontro/...` nao e rota do app).
//
// Todos os casos sao SEM CONTA, de proposito: e o estado de quem acha um pet e
// encosta o celular na plaquinha. O app e navegavel sem conta (UX 5.2), e
// nenhum destes destinos pode mandar para `Entrar`.
import 'package:bichu/roteamento/pet_da_tag_pelo_endereco.dart';
import 'package:bichu/telas/achado/tela_registrar_achado.dart';
import 'package:bichu/telas/escanear/tela_do_pet_da_tag.dart';
import 'package:bichu/telas/perdido/tela_do_caso_publico.dart';
import 'package:bichu/telas/rede/encontro_da_rede.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';

void main() {
  const String codigo = '7K2MQ1D4B8NV3XZ0';
  const String inexistente = '0000000000000000';

  Map<String, dynamic> tagDoThor() => <String, dynamic>{
        'viewer': 'anonymous',
        'pet': <String, dynamic>{
          'display_name': 'Thor',
          'species': 'dog',
          'size': 'M',
          'breed_label': 'Vira-lata (SRD)',
          'primary_color': 'preto e branco',
          'distinctive_marks': null,
          'care_notes': null,
          'photo_url': null,
        },
        'lost': <String, dynamic>{'is_lost': false, 'since': null},
        'already_notified': false,
      };

  /// A rede: a tag do Thor existe, a outra nao; o encontro e o caso nao
  /// existem (o "recurso inexistente" dos dois). O resto responde 404 cru,
  /// que e o que as abas da tela inicial ja sabem mostrar.
  Future<http.Response> rede(http.Request req) async {
    final caminho = req.url.path;
    if (caminho == '/v1/tags/$codigo') return json200(tagDoThor());
    if (caminho == '/v1/tags/$inexistente') {
      return problema('tag-code-not-found', 404);
    }
    if (caminho.startsWith('/v1/network/events/')) {
      return problema('not-found', 404);
    }
    if (caminho.startsWith('/v1/public/lost-cases/')) {
      return problema('lost-case-closed', 410);
    }
    if (caminho.endsWith('/reference-data')) {
      return json200(referenciaDeTeste());
    }
    return http.Response('', 404);
  }

  String ondeEsta(WidgetTester tester) {
    final contexto = tester.element(find.byType(Navigator).first);
    return GoRouter.of(contexto).routerDelegate.currentConfiguration.uri
        .toString();
  }

  /// Abre o app como o sistema o abre por um link: o endereco inteiro, com
  /// esquema e hospedeiro, como rota inicial.
  Future<void> abrirAFrio(WidgetTester tester, String endereco) async {
    tester.binding.platformDispatcher.defaultRouteNameTestValue = endereco;
    addTearDown(tester.binding.platformDispatcher.clearDefaultRouteNameTestValue);
    await abrirOApp(tester, rede: rede);
  }

  /// Entrega o link com o app ja aberto, como o `onNewIntent` do
  /// `FlutterActivity` entrega: `pushRouteInformation` com o endereco inteiro
  /// e sem `state`, que o `WidgetsBinding` repassa a
  /// `didPushRouteInformation` do provedor do roteador.
  ///
  /// **Direto no provedor DESTE app, e nao pelo canal `flutter/navigation`.**
  /// Medido: pelo canal, o PRIMEIRO caso a quente deste arquivo passa sozinho
  /// e reprova depois dos casos a frio. O binding entrega ao primeiro
  /// observador da lista que aceitar, e o provedor de um app de caso anterior
  /// continua registrado (`ligarTelaVista` o escuta e nunca solta), aceita o
  /// endereco e o app montado agora nunca o ve. No aparelho ha um app so.
  Future<void> empurrarAQuente(WidgetTester tester, String endereco) async {
    final contexto = tester.element(find.byType(Navigator).first);
    await GoRouter.of(contexto).routeInformationProvider.didPushRouteInformation(
          RouteInformation(uri: Uri.parse(endereco)),
        );
    await tester.pumpAndSettle();
  }

  void semErroCru() {
    expect(find.text('Page Not Found'), findsNothing);
    expect(find.byType(ErrorWidget), findsNothing);
  }

  group('a frio, sem conta', () {
    testWidgets('a plaquinha abre a tela do pet, e nao a Rede', (tester) async {
      await abrirAFrio(tester, 'https://tag.bichu.app/t/$codigo');

      expect(ondeEsta(tester), '/t/$codigo');
      expect(find.byType(TelaDoPetDaTag), findsOneWidget);
      expect(find.text('Este é o Thor.'), findsOneWidget);
      semErroCru();
    });

    testWidgets('o encontro do site abre o encontro da Rede', (tester) async {
      await abrirAFrio(tester, 'https://bichu.app/encontro/feira-x7');

      expect(ondeEsta(tester), '/rede/encontros/feira-x7');
      expect(find.byType(TelaDoEncontro), findsOneWidget);
      semErroCru();
    });

    testWidgets('o cartaz do perdido abre a pagina publica do caso',
        (tester) async {
      await abrirAFrio(tester, 'https://bichu.app/p/tok_AbC123');

      expect(ondeEsta(tester), '/p/tok_AbC123');
      expect(find.byType(TelaDoCasoPublico), findsOneWidget);
      semErroCru();
    });

    testWidgets('caminho sem tela equivalente cai na tela inicial',
        (tester) async {
      await abrirAFrio(tester, 'https://bichu.app/sobre');

      expect(ondeEsta(tester), '/rede');
      semErroCru();
    });

    testWidgets('sem link nenhum o arranque e o de sempre', (tester) async {
      await abrirOApp(tester, rede: rede);

      expect(ondeEsta(tester), '/rede');
    });
  });

  group('a quente, sem conta', () {
    testWidgets('a plaquinha com o app aberto troca para a tela do pet',
        (tester) async {
      await abrirOApp(tester, rede: rede);
      expect(ondeEsta(tester), '/rede');

      await empurrarAQuente(tester, 'https://tag.bichu.app/t/$codigo');

      expect(ondeEsta(tester), '/t/$codigo');
      expect(find.text('Este é o Thor.'), findsOneWidget);
      semErroCru();
    });

    testWidgets('o encontro do site com o app aberto', (tester) async {
      await abrirOApp(tester, rede: rede);

      await empurrarAQuente(tester, 'https://bichu.app/encontro/feira-x7');

      expect(ondeEsta(tester), '/rede/encontros/feira-x7');
      expect(find.byType(TelaDoEncontro), findsOneWidget);
      semErroCru();
    });

    testWidgets('caminho desconhecido com o app aberto volta a tela inicial',
        (tester) async {
      await abrirOApp(tester, rede: rede);

      await empurrarAQuente(tester, 'https://bichu.app/t/$codigo/extra');

      expect(ondeEsta(tester), '/rede');
      semErroCru();
    });
  });

  group('recurso que nao existe mostra o vazio da tela', () {
    testWidgets('tag inexistente: o texto do contrato e a saida da UX 12.4',
        (tester) async {
      await abrirAFrio(tester, 'https://tag.bichu.app/t/$inexistente');

      expect(ondeEsta(tester), '/t/$inexistente');
      expect(find.byType(PetDaTagPeloEndereco), findsOneWidget);
      expect(find.byType(TelaDoPetDaTag), findsNothing);
      expect(
        find.text(
          'Esse código não é de nenhuma tag do Bichu. Confira se a plaquinha '
          'é do Bichu.',
        ),
        findsOneWidget,
      );
      expect(find.text('Registrar que achei um pet'), findsOneWidget);
      semErroCru();
    });

    testWidgets('a saida da tag inexistente leva a registrar o achado',
        (tester) async {
      await abrirAFrio(tester, 'https://tag.bichu.app/t/$inexistente');

      await tester.tap(find.text('Registrar que achei um pet'));
      await tester.pumpAndSettle();

      expect(find.byType(TelaRegistrarAchado), findsOneWidget);
    });

    testWidgets('caso encerrado: a pagina do caso diz que o link acabou',
        (tester) async {
      await abrirAFrio(tester, 'https://bichu.app/p/tok_velho');

      expect(find.text('Este link não leva mais a um caso aberto.'),
          findsOneWidget);
      semErroCru();
    });

    testWidgets('encontro inexistente: a tela do encontro mostra a falha dela',
        (tester) async {
      await abrirAFrio(tester, 'https://bichu.app/encontro/nao-existe');

      expect(find.byType(TelaDoEncontro), findsOneWidget);
      expect(find.text('Isso não está mais aqui.'), findsOneWidget);
      semErroCru();
    });
  });
}
