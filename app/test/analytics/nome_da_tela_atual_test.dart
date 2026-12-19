// O NOME DA TELA DE UM ERRO EXIBIDO NAO PODE TRAVAR O APP (12/12/2026).
//
// ---------------------------------------------------------------------------
// O DEFEITO
// ---------------------------------------------------------------------------
// A instrumentacao do GA4 (#207, `c6d5d088`) fez `BichuField` e `FaixaDeAviso`
// registrarem a validacao e o erro exibidos, e o nome da tela vinha de
// `nomeDaTelaAtual`, que chamava `GoRouterState.of(context)`. No go_router
// 17.5.0 isso e um `while (true)` (ver `sonda_da_subida.dart`), e ele NAO
// TERMINA quando o contexto esta numa rota que nao e `Page` dentro do
// navegador de um ramo da casca: a subida chega ao navegador do ramo, a
// `Page` da casca acima dele nao esta no registro mais proximo (o do proprio
// ramo), e `Navigator.maybeOf` devolve o proprio navegador.
//
// Na tela: campo com erro numa folha aberta de uma das cinco abas -- uma
// letra no bairro do filtro da Comunidade, a senha errada na exclusao da
// conta -- e o app congela, com a thread de UI a 100%. Na suite: tres
// processos de teste girando ate a esteira cancelar o job aos 20 minutos.
//
// ---------------------------------------------------------------------------
// COMO ESTE ARQUIVO REPROVA O CODIGO ANTIGO SEM GIRAR
// ---------------------------------------------------------------------------
// Um caso que chamasse a funcao antiga numa arvore que prende o laco giraria
// para sempre, que e o defeito. Entao:
//
// 1. **A forma da arvore e afirmada pela SONDA**, que refaz a subida com
//    limite e para no ponto fixo. Ela nao chama o laco.
// 2. **Antes de chamar `nomeDaTelaAtual` numa arvore que prende**, o caso
//    chama [exigirQueNaoSubaEmLaco], que le o fonte e reprova se a funcao
//    voltar a depender de `GoRouterState.of`. O `expect` lanca antes da
//    chamada perigosa.
// 3. **O caso da folha em tela de nivel raiz reprova o codigo antigo pelo
//    COMPORTAMENTO**, e termina: ali o laco antigo lancava e a funcao
//    devolvia `''`; a nova devolve o nome da tela.
//
// Tudo aqui monta o `BichuApp` com o ROTEADOR REAL (`abrirOApp`): a forma da
// arvore que importa e a do app, e nao a de um roteador de brinquedo.

import 'dart:async';
import 'dart:io';

import 'package:bichu/analytics/analitica.dart';
import 'package:bichu/analytics/na_tela.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/telas/mural/comentarios_da_publicacao.dart';
import 'package:bichu/telas/ajuda/tela_de_duvida.dart';
import 'package:bichu/telas/perto/lista_do_diretorio.dart';
import 'package:bichu/telas/perto/pagina_do_local.dart';
import 'package:bichu/telas/rede/secao_da_rede.dart';
import 'package:bichu/widgets/bichu_field.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import '../mural/curtir_e_comentar_test.dart'
    show publicacaoComContagem, redeDaInteracao;
import '../telas/ajuda_de_tela.dart';
import '../telas/filtro_de_bairro_test.dart'
    show abrirAFolha, digitarBairro, entradasComBairro;
import '../telas/perto_com_dados_test.dart' show redeQuePaginaODiretorio;
import 'sonda_da_subida.dart';

/// A medicao que anota o que a arvore mandou medir.
class _Espia implements Analitica {
  final List<String> telas = <String>[];
  final List<({String contexto, String mensagem})> erros =
      <({String contexto, String mensagem})>[];
  final List<({String tela, String campo, String regra})> validacoes =
      <({String tela, String campo, String regra})>[];

  @override
  void telaVista(String nome) => telas.add(nome);

  @override
  void erro({
    required String contexto,
    required String mensagemCurta,
    String? codigo,
  }) =>
      erros.add((contexto: contexto, mensagem: mensagemCurta));

  @override
  void validacaoDeCampo({
    required String tela,
    required String campo,
    required String regra,
  }) =>
      validacoes.add((tela: tela, campo: campo, regra: regra));

  @override
  void criacaoConfirmada(String caminho) {}
}

