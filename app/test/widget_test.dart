import 'package:bichu/app.dart';
import 'package:bichu/config/app_config.dart';
import 'package:bichu/sessao/deposito_de_sessao.dart';
import 'package:bichu/telas/casca_com_abas.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'telas/ajuda_de_tela.dart';

void main() {
  setUp(AppConfig.limparParaTeste);

  Future<void> abrirOApp(WidgetTester tester) async {
    await tester.pumpWidget(
      BichuApp(
        config: AppConfig.carregar(apiBaseUrlDeTeste: 'http://localhost:3000'),
        deposito: DepositoEmMemoria(),
      ),
    );
    await tester.pumpAndSettle();
  }

  /// Vai para `Perfil`, que e onde moram as portas de conta (BICHUS-232).
  Future<void> irParaPerfil(WidgetTester tester) async {
    await irParaAConta(tester);
  }

  testWidgets('abre deslogado em REDE, com as cinco secoes visiveis',
      (tester) async {
    // **A ABA DE ARRANQUE MUDOU EM 18/10/2026.** Era `Pets`; o cliente pediu
    // literalmente *"quando o usuário fizer o login ou abrir o app, traga a
    // pagina da rede como padrão"*, e `Rotas.destinoDoArranque` passou a
    // devolver `rede`. Este caso e o que MEDE isso, e por isso ele nao foi
    // apagado nem afrouxado: so trocou de lado.
    //
    // **E ele mede deslogado de proposito.** A frase do cliente cobre os dois
    // arranques, e a `Rede` abre para visitante: a casca de abas e visivel sem
    // sessao (UX 5.2) e `GET /network/events` e rota publica. Se um dia a
    // `Rede` passasse a exigir conta, este caso seria o primeiro a acusar.
    await abrirOApp(tester);

    // Deslogado e um estado de navegacao, nao um muro: nenhuma aba some,
    // nenhuma fica desabilitada. A lista vem do registro, e nao escrita a
    // mao: escrita a mao ela continuaria dizendo `Perdidos` para sempre.
    //
    // `visiveisEm`, e nao `destinos`: desde 19/10 o registro tem uma entrada
    // que a barra NAO pinta -- a conta, cuja porta virou a foto da barra de
    // topo. Cobrar um slot para ela aqui mediria uma barra que nao existe.
    for (final destino in CascaComAbas.visiveisEm(
      CascaComAbas.configuracao,
    )) {
      expect(
        find.widgetWithText(NavigationDestination, destino.rotulo),
        findsOne,
        reason: 'REPROVA: a secao "${destino.rotulo}" nao esta na barra '
            'deslogada.',
      );
    }
    expect(
      find.widgetWithText(AppBar, 'Rede'),
      findsOne,
      reason: 'REPROVA: o app nao abriu na `Rede`. A aba de arranque e decisao '
          'do cliente de 18/10/2026 e mora em `Rotas.destinoDoArranque`.',
    );
    expect(
      find.widgetWithText(AppBar, 'Pets'),
      findsNothing,
      reason: 'REPROVA: o app voltou a abrir em `Pets`.',
    );
  });

  testWidgets('o app fala pt-BR, e o Flutter tambem', (tester) async {
    // O app sempre foi escrito em portugues; o que saia em ingles era o que o
    // FRAMEWORK desenha. Isso nao aparece lendo a tela: aparece no tooltip de
    // voltar, no menu de colar e, principalmente, no que o VoiceOver e o
    // TalkBack leem. O teste olha para o delegate resolvido, e nao para uma
    // string traduzida qualquer, porque e a resolucao do locale que quebra
    // quando alguem remove `supportedLocales` achando que e enfeite.
    await abrirOApp(tester);

    final contexto = tester.element(find.byType(Scaffold).first);
    expect(Localizations.localeOf(contexto), const Locale('pt', 'BR'));

    final materiais = MaterialLocalizations.of(contexto);
    expect(materiais.backButtonTooltip, 'Voltar');
    expect(materiais.pasteButtonLabel, 'Colar');

    // O leitor de tela le este rotulo em toda gaveta do app.
    expect(materiais.drawerLabel, isNotEmpty);
  });

  testWidgets('as cinco secoes abrem sem conta, com o titulo curto',
      (tester) async {
    await abrirOApp(tester);

    // **O titulo da barra de topo e o nome curto da secao, igual ao rotulo da
    // aba** (UX 25.7.2 e 27.4.2). Antes desta historia o Inicio deslogado
    // abria com o titulo `Bichu`, que nao era o rotulo de aba nenhuma; a
    // regra de "a mesma palavra nos dois lugares" e o que faz a casca servir
    // para conferir nomenclatura.
    //
    // Agora sao as CINCO, e nao tres: `Escanear` deixou de ser aba e virou
    // rota irma da casca, entao nao ha mais a excecao sem barra de topo aqui.
    //
    // **So os slots que SAO ramo**, e a distincao e de 19/10: o slot de
    // mensagens EMPURRA uma rota em vez de trocar de ramo, porque a tela dela
    // e de outro agente e nao existe nesta arvore -- tocar nele nao abre uma
    // secao da casca com titulo proprio. A conta nao tem slot nenhum.
    for (final destino in CascaComAbas.visiveisEm(
      CascaComAbas.configuracao,
    ).where((d) => d.ehRamo)) {
      await tester.tap(
        find.widgetWithText(NavigationDestination, destino.rotulo),
      );
      await tester.pumpAndSettle();
      expect(
        find.widgetWithText(AppBar, destino.rotulo),
        findsOne,
        reason: 'REPROVA: a secao ${destino.rotulo} precisa abrir deslogada, '
            'com o titulo igual ao rotulo da aba.',
      );
    }
  });

  testWidgets('deslogado, o caminho para criar conta esta em `Perfil`',
      (tester) async {
    await abrirOApp(tester);
    // A PORTA MUDOU DE SECAO EM 22/09 (BICHUS-232), e nao desapareceu.
    //
    // Era `Cadastrar meu pet` na secao de aterrissagem, e o cliente pediu que
    // saisse dali: cadastro e conta, e `Pets` e a vizinhanca. `Perfil`
    // deslogado ja oferecia `Entrar` e `Criar conta` -- o botao da aterrissagem
    // era a duplicata, nao o caminho.
    await irParaPerfil(tester);
    await tester.tap(find.text('Criar conta'));
    await tester.pumpAndSettle();

    expect(find.widgetWithText(AppBar, 'Criar conta'), findsOne);
    expect(find.text('E-mail'), findsOne);
    expect(find.text('Senha'), findsOne);
    // O requisito e dito antes do erro, e desde 22/09 (BICHUS-29) ele e uma
    // lista ao vivo com as QUATRO recusas da politica, e nao uma frase fixa
    // com uma delas. A cobranca das quatro esta em
    // `test/telas/senha_ao_vivo_test.dart`; aqui basta que a tela abra com o
    // requisito a vista.
    expect(find.textContaining('Pelo menos 10 caracteres'), findsOne);
  });

  testWidgets('a senha curta e recusada antes de gastar uma ida a rede',
      (tester) async {
    await abrirOApp(tester);
    await irParaPerfil(tester);
    await tester.tap(find.text('Criar conta'));
    await tester.pumpAndSettle();

    // O nome e OBRIGATORIO desde 18/10/2026 (queixa do cliente), e o botao do
    // rodape fica bloqueado sem ele. Sem esta linha o cadastro nao sai e o
    // caso deixa de medir o que ele existe para medir.
    await tester.enterText(find.byType(TextField).at(0), 'Marina Prado');
    // O apelido, obrigatorio no cadastro desde 18/12/2026.
    await tester.enterText(find.byType(TextField).at(1), 'marina-prado');
    // A F1.1 GANHOU DOIS CAMPOS EM 18/10/2026, e os indices andaram: a ordem e
    // Nome(0), Apelido(1), Data de nascimento(2), E-mail(3), Senha(4). A data
    // e OBRIGATORIA e bloqueia o botao enquanto estiver incompleta, e sem ela
    // este caso passaria a medir o bloqueio do botao em vez da recusa da senha.
    await tester.enterText(find.byType(TextField).at(2), '12/05/1990');
    await tester.enterText(
      find.byType(TextField).at(3),
      'marina@exemplo.com.br',
    );
    await tester.enterText(find.byType(TextField).at(4), 'curta');
    // Sem rolagem: o botao mora na barra fixa do rodape desde 23/09/2026.
    await tester.tap(find.widgetWithText(FilledButton, 'Criar conta'));
    await tester.pumpAndSettle();

    expect(find.text('A senha precisa de pelo menos 10 caracteres.'), findsOne);
  });

  testWidgets('a tela de entrar oferece a saida para a recuperacao de senha',
      (tester) async {
    await abrirOApp(tester);
    await irParaAConta(tester);
    await tester.tap(find.widgetWithText(FilledButton, 'Entrar'));
    await tester.pumpAndSettle();

    expect(find.text('Esqueci minha senha'), findsOne);
  });

  testWidgets('a confirmacao de recuperacao e opaca sobre a conta existir',
      (tester) async {
    await abrirOApp(tester);
    await irParaAConta(tester);
    await tester.tap(find.widgetWithText(FilledButton, 'Entrar'));
    await tester.pumpAndSettle();
    // O visual de 17/12/2026 deixou o formulario de Entrar mais alto, e o link
    // ficou atras da barra de acao fixa na janela de 800 x 600: `tocar` rola.
    await tocar(tester, find.text('Esqueci minha senha'));

    expect(
      find.textContaining('Digite o e-mail da sua conta'),
      findsOne,
    );
  });

  testWidgets('a escala de fonte do sistema e respeitada ate 200%',
      (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MediaQuery(
        data: const MediaQueryData(textScaler: TextScaler.linear(2)),
        child: BichuApp(
          config:
              AppConfig.carregar(apiBaseUrlDeTeste: 'http://localhost:3000'),
          deposito: DepositoEmMemoria(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Nenhum container de texto tem altura fixa, entao a tela cresce em vez de
    // estourar. O teste falha com excecao de layout se algum tiver.
    expect(tester.takeException(), isNull);
  });
}
