// O VISUAL DO APP APROVADO PELO CLIENTE EM 17/12/2026.
//
// Cada caso aqui cobra uma regra do visual que o cliente aprovou ("agora sim,
// ficou maravilhoso, pode seguir"), e cobra pelo TOKEN, nunca por hex
// digitado: a cor vem de `bichu_tokens.g.dart`, que sai de design/tokens.json.
// Mudar a cor e mudar o token; mudar o desenho e mudar este arquivo.
//
// O claro e o aprovado. O escuro e a contraparte desenhada pelo guia e ainda
// NAO foi aprovado; os casos dele cobram o que esta no codigo, para que uma
// troca nao passe calada.

import 'package:bichu/telas/casca_com_abas.dart';
import 'package:bichu/theme/bichu_colors.dart';
import 'package:bichu/theme/bichu_theme.dart';
import 'package:bichu/theme/bichu_tokens.g.dart';
import 'package:bichu/theme/borda_com_halo.dart';
import 'package:bichu/theme/sistema_visual.dart';
import 'package:bichu/widgets/bichu_field.dart';
import 'package:bichu/widgets/faixa_de_aviso.dart';
import 'package:bichu/widgets/vazio_com_cena.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../folha/massa_da_casca.dart';
import '../telas/ajuda_de_tela.dart';

Widget _noTema(ThemeData tema, Widget filho) {
  return MaterialApp(
    theme: tema,
    home: Scaffold(body: Center(child: filho)),
  );
}

Color _corDoTexto(WidgetTester tester, String texto) {
  final estilo = tester.widget<Text>(find.text(texto)).style;
  return estilo!.color!;
}