/// Um widget sem nada, para ter um contexto DENTRO da rota que o caso abriu.
class _Sonda extends StatelessWidget {
  const _Sonda();

  @override
  Widget build(BuildContext context) =>
      const SizedBox(height: 48, child: Center(child: Text('sonda')));
}

/// REPROVA, sem girar, se `nomeDaTelaAtual` voltar a depender do laco.
///
/// Le o fonte e nao chama nada: e o que permite aos casos abaixo chamarem a
/// funcao numa arvore que prende o `GoRouterState.of` sem risco de pendurar a
/// suite. Comentario nao conta (a prosa da funcao cita o nome de proposito).
void exigirQueNaoSubaEmLaco() {
  final fonte = File('lib/analytics/na_tela.dart').readAsStringSync();
  expect(
    fonte,
    contains('String nomeDaTelaAtual(BuildContext context)'),
    reason: 'REPROVA: o portao nao achou a funcao que ele vigia. Um filtro '
        'que nao casa aprova tudo.',
  );
  final codigo = fonte
      .split('\n')
      .where((linha) => !linha.trimLeft().startsWith('//'))
      .join('\n');
  expect(
    RegExp(r'GoRouterState\s*\.\s*(maybeOf|of)\b').hasMatch(codigo),
    isFalse,
    reason: 'REPROVA: `lib/analytics/na_tela.dart` voltou a chamar '
        '`GoRouterState.of`, que e um `while (true)` e NAO TERMINA numa folha '
        'aberta de uma aba. Os casos deste arquivo param aqui de proposito: '
        'chamar a funcao giraria para sempre.',
  );
}

/// Monta o app logado, com a medicao espiada, e para na aba `Comunidade`.
Future<_Espia> _abrirNaComunidade(
  WidgetTester tester, {
  Future<http.Response> Function(http.Request)? rede,
}) async {
  final espia = _Espia();
  await abrirOApp(
    tester,
    rede: rede ??
        redeQuePaginaODiretorio(entradasComBairro(), urls: <Uri>[]),
    deposito: depositoLogado(),
    analitica: espia,
  );
  await tester.tap(find.widgetWithText(NavigationDestination, 'Rede'));
  await tester.pumpAndSettle();
  await tester.tap(
    find.widgetWithText(Tab, AbaDaSecaoRede.comunidade.rotulo),
  );
  await tester.pumpAndSettle();
  return espia;
}

BuildContext _aSonda(WidgetTester tester) =>
    tester.element(find.byType(_Sonda).last);

/// Afirma a forma da arvore em [contexto] e o nome que a funcao devolve.
///
/// A ordem importa: a sonda primeiro (nao chama o laco), o portao do fonte
/// depois, e so entao a funcao.
void _conferir(
  BuildContext contexto,
  _Espia espia, {
  required DesfechoDaSubida subida,
  required String tela,
}) {
  final medida = subirComoOGoRouterState(contexto);
  expect(
    medida.desfecho,
    subida,
    reason: 'REPROVA: a forma da arvore mudou. A subida do `GoRouterState.of` '
        'a partir daqui: $medida',
  );
  exigirQueNaoSubaEmLaco();
  expect(
    nomeDaTelaAtual(contexto),
    tela,
    reason: 'REPROVA: o nome de tela nao e o da tela em que a pessoa esta.',
  );
  expect(
    nomeDaTelaAtual(contexto),
    espia.telas.last,
    reason: 'REPROVA: o nome do erro/validacao difere do `screen_view` que '
        '`ligarTelaVista` mandou para esta mesma tela.',
  );
}

