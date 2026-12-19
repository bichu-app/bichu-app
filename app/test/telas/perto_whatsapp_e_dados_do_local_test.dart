// O WHATSAPP E OS DADOS DO LOCAL NA PAGINA DO `Perto` (Trello do cliente,
// 18/12/2026).
//
// O painel ja preenchia, desde 16/12/2026, a marcacao de WhatsApp do telefone
// (`phone_is_whatsapp`), o horario de funcionamento (`opening_hours`), o
// Instagram (`instagram_url`), as especies atendidas (`species`) e os servicos
// que o local tambem oferece (`services`, com `Leva e traz`). O servidor ja os
// mandava em `DirectoryEntryDetail`; o app lia o telefone e mais nada.
//
// Um caso por item do quadro:
//
//   10. o icone de WhatsApp abre a conversa direto no WhatsApp (`wa.me`);
//    1. o WhatsApp aparece SO quando o painel marcou o telefone;
//    3. `Leva e traz` aparece em `Serviços`;
//    4. o horario de funcionamento aparece em `Informações`;
//    5. o Instagram abre o perfil;
//    6. as especies atendidas aparecem em `Atende`.

import 'package:bichu/api/modelos_diretorio.dart';
import 'package:bichu/dispositivo/saida_do_app.dart';
import 'package:bichu/telas/perto/pagina_do_local.dart';
import 'package:flutter_test/flutter_test.dart';

import 'telefone_fora_da_tela_test.dart'
    show abrirOLocal, detalheComTudo, redeDoLocal;

/// A porta de saida que ANOTA os links pedidos.
class _SaidaQueAnota extends SaidaDoApp {
  final List<Uri> links = <Uri>[];
  bool abre = true;

  @override
  Future<bool> abrirLink(Uri link) async {
    links.add(link);
    return abre;
  }

  @override
  Future<bool> abrirEnderecoNoAppDeMapas({required String endereco}) async =>
      false;

  @override
  Future<bool> abrirNoAppDeMapas({
    required double lat,
    required double lon,
    required String nomeDoLugar,
  }) async =>
      false;

  @override
  Future<bool> adicionarAoCalendario(EventoDeCalendario evento) async => false;

  @override
  Future<bool> compartilharTexto({
    required String texto,
    required String assunto,
  }) async =>
      false;
}

/// O detalhe com os cinco campos de 16/12/2026 preenchidos.
Map<String, dynamic> _detalheComOsCanais({bool whatsapp = true}) =>
    <String, dynamic>{
      ...detalheComTudo(telefone: '+5511988887777'),
      'phone_is_whatsapp': whatsapp,
      'opening_hours': 'Seg a Sex, 8h às 18h',
      'instagram_url': 'https://www.instagram.com/clinicasantabarbara',
      'species': <String>['dog', 'cat'],
      'services': <Map<String, String>>[
        <String, String>{'code': 'leva_e_traz', 'label': 'Leva e traz'},
      ],
    };

