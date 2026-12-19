// AUTORIZAR NUMA ABA VALE NA OUTRA QUE JA ESTAVA ABERTA (cliente, 19/12/2026).
//
// O relato: "eu dei acesso a localizacao na Rede e na pagina de Pets ainda
// continua pedindo a localizacao".
//
// `localizacao_vale_para_todas_as_secoes_test.dart` mede a permissao JA
// concedida antes de qualquer aba abrir, e ali o defeito nao aparece. Ele so
// aparece na ordem do cliente: a aba `Pets` abre PRIMEIRO, sem permissao, e
// fica viva no `IndexedStack` da casca; a pessoa autoriza na `Rede`; volta aos
// `Pets`. A lista dos pets lia a permissao e a cidade uma vez na vida do
// estado (`_pediuAResolucao` em `lista_de_perdidos.dart`), entao a volta
// mostrava a permissao velha e o botao `Usar minha localizacao`.
//
// O segundo caso e a direcao contraria (autoriza nos Pets, volta a Rede). Ele
// passa tambem no codigo de antes, porque a Rede lia a cidade direto da sessao
// e recarregava por outro motivo; ele fica para guardar o desenho novo, em que
// cada tela le a cidade que APLICOU (`CidadeDoAparelho.cidade`) e a volta da
// tela e quem a atualiza.
//
// DESLIGAR PARA VER REPROVAR, medido em 19/12/2026:
//  1. Devolva `lista_de_perdidos.dart`, `cidade_por_localizacao.dart`,
//     `agenda_da_rede.dart` e `lista_do_diretorio.dart` a `origin/development`
//     de antes deste conserto.
//     -> reprova `autorizada na Rede, os Pets abertos antes NAO perguntam`.
//  2. Em `lib/widgets/cidade_por_localizacao.dart`, em `_resolver`, troque
//     `cidade != _cidadeAplicada` por `false`.
//     -> reprova `autorizada nos Pets, a Rede aberta antes NAO pergunta e
//        recorta` (a agenda nao recarrega com a cidade).
//  3. Em `lib/telas/rede/agenda_da_rede.dart`, troque a chamada
//     `_ressincronizarACidade();` de `didChangeDependencies` por
//     `if (_cidadeDoAparelho == null) _ressincronizarACidade();` (so na
//     primeira abertura, como antes).
//     -> reprova o mesmo caso: a Rede volta a pedir a localizacao.

import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/telas/perdido/lista_de_perdidos.dart';
import 'package:bichu/widgets/cidade_por_localizacao.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';
import 'fixtures_da_rede.dart';
import 'localizacao_nas_abas_da_rede_test.dart'
    show cidadesPedidas, redeComDuasCidades;

/// O aparelho de quem ainda nao respondeu ao dialogo: `naoPedida` ate o toque,
/// `concedida` depois dele. Resolve `Sao Paulo` sempre que autorizado.
class PortaQueAutorizaNoToque implements Localizacao {
  PermissaoDeLocalizacao _permissao = PermissaoDeLocalizacao.naoPedida;

  /// Quantas vezes o dialogo do SISTEMA foi aberto.
  int pediu = 0;

  @override
  Future<PermissaoDeLocalizacao> estado() async => _permissao;

  @override
  Future<PermissaoDeLocalizacao> pedir() async {
    pediu += 1;
    _permissao = PermissaoDeLocalizacao.concedida;
    return _permissao;
  }

  @override
  Future<void> abrirAjustesDoSistema() async {}

  @override
  Future<bool> servicoLigado() async => true;

  @override
  Future<ResultadoDaCaptura> pontoAproximado({required Duration prazo}) async {
    if (_permissao != PermissaoDeLocalizacao.concedida) {
      return const CapturaSemPonto(MotivoDeNaoTerPonto.permissaoNegada);
    }
    return const CapturaComPonto(
      PontoCapturado(
        lat: -23.5505,
        lon: -46.6333,
        precisaoEmMetros: 240,
        origem: OrigemDoPonto.deviceGps,
      ),
    );
  }

  @override
  Future<ResultadoDaCidade> cidadeAproximada({required Duration prazo}) async {
    if (_permissao != PermissaoDeLocalizacao.concedida) {
      return const CidadeNaoResolvida(MotivoDeNaoTerCidade.permissaoNegada);
    }
    return CidadeResolvida('Sao Paulo');
  }
}