void main() {
  test('PORTAO — `nomeDaTelaAtual` nao depende do laco do go_router', () {
    exigirQueNaoSubaEmLaco();
  });

  // =========================================================================
  // AS FORMAS DE ARVORE DO APP, COM O ROTEADOR REAL
  // =========================================================================
  group('no ramo de uma aba (navegador do `StatefulShellBranch`)', () {
    testWidgets('a página da aba: a subida devolve estado', (tester) async {
      final espia = await _abrirNaComunidade(tester);
      _conferir(
        tester.element(find.byType(ListaDoDiretorio)),
        espia,
        subida: DesfechoDaSubida.devolveEstado,
        tela: 'comunidade',
      );
    });

    testWidgets('FOLHA aberta da aba: a subida NAO TERMINA', (tester) async {
      final espia = await _abrirNaComunidade(tester);
      unawaited(
        showModalBottomSheet<void>(
          context: tester.element(find.byType(ListaDoDiretorio)),
          builder: (_) => const _Sonda(),
        ),
      );
      await tester.pumpAndSettle();
      _conferir(
        _aSonda(tester),
        espia,
        subida: DesfechoDaSubida.naoTermina,
        tela: 'comunidade',
      );
    });

    testWidgets('folha SOBRE folha (a de senha sobre a de excluir a conta)', (
      tester,
    ) async {
      final espia = await _abrirNaComunidade(tester);
      unawaited(
        showModalBottomSheet<void>(
          context: tester.element(find.byType(ListaDoDiretorio)),
          builder: (_) => const _Sonda(),
        ),
      );
      await tester.pumpAndSettle();
      unawaited(
        showModalBottomSheet<void>(
          context: _aSonda(tester),
          builder: (_) => const _Sonda(),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byType(_Sonda), findsNWidgets(2));
      _conferir(
        _aSonda(tester),
        espia,
        subida: DesfechoDaSubida.naoTermina,
        tela: 'comunidade',
      );
    });

    testWidgets('rota EMPURRADA com `Navigator.push` (comentários do Mural)', (
      tester,
    ) async {
      final espia = await _abrirNaComunidade(tester);
      unawaited(
        Navigator.of(tester.element(find.byType(ListaDoDiretorio))).push<void>(
          MaterialPageRoute<void>(builder: (_) => const _Sonda()),
        ),
      );
      await tester.pumpAndSettle();
      _conferir(
        _aSonda(tester),
        espia,
        subida: DesfechoDaSubida.naoTermina,
        tela: 'comunidade',
      );
    });

    testWidgets('DIÁLOGO aberto da aba vai para o navegador raiz: lança', (
      tester,
    ) async {
      // `showDialog` (e `showDatePicker`, `showTimePicker`) usam
      // `useRootNavigator: true` por padrao: a rota nasce no navegador RAIZ,
      // acima do qual nao ha rota, e o laco antigo lancava.
      final espia = await _abrirNaComunidade(tester);
      unawaited(
        showDialog<void>(
          context: tester.element(find.byType(ListaDoDiretorio)),
          builder: (_) => const Dialog(child: _Sonda()),
        ),
      );
      await tester.pumpAndSettle();
      _conferir(
        _aSonda(tester),
        espia,
        subida: DesfechoDaSubida.lanca,
        tela: 'comunidade',
      );
    });

    testWidgets(
        'sub-rota do ramo (`/rede/locais/:slug`): a página devolve estado, a '
        'folha aberta dela NAO TERMINA, e o slug não vai no nome', (
      tester,
    ) async {
      final espia = await _abrirNaComunidade(tester);
      const slug = 'clinica-da-rua-das-flores-123';
      GoRouter.of(tester.element(find.byType(ListaDoDiretorio)))
          .go(Rotas.localDoPertoDe(slug));
      await tester.pumpAndSettle();
      final pagina = tester.element(find.byType(PaginaDoLocal));
      _conferir(
        pagina,
        espia,
        subida: DesfechoDaSubida.devolveEstado,
        tela: 'comunidade/locais/detalhe',
      );

      unawaited(
        showModalBottomSheet<void>(
          context: pagina,
          builder: (_) => const _Sonda(),
        ),
      );
      await tester.pumpAndSettle();
      _conferir(
        _aSonda(tester),
        espia,
        subida: DesfechoDaSubida.naoTermina,
        tela: 'comunidade/locais/detalhe',
      );

      // SEM DADO NO NOME: o identificador do caminho nao chega a medicao.
      final tudo = <String>[
        ...espia.telas,
        for (final e in espia.erros) e.contexto,
        for (final v in espia.validacoes) v.tela,
      ];
      expect(
        tudo.where((nome) => nome.contains('flores') || nome.contains('123')),
        isEmpty,
        reason: 'REPROVA: o slug do local foi parar num nome de tela.',
      );
    });
  });

  group('no navegador raiz (rotas de primeiro nível)', () {
    Future<_Espia> abrirAAjuda(WidgetTester tester) async {
      final espia = await _abrirNaComunidade(tester);
      unawaited(
        GoRouter.of(tester.element(find.byType(ListaDoDiretorio)))
            .push<void>(Rotas.ajuda),
      );
      await tester.pumpAndSettle();
      return espia;
    }

    testWidgets('a página: a subida devolve estado', (tester) async {
      final espia = await abrirAAjuda(tester);
      _conferir(
        tester.element(find.byType(TelaDeDuvida)),
        espia,
        subida: DesfechoDaSubida.devolveEstado,
        tela: 'perfil/ajuda',
      );
    });

    testWidgets(
        'ISCA — folha aberta de tela raiz: o laço antigo lançava e o nome '
        'saía vazio; agora é o da tela', (tester) async {
      // ESTE CASO REPROVA O CODIGO ANTIGO PELO COMPORTAMENTO, E TERMINA:
      // aqui a subida lanca (nao ha rota acima do navegador raiz), o
      // `on Object` devolvia `''`, e o erro exibido numa folha ia para o GA4
      // sem tela.
      final espia = await abrirAAjuda(tester);
      unawaited(
        showModalBottomSheet<void>(
          context: tester.element(find.byType(TelaDeDuvida)),
          builder: (_) => const _Sonda(),
        ),
      );
      await tester.pumpAndSettle();
      final contexto = _aSonda(tester);
      expect(
        subirComoOGoRouterState(contexto).desfecho,
        DesfechoDaSubida.lanca,
      );
      expect(
        nomeDaTelaAtual(contexto),
        'perfil/ajuda',
        reason: 'REPROVA: a funcao voltou a ler o `GoRouterState` do '
            'contexto, que numa folha nao existe.',
      );
      expect(nomeDaTelaAtual(contexto), espia.telas.last);
    });

    testWidgets(
        'ISCA — a tela aberta com `push` tem o nome DELA, e ao voltar o nome '
        'é o da aba de novo', (tester) async {
      // DESLIGAR PARA VER REPROVAR: em `nomeDaTelaAtual`, troque
      // `roteador.state.uri` por `roteador.routeInformationProvider.value.uri`.
      // Depois de um `push` o provedor volta, calado, ao endereco de baixo, e
      // o erro de um formulario empurrado sai com o nome da aba de tras.
      final espia = await abrirAAjuda(tester);
      final roteador = GoRouter.of(tester.element(find.byType(TelaDeDuvida)));
      expect(
        nomeDaTela(roteador.routeInformationProvider.value.uri),
        'comunidade',
        reason: 'A PREMISSA DESTA ISCA: o provedor NAO guarda a rota '
            'empurrada. Se isto mudar no go_router, a isca deixa de morder.',
      );
      expect(nomeDaTelaAtual(tester.element(find.byType(TelaDeDuvida))),
          'perfil/ajuda');
      expect(espia.telas.last, 'perfil/ajuda');

      roteador.pop();
      await tester.pumpAndSettle();
      expect(find.byType(TelaDeDuvida), findsNothing);
      expect(
        nomeDaTelaAtual(tester.element(find.byType(ListaDoDiretorio))),
        'comunidade',
        reason: 'REPROVA: depois de voltar, o nome ficou preso na tela que '
            'fechou.',
      );
    });

    testWidgets('rota empurrada com `Navigator.push` (visualizador): lança', (
      tester,
    ) async {
      final espia = await abrirAAjuda(tester);
      unawaited(
        Navigator.of(tester.element(find.byType(TelaDeDuvida))).push<void>(
          MaterialPageRoute<void>(builder: (_) => const _Sonda()),
        ),
      );
      await tester.pumpAndSettle();
      _conferir(
        _aSonda(tester),
        espia,
        subida: DesfechoDaSubida.lanca,
        tela: 'perfil/ajuda',
      );
    });
  });

  group('fora do roteador do app', () {
    testWidgets('sem roteador nenhum: o nome é vazio', (tester) async {
      await tester.pumpWidget(const MaterialApp(home: _Sonda()));
      final contexto = _aSonda(tester);
      expect(
        subirComoOGoRouterState(contexto).desfecho,
        DesfechoDaSubida.lanca,
      );
      expect(nomeDaTelaAtual(contexto), '');
    });

    testWidgets(
        'navegador aninhado sob rota comum, sem go_router: a subida NAO '
        'TERMINA, e o nome é vazio', (tester) async {
      // O app nao tem `Navigator(` proprio em `lib/`. A forma fica aqui
      // porque e a mais simples que prende o laco, e porque um teste de
      // widget isolado pode monta-la sem querer.
      await tester.pumpWidget(
        MaterialApp(
          home: Navigator(
            onGenerateRoute: (_) =>
                MaterialPageRoute<void>(builder: (_) => const _Sonda()),
          ),
        ),
      );
      final contexto = _aSonda(tester);
      expect(
        subirComoOGoRouterState(contexto).desfecho,
        DesfechoDaSubida.naoTermina,
      );
      exigirQueNaoSubaEmLaco();
      expect(nomeDaTelaAtual(contexto), '');
    });
  });

  // =========================================================================
  // OS FLUXOS DE VERDADE, DE PONTA A PONTA
  // =========================================================================
  group('fluxo real, com o que a medição recebeu', () {
    testWidgets(
        'Comunidade > filtros > uma letra no bairro: a validação é medida '
        'com a tela do `screen_view`, e o app segue vivo', (tester) async {
      final espia = await _abrirNaComunidade(tester);
      await abrirAFolha(tester);
      final campo = tester.element(
        find.byWidgetPredicate(
          (w) => w is BichuField && w.rotulo == ListaDoDiretorio.rotuloDoBairro,
        ),
      );
      // DESDE 18/12/2026 A FOLHA NASCE NO NAVEGADOR RAIZ (`abrirFolha`, em
      // `widgets/folha_por_cima.dart`): ela cobre a barra de baixo. A subida
      // do campo deixou de prender no navegador do ramo e passou a LANCAR, a
      // forma da rota sem `Page`; o que este caso mede continua igual: o
      // nome da tela vem do roteador, e o app segue vivo.
      expect(
        subirComoOGoRouterState(campo).desfecho,
        DesfechoDaSubida.lanca,
        reason: 'REPROVA: a folha de filtros voltou a nascer no navegador do '
            'ramo, por baixo da barra de baixo.',
      );
      exigirQueNaoSubaEmLaco();

      await digitarBairro(tester, 'P');

      expect(
        espia.validacoes,
        <({String tela, String campo, String regra})>[
          (
            tela: 'comunidade',
            campo: 'bairro',
            regra: ListaDoDiretorio.validacaoDoBairro,
          ),
        ],
        reason: 'REPROVA: a validacao exibida na folha nao foi medida, ou foi '
            'medida com outra tela.',
      );
      expect(espia.validacoes.single.tela, espia.telas.last);
      // Vivo: a folha continua respondendo depois do erro.
      await digitarBairro(tester, 'Pi');
      expect(find.text(ListaDoDiretorio.validacaoDoBairro), findsNothing);
    });

    testWidgets(
        'Mural > comentários > falha ao comentar: o erro é medido com a tela '
        'do `screen_view`', (tester) async {
      final espia = _Espia();
      await abrirOApp(
        tester,
        rede: redeDaInteracao(
          capturado: <http.Request>[],
          publicacao: publicacaoComContagem(),
          respostaDoComentar: () => problema('internal-error', 500),
        ),
        deposito: depositoLogado(),
        analitica: espia,
      );
      await tester.tap(find.widgetWithText(NavigationDestination, 'Mural'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Comentar').first);
      await tester.pumpAndSettle();

      final comentarios = tester.element(find.byType(ComentariosDaPublicacao));
      expect(
        subirComoOGoRouterState(comentarios).desfecho,
        DesfechoDaSubida.naoTermina,
        reason: 'REPROVA: a tela de comentarios deixou de ser uma rota '
            'empurrada no ramo do Mural.',
      );
      exigirQueNaoSubaEmLaco();

      final antes = espia.erros.length;
      await tester.enterText(
        find.descendant(
          of: find.byType(ComentariosDaPublicacao),
          matching: find.byType(TextField),
        ),
        'que lindo',
      );
      await tester.pumpAndSettle();
      await tester.tap(
        find.widgetWithText(BotaoPrimario, ComentariosDaPublicacao.enviar),
      );
      await tester.pumpAndSettle();

      final novos = espia.erros.sublist(antes);
      expect(
        novos,
        isNotEmpty,
        reason: 'REPROVA: a falha de comentar nao mostrou faixa de erro, e '
            'este caso nao mede o que diz medir.',
      );
      expect(novos.last.contexto, 'mural');
      expect(novos.last.contexto, espia.telas.last);
    });
  });
}