void main() {
  const appClaro = BichuCoresDoApp.claro;
  const appEscuro = BichuCoresDoApp.escuro;
  const claro = BichuCores.claro;
  const escuro = BichuCores.escuro;

  group('barra de topo', () {
    test('carmim com tinta marfim no claro', () {
      final barra = BichuTheme.claro.appBarTheme;
      expect(barra.backgroundColor, appClaro.barra);
      expect(barra.foregroundColor, appClaro.sobreBarra);
      expect(barra.titleTextStyle?.color, appClaro.sobreBarra);
      // A barra e o carmim de estrutura, o mesmo `primary` do tema.
      expect(appClaro.barra, claro.primary);
    });

    test('carmim pressionado com tinta marfim no escuro', () {
      final barra = BichuTheme.escuro.appBarTheme;
      expect(barra.backgroundColor, appEscuro.barra);
      expect(barra.foregroundColor, appEscuro.sobreBarra);
    });
  });

  group('pagina e cartao', () {
    test('o Scaffold pinta a pagina do app nos dois temas', () {
      expect(BichuTheme.claro.scaffoldBackgroundColor, appClaro.pagina);
      expect(BichuTheme.escuro.scaffoldBackgroundColor, appEscuro.pagina);
    });

    test('o cartao e papel com sombra no claro e linha no escuro', () {
      final noClaro = SistemaVisual.claro.cartaoDe(const BoxDecoration());
      expect(noClaro.color, appClaro.papel);
      expect(noClaro.boxShadow, BichuSombra.sm);
      expect(noClaro.border, isNull);

      final noEscuro = SistemaVisual.temaEscuro.cartaoDe(const BoxDecoration());
      expect(noEscuro.color, appEscuro.papel);
      expect(noEscuro.boxShadow, isNull, reason: 'paragrafo 9.3 do guia');
      expect(
        noEscuro.border,
        Border.all(color: appEscuro.linha, width: BichuBorda.hairline),
      );
    });
  });

  group('campo', () {
    final campos = BichuTheme.claro.inputDecorationTheme;

    test('em repouso: papel, borda carmim de 1 dp', () {
      final repouso = campos.enabledBorder! as OutlineInputBorder;
      expect(repouso.borderSide.color, claro.primary);
      expect(repouso.borderSide.width, BichuBorda.hairline);
      expect(
        campos.fillColor is WidgetStateColor
            ? (campos.fillColor! as WidgetStateColor).resolve(<WidgetState>{})
            : campos.fillColor,
        appClaro.papel,
      );
    });

    test('em foco: borda de 3 dp na cor de foco e anel manteiga', () {
      final foco = campos.focusedBorder!;
      expect(foco, isA<BordaComHalo>());
      foco as BordaComHalo;
      expect(foco.borderSide.width, BichuBorda.focusWidth);
      expect(foco.borderSide.color, claro.focusRing);
      expect(foco.halo, claro.actionFillRawDoNotUseAsText);
    });

    test('em erro: borda brasa de 2 dp, e o foco em erro segue brasa', () {
      final erro = campos.errorBorder! as OutlineInputBorder;
      expect(erro.borderSide.color, claro.error);
      expect(erro.borderSide.width, BichuBorda.medium);
      final focoEmErro = campos.focusedErrorBorder! as BordaComHalo;
      expect(focoEmErro.borderSide.color, claro.error);
    });

    testWidgets('o rotulo e carmim, e vai para a cor de erro com erro', (
      tester,
    ) async {
      final controlador = TextEditingController();
      addTearDown(controlador.dispose);
      await tester.pumpWidget(
        _noTema(
          BichuTheme.claro,
          Column(
            children: <Widget>[
              BichuField(rotulo: 'Nome', controlador: controlador),
              BichuField(
                rotulo: 'E-mail',
                controlador: controlador,
                erro: 'Confira o e-mail',
              ),
            ],
          ),
        ),
      );
      expect(_corDoTexto(tester, 'Nome'), claro.primary);
      expect(_corDoTexto(tester, 'E-mail'), claro.error);
    });
  });

  group('acao', () {
    test('a acao principal e manteiga com tinta escura, nos dois temas', () {
      for (final tema in <ThemeData>[BichuTheme.claro, BichuTheme.escuro]) {
        final estilo = tema.filledButtonTheme.style!;
        final cores = tema.extension<BichuColors>()!.cores;
        expect(
          estilo.backgroundColor!.resolve(<WidgetState>{}),
          cores.actionFillRawDoNotUseAsText,
        );
        expect(
          estilo.foregroundColor!.resolve(<WidgetState>{}),
          cores.onActionFill,
        );
      }
    });

    test('o secundario e contornado em carmim', () {
      final estilo = BichuTheme.claro.outlinedButtonTheme.style!;
      final lado = estilo.side!.resolve(<WidgetState>{})!;
      expect(lado.color, claro.primary);
      expect(estilo.foregroundColor!.resolve(<WidgetState>{}), claro.primary);
    });

    test('o snackbar e carmim pressionado, e a acao NAO e manteiga', () {
      final snack = BichuTheme.claro.snackBarTheme;
      expect(snack.backgroundColor, appClaro.snackbar);
      expect(snack.contentTextStyle?.color, appClaro.sobreBarra);
      // Manteiga e so preenchimento (`nunca-texto` em tokens.json).
      expect(snack.actionTextColor, appClaro.sobreBarra);
      expect(snack.actionTextColor, isNot(claro.actionFillRawDoNotUseAsText));
    });
  });

  group('barra de baixo', () {
    test('papel com a pilula manteiga no escolhido', () {
      final barra = BichuTheme.claro.navigationBarTheme;
      expect(barra.backgroundColor, appClaro.papel);
      expect(barra.indicatorColor, claro.actionFillRawDoNotUseAsText);
    });

    test('no escuro o icone escolhido vai para a tinta da manteiga', () {
      // O carmim claro do escuro sobre a manteiga mede 1,15:1; a tinta
      // escura da manteiga mede o mesmo par do botao principal.
      expect(SistemaVisual.temaEscuro.iconeDaAbaEscolhida, escuro.onActionFill);
      expect(SistemaVisual.claro.iconeDaAbaEscolhida, claro.primary);
    });

    testWidgets('o contador da aba e carmim com aro no papel da barra', (
      tester,
    ) async {
      await tester.pumpWidget(
        _noTema(
          BichuTheme.claro,
          const DistintivoDaAba(glifo: Icon(Icons.pets), naoLidas: 3),
        ),
      );
      final caixa = tester.widget<Container>(
        find.ancestor(of: find.text('3'), matching: find.byType(Container)),
      );
      final decoracao = caixa.decoration! as BoxDecoration;
      expect(decoracao.color, claro.primary);
      expect(decoracao.boxShadow, hasLength(1));
      expect(decoracao.boxShadow!.single.color, appClaro.papel);
      expect(decoracao.boxShadow!.single.blurRadius, 0);
    });
  });

  group('sino', () {
    testWidgets('o contador do sino e manteiga com tinta escura', (
      tester,
    ) async {
      // O app inteiro: o sino le o `Escopo`, e a rede falsa da folha devolve
      // 3 avisos nao lidos.
      await abrirOApp(tester, rede: redeDaCasca(), deposito: depositoLogado());
      await abrirAAba(tester, 'Pets');
      final numero = find.descendant(
        of: find.byType(SinoDeNotificacoes),
        matching: find.text('3'),
      );
      expect(numero, findsOneWidget);
      final caixa = tester.widget<Container>(
        find.ancestor(of: numero, matching: find.byType(Container)).first,
      );
      final decoracao = caixa.decoration! as BoxDecoration;
      expect(decoracao.color, claro.actionFillRawDoNotUseAsText);
      expect(tester.widget<Text>(numero).style!.color, claro.onActionFill);
    });
  });

  group('faixa e vazio', () {
    testWidgets('a faixa de erro tem a altura do que diz, e nao a da tela', (
      tester,
    ) async {
      // A faixa posta direto no corpo de uma lista que falhou esticava o fundo
      // de erro ate a barra de baixo (retrato 32 do claro, antes do conserto).
      await tester.pumpWidget(
        MaterialApp(
          theme: BichuTheme.claro,
          home: Scaffold(
            body: FaixaDeAviso(
              texto: 'Isso nao esta mais aqui.',
              rotuloDaAcao: 'Tentar de novo',
              aoTocarNaAcao: () {},
            ),
          ),
        ),
      );
      final altura = tester.getSize(find.byType(FaixaDeAviso)).height;
      expect(altura, lessThan(200));
    });

    testWidgets('o vazio sem cena guarda o cartao e tira so a imagem', (
      tester,
    ) async {
      await tester.pumpWidget(
        _noTema(
          BichuTheme.claro,
          const Column(
            children: <Widget>[
              VazioComCena(titulo: 'Com cena'),
              VazioComCena(titulo: 'Sem cena', comCena: false),
            ],
          ),
        ),
      );
      Finder imagemEm(String titulo) => find.descendant(
        of: find.ancestor(
          of: find.text(titulo),
          matching: find.byType(VazioComCena),
        ),
        matching: find.byType(Image),
      );
      expect(imagemEm('Com cena'), findsOneWidget);
      expect(imagemEm('Sem cena'), findsNothing);
      expect(_corDoTexto(tester, 'Sem cena'), SistemaVisual.claro.estrutura);
    });
  });
}