/// O botao `Usar minha localizacao`, venha da caixa da Rede ou da linha dos
/// Pets: o rotulo e o mesmo, e e por isso que a pessoa le "pediu de novo".
Finder aPergunta() =>
    find.widgetWithText(TextButton, CaixaDeLocalizacao.rotuloDeUsarLocalizacao);

/// A rede da Rede, mais o registro das consultas da lista dos Pets, que o
/// [RedeDeTeste] nao guarda (ele so registra `/network/`).
class _RedeComPets {
  _RedeComPets(this.rede);

  final RedeDeTeste rede;

  /// As cidades que sairam em `city` na lista dos Pets, na ordem das chamadas.
  final List<String?> cidadesDosPerdidos = <String?>[];

  Future<http.Response> call(http.Request req) {
    if (req.url.path == '/v1/public/lost-pets') {
      cidadesDosPerdidos.add(req.url.queryParameters['city']);
    }
    return rede.call(req);
  }
}

Future<void> _irPara(WidgetTester tester, String aba) async {
  await tester.tap(find.widgetWithText(NavigationDestination, aba));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('autorizada na Rede, os Pets abertos antes NAO perguntam', (
    tester,
  ) async {
    final porta = PortaQueAutorizaNoToque();
    final rede = _RedeComPets(redeComDuasCidades());
    await abrirOApp(
      tester,
      rede: rede.call,
      localizacao: porta,
      deposito: depositoLogado(regiaoDeReferencia: regiaoDeTeste),
    );

    await _irPara(tester, 'Pets');
    expect(
      aPergunta(),
      findsOneWidget,
      reason:
          'CONTROLE: sem permissao, os Pets oferecem a localizacao. Sem '
          'isto o caso fica verde com a pergunta desligada para todos.',
    );

    await _irPara(tester, 'Rede');
    await tester.tap(aPergunta());
    await tester.pumpAndSettle();
    expect(porta.pediu, 1);
    expect(aPergunta(), findsNothing);

    await _irPara(tester, 'Pets');
    expect(
      aPergunta(),
      findsNothing,
      reason:
          'REPROVA: a pessoa autorizou na Rede e os Pets, que ja estavam '
          'abertos, continuam mostrando '
          '"${CaixaDeLocalizacao.rotuloDeUsarLocalizacao}". E o relato do '
          'cliente de 19/12/2026.',
    );
    expect(
      rede.cidadesDosPerdidos.last,
      'Sao Paulo',
      reason:
          'REPROVA: os Pets nao adotaram a cidade que a sessao ja '
          'conhecia: a lista nao recarregou recortada por ela.',
    );
    expect(find.textContaining(ListaDePerdidos.avisoProcurando), findsNothing);
    expect(porta.pediu, 1, reason: 'REPROVA: a volta abriu o dialogo.');
  });

  testWidgets(
    'autorizada nos Pets, a Rede aberta antes NAO pergunta e recorta',
    (tester) async {
      final porta = PortaQueAutorizaNoToque();
      final rede = redeComDuasCidades();
      await abrirOApp(
        tester,
        rede: rede.call,
        localizacao: porta,
        deposito: depositoLogado(regiaoDeReferencia: regiaoDeTeste),
      );

      await _irPara(tester, 'Rede');
      expect(aPergunta(), findsOneWidget, reason: 'CONTROLE, como acima.');
      expect(cidadesPedidas(rede), everyElement(isNull));

      await _irPara(tester, 'Pets');
      await tester.tap(aPergunta());
      await tester.pumpAndSettle();
      expect(porta.pediu, 1);

      await _irPara(tester, 'Rede');
      expect(
        aPergunta(),
        findsNothing,
        reason:
            'REPROVA: autorizada nos Pets, a Rede que ja estava aberta '
            'continua pedindo a localizacao.',
      );
      expect(
        cidadesPedidas(rede).last,
        'Sao Paulo',
        reason:
            'REPROVA: a Rede mostra a cidade e nao recarregou a agenda '
            'com ela: a lista continua a de todas as cidades.',
      );
      expect(porta.pediu, 1, reason: 'REPROVA: a volta abriu o dialogo.');
    },
  );
}