void main() {
  late _SaidaQueAnota saida;

  setUp(() {
    saida = _SaidaQueAnota();
    SaidaDoApp.atual = saida;
  });
  tearDown(SaidaDoApp.restaurar);

  group('item 10: o WhatsApp abre a conversa direto', () {
    testWidgets('ISCA -- tocar em `Conversar no WhatsApp` abre wa.me com o '
        'numero sem o +', (tester) async {
      // DESLIGAR PARA VER REPROVAR: em `pagina_do_local.dart`, troque o
      // `aoTocar` do botao do WhatsApp por `() => aoLigar(telefone)`. Nada
      // chega a porta de link, e o caso reprova.
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: _detalheComOsCanais()),
        alta: true,
      );

      await tester.tap(find.text('Conversar no WhatsApp'));
      await tester.pumpAndSettle();

      expect(saida.links, <Uri>[Uri.parse('https://wa.me/5511988887777')]);
    });

    testWidgets('o aparelho sem WhatsApp mostra a frase, e a pagina fica',
        (tester) async {
      saida.abre = false;
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: _detalheComOsCanais()),
        alta: true,
      );

      await tester.tap(find.text('Conversar no WhatsApp'));
      await tester.pumpAndSettle();

      expect(find.text('Não conseguimos abrir o WhatsApp.'), findsOneWidget);
      expect(find.byType(PaginaDoLocal), findsOneWidget);
    });

    test('o link so existe com telefone E.164 marcado como WhatsApp', () {
      expect(
        linkDoWhatsappDe(telefoneE164: '+5511988887777', ehWhatsapp: true),
        Uri.parse('https://wa.me/5511988887777'),
      );
      expect(
        linkDoWhatsappDe(telefoneE164: '+5511988887777', ehWhatsapp: false),
        isNull,
      );
      expect(linkDoWhatsappDe(telefoneE164: null, ehWhatsapp: true), isNull);
      expect(
        linkDoWhatsappDe(telefoneE164: '11 98888-7777', ehWhatsapp: true),
        isNull,
      );
    });
  });

  group('item 1: o WhatsApp so aparece quando o painel marcou', () {
    testWidgets('telefone SEM a marcacao: so `Ligar`, como sempre foi',
        (tester) async {
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: _detalheComOsCanais(whatsapp: false)),
        alta: true,
      );

      expect(find.text('Conversar no WhatsApp'), findsNothing);
      expect(find.text('Ligar'), findsWidgets);
    });

    testWidgets('telefone COM a marcacao: WhatsApp e `Ligar`, os dois',
        (tester) async {
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: _detalheComOsCanais()),
        alta: true,
      );

      expect(find.text('Conversar no WhatsApp'), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(PaginaDoLocal),
          matching: find.text('Ligar'),
        ),
        findsOneWidget,
      );
    });

    test('`phone_is_whatsapp` sem telefone nao vira WhatsApp', () {
      final detalhe = DetalheDoLocal.doJson(<String, dynamic>{
        ...detalheComTudo(telefone: null),
        'phone_is_whatsapp': true,
      });
      expect(detalhe.telefoneEhWhatsapp, isFalse);
      expect(detalhe.linkDoWhatsapp, isNull);
    });
  });

  group('item 3: leva e traz em `Serviços`', () {
    testWidgets('o rotulo do SERVIDOR aparece na secao', (tester) async {
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: _detalheComOsCanais()),
        alta: true,
      );

      expect(find.text('Serviços'), findsOneWidget);
      expect(find.text('Leva e traz'), findsOneWidget);
    });

    testWidgets('sem servico, a secao nao nasce', (tester) async {
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: detalheComTudo()),
        alta: true,
      );

      expect(find.text('Serviços'), findsNothing);
    });
  });

  group('item 4: o horario de funcionamento', () {
    testWidgets('a frase do painel aparece como chegou', (tester) async {
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: _detalheComOsCanais()),
        alta: true,
      );

      expect(find.text('Seg a Sex, 8h às 18h'), findsOneWidget);
    });
  });

  group('item 5: o Instagram', () {
    testWidgets('tocar em `Instagram` abre o perfil que o painel gravou',
        (tester) async {
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: _detalheComOsCanais()),
        alta: true,
      );

      await tester.tap(find.text('Instagram'));
      await tester.pumpAndSettle();

      expect(saida.links, <Uri>[
        Uri.parse('https://www.instagram.com/clinicasantabarbara'),
      ]);
    });

    testWidgets('URL que nao e https nao vira link', (tester) async {
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: <String, dynamic>{
          ..._detalheComOsCanais(),
          'instagram_url': 'http://www.instagram.com/x',
        }),
        alta: true,
      );

      expect(find.text('Instagram'), findsNothing);
    });
  });

  group('item 6: as especies atendidas', () {
    testWidgets('`Atende` mostra Cachorro e Gato, na ordem do servidor',
        (tester) async {
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: _detalheComOsCanais()),
        alta: true,
      );

      expect(find.text('Atende'), findsOneWidget);
      final cachorro = tester.getTopLeft(find.text('Cachorro'));
      final gato = tester.getTopLeft(find.text('Gato'));
      expect(cachorro.dx, lessThan(gato.dx));
    });

    testWidgets('lista vazia nao escreve nada', (tester) async {
      await abrirOLocal(
        tester,
        rede: redeDoLocal(detalhe: detalheComTudo()),
        alta: true,
      );

      expect(find.text('Atende'), findsNothing);
    });
  });
}
