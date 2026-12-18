// F2.1 — Leitor de QR. **Hoje: o QR de convite de um tutor.**
//
// ===========================================================================
// O QUE ESTA TELA DEIXOU DE SER, EM 16/12/2026
// ===========================================================================
//
// Ela era o leitor da PLAQUINHA, a cunha de quem acha um animal na rua: lia o
// QR da coleira, resolvia o codigo da tag e abria a pagina do pet. Decisao do
// cliente, literal: *"nao tem mais qrcode e nem codigo para ele digitar, o que
// tem e NFC para o usuario aproximar o celular da tag. Mas nos eventos, um
// usuario pode escanear o celular do outro no perfil/pet para abrir a pagina e
// eles se adicionarem"*.
//
// O leitor por camera FICOU, e so para a segunda metade da frase: conectar
// tutor com tutor pelo QR de convite. O que saiu junto, e que este arquivo
// media:
//
//   - a resolucao do codigo da tag (a plaquinha agora abre no NAVEGADOR, pelo
//     NFC, sem passar por tela nenhuma do app);
//   - o campo de 16 simbolos e todo o caminho de DIGITAR o codigo;
//   - a tela de sem conexao que pintava o codigo lido para copiar.
//
// **E A PORTA DEIXOU DE SERVIR A QUEM NAO TEM CONTA**, que era uma garantia
// explicita deste arquivo e do `casca_de_cinco_secoes_test.dart`. Ela existia
// porque quem acha um cachorro na rua pode nao ter conta nenhuma; esse
// caminho agora e o NFC, que nao pede app nem cadastro. O que sobrou aqui e
// conexao entre duas pessoas que ja sao usuarias, e por isso `abrirOLeitor`
// monta o app LOGADO.
//
// ===========================================================================
// AS ISCAS DE HOJE
// ===========================================================================
//
// 1. Se alguem devolver a barra de topo a esta tela, o primeiro caso reprova.
//    A ausencia dela e desenho: o design system 11.11 lista o leitor de camera
//    entre as telas de tarefa unica.
// 2. **A camera deixou de ter um segundo caminho DENTRO da tela, e isso e a
//    inversao mais importante deste arquivo.** Nao ha mais `Digitar o
//    código`: nao ha codigo para digitar. O que a tela deve a quem nao pode
//    usar a camera e DIZER para onde ir -- procurar a pessoa pelo nome na
//    Comunidade --, e os casos do meio cobram esse texto em cada estado, mais
//    a ausencia de qualquer campo de digitacao.
// 3. Se a tela pedir a permissao **na montagem**, o caso do contador reprova.
//    No iOS o dialogo aparece uma vez so na vida do app; gasta-lo antes de a
//    pessoa tocar em nada e um estrago que nenhum texto de tela desfaz.
// 4. Se a tela voltar a MANDAR CODIGO DE TAG AO SERVIDOR, o grupo da camera
//    reprova. Ler a plaquinha com a camera nao e so inutil: ela chegaria numa
//    tela que o app nao alcanca mais.
// 5. Se a falha de conexao voltar a PINTAR O TOKEN LIDO na tela, o grupo de
//    semantica reprova. O token de convite e credencial.
//
// A GEOMETRIA do visor (ha camera atras da moldura?) NAO e medida aqui: ela
// mora em `leitor_nao_finge_camera_test.dart`, que a mede nos dois sentidos.
// A TRIAGEM entre os dois QR mora em `caminhos_de_conexao_test.dart`.
//
// ===========================================================================
// OS SETE ARQUIVOS DE TESTE QUE MORRERAM EM 16/12/2026, UM POR UM
// ===========================================================================
//
// A regra desta frente era clara: **nao apagar caso de teste, inverter a
// isca.** Ela foi seguida em todo arquivo cuja PERGUNTA sobreviveu. Sete
// arquivos foram apagados mesmo assim, e o motivo e sempre o mesmo: a tela ou o
// controle que eles mediam saiu inteiro, e uma isca sem sujeito nao e uma isca
// invertida -- e um caso verde por vacuidade. Este e o inventario, com o que
// cada um media, para que a perda esteja escrita onde se le e nao so numa
// mensagem de commit:
//
//   - `mascara_do_codigo_da_tag_test.dart` (11 casos): a mascara do campo de 16
//     simbolos -- quatro grupos de quatro, o hifen que so aparece quando o grupo
//     fecha, maiusculizacao, colagem com pontuacao, o cursor onde a pessoa
//     deixou, `I`/`L`/`O` passando intactos porque quem os troca e o servidor.
//     Nao ha campo.
//   - `codigo_da_tag_sem_truncar_test.dart` (9 casos): o campo nao ter teto de
//     16 (o 17o simbolo entra e aparece), `Continuar` com forma invalida nao
//     gastar chamada ao servidor, e colar nos tres formatos chegar ao servidor.
//     Nao ha campo nem `Continuar`.
//   - `teclado_no_campo_do_codigo_test.dart` (3 casos): o MESMO elemento de
//     campo atravessar o teclado subindo e descendo, sem perder o que foi
//     digitado. Nao ha campo nem teclado nesta jornada.
//   - `leitor_abre_sem_teclado_test.dart` (4 casos): o campo montar SEM foco e o
//     teclado NAO ser pedido a plataforma na abertura -- um leitor que abre com
//     meia tela coberta de teclado nao le nada. Nao ha campo.
//   - `codigo_digitado_nao_acusa_a_plaquinha_test.dart` (13 casos): o 404 do
//     codigo DIGITADO dizer "confira o que voce digitou" em vez de culpar a
//     plaquinha, e nao vazar para o 400, o 429 nem para o caminho lido pela
//     camera. Nao ha codigo digitado; o 404 do caminho lido continua medido
//     neste arquivo.
//   - `qr_na_tela_test.dart` (12 casos): a imagem do QR da plaquinha na ficha do
//     pet -- o `Authorization: Bearer` na requisicao, o 401 com `Tentar de
//     novo`, a imagem nao encostar no disco, e morrer no logout. **A metade do
//     logout virou prosa datada em `sessao/limpezas_ao_sair_test.dart`**, onde a
//     entrada do cofre morava.
//   - `qr_do_pet_na_pagina_test.dart` (9 casos): o QR da plaquinha na ficha e a
//     porta do gerador local. **TRES DOS NOVE NAO ERAM SOBRE A PLAQUINHA e
//     foram SALVOS**: o grupo `o gerador de QR existe para UM dado, e so para
//     ele` mudou de casa para `sem_acao_de_qr_do_usuario_test.dart`, que e o
//     arquivo do QR que ficou. O contrapeso que cobrava "o QR da plaquinha vem
//     do servidor" virou o invariante inteiro: `app/lib` desenha UM QR e busca
//     NENHUM.
//
// **O QUE DE FATO SE PERDEU, e vale dizer por extenso:** a cobertura de
// digitacao de codigo (36 casos nos quatro primeiros arquivos). Ela nao tem
// para onde ir, porque o produto nao tem mais campo nenhum onde a pessoa copie
// algo impresso num objeto. Se um dia voltar um codigo digitado -- numa
// plaquinha de reposicao, por exemplo --, estes arquivos estao no historico de
// `origin/main` 79dd0b63 e a mascara era `escanear/mascara_do_codigo_da_tag.dart`.

import 'dart:io';
import 'dart:ui' show Tristate;

import 'package:bichu/api/falhas.dart';
import 'package:bichu/api/mensagens_de_erro.dart';
import 'package:bichu/api/problem.dart';
import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/dispositivo/leitor_de_qr.dart';
import 'package:bichu/telas/escanear/tela_leitor_de_qr.dart';
import 'package:bichu/telas/pet/textos_do_cadastro.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

void main() {
  Future<http.Response> semServidor(http.Request _) async {
    // O backend nao tem `GET /v1/tags/{code}` ainda. O teste nao inventa uma
    // resposta de sucesso para essa rota: quando ele precisa de uma resposta,
    // ele manda a que o CONTRATO declara para aquele caso.
    return http.Response('', 404);
  }

  /// O QR que a plaquinha de verdade carrega: `{base}/t/{codigo}`.
  ///
  /// Continua aqui porque a tela continua TRIANDO por ele -- so que para
  /// RECUSAR, e e isso que o grupo da camera mede.
  const String codigoImpresso = '7K2MQ1D4B8NV3XZ0';
  const String qrDaPlaquinha = 'https://bichu.app/t/$codigoImpresso';

  /// Um token como `opaqueToken` o produz: 32 bytes em base64url, 43 simbolos.
  const String tokenDeConvite =
      'AbC1dEf2GhI3jKl4MnO5pQr6StU7vWx8YzA9bCd0eF-';

  /// Abre o leitor pela porta de hoje: o menu da tela da conta.
  ///
  /// **O APP VAI LOGADO, e isso e a mudanca de 16/12/2026.** Ate aqui ele ia
  /// deslogado de proposito, porque a porta existia para quem acha um animal
  /// na rua sem ter conta. O leitor que sobrou conecta tutor com tutor, e
  /// conectar exige as duas contas; quem acha um animal encosta o celular na
  /// plaquinha e cai no navegador, sem app.
  ///
  /// Continua entrando pela PORTA, e nao montando a tela solta: a tela solta
  /// esconderia justamente o defeito de a porta sumir.
  Future<void> abrirOLeitor(
    WidgetTester tester, {
    required EstadoDaPermissao permissao,
    LeitorDeQr? leitor,
    CameraDeTeste? camera,
    Future<http.Response> Function(http.Request)? rede,
  }) async {
    await abrirOApp(
      tester,
      rede: rede ?? semServidor,
      deposito: depositoLogado(),
      camera: camera ?? CameraDeTeste(permissao),
      leitorDeQr: leitor ?? LeitorDeQrDeTeste(),
    );
    await irAoLeitorDeQr(tester);
  }

  testWidgets('o leitor nao leva barra de topo NEM barra de abas, e ainda '
      'assim tem saida', (tester) async {
    await abrirOLeitor(tester, permissao: EstadoDaPermissao.concedida);

    expect(
      find.byType(AppBar),
      findsNothing,
      reason: 'REPROVA: F2.1 ganhou uma barra de topo. O visor ocupa a tela '
          'inteira e o design system 11.11 lista o leitor de camera entre as '
          'telas de tarefa unica, sem barra.',
    );
    expect(
      find.byType(NavigationBar),
      findsNothing,
      reason: 'REPROVA: o leitor ainda mostra a barra de abas. O 11.11 diz '
          'que ela nao aparece no leitor de camera, e a BICHUS-164 tirou '
          '`Escanear` da barra justamente por isso.',
    );

    // **A consequencia de tirar a barra, e a razao deste caso existir.**
    // Enquanto era aba, a saida do leitor ERA a barra inferior: tocar em
    // outra aba saia daqui. Sem a barra, uma tela sem saida e o beco da
    // BICHUS-157.
    final saida = find.byTooltip('Fechar');
    expect(
      saida,
      findsOneWidget,
      reason: 'REPROVA: o leitor ficou sem barra de abas E sem saida. Quem '
          'entrou nao tem como sair sem o gesto do sistema, e no iOS por link '
          'direto nao ha nem gesto.',
    );

    await tester.tap(saida);
    await tester.pumpAndSettle();
    expect(
      find.byType(NavigationBar),
      findsOneWidget,
      reason: 'REPROVA: fechar o leitor nao devolveu a casca de abas.',
    );
  });

  // -- OS QUATRO ESTADOS DE PERMISSAO ---------------------------------------
  //
  // **ESTE GRUPO INVERTEU EM 16/12/2026.** Ele cobrava `Digitar o código` nos
  // quatro estados: a camera nunca era o unico caminho, e quem negou a
  // permissao, esta no escuro ou tem a lente arranhada chegava ao mesmo lugar
  // digitando os 16 simbolos da plaquinha.
  //
  // Nao ha mais codigo para digitar. O que a tela deve a quem nao pode usar a
  // camera mudou de FORMA e nao de principio: ela tem de DIZER o outro
  // caminho, que agora e procurar a pessoa pelo nome na secao Comunidade. Os
  // casos cobram as duas metades, porque uma sem a outra e defeito:
  //
  //   (a) nos tres estados em que a camera nao le, a tela diz para onde ir;
  //   (b) em estado NENHUM, inclusive o de camera lendo, existe campo de
  //       digitacao -- um campo que voltasse pediria um codigo que nao
  //       resolve mais nada.
  //
  // DESLIGAMENTO: em `tela_leitor_de_qr.dart`, apague a palavra `Comunidade`
  // de `explicacaoSemLeitura` e de `explicacaoPermissaoNegada`. O caso (a)
  // reprova nos tres estados de uma vez.
  group('a camera nunca e o unico caminho, nos quatro estados', () {
    /// Os estados em que a camera NAO le, e a tela e so texto.
    const List<EstadoDaPermissao> semLeitura = <EstadoDaPermissao>[
      EstadoDaPermissao.negada,
      EstadoDaPermissao.negadaPermanentemente,
      EstadoDaPermissao.indisponivel,
    ];

    for (final permissao in semLeitura) {
      testWidgets('`${permissao.name}`: a tela DIZ o outro caminho',
          (tester) async {
        await abrirOLeitor(tester, permissao: permissao);

        // O CONTROLE, antes do texto: a tela de "sem camera" e a que esta no
        // ar. Sem isto o caso ficaria verde medindo a frase do visor.
        expect(
          find.textContaining('Comunidade'),
          findsOneWidget,
          reason:
              'REPROVA: com a permissao `${permissao.name}` a tela nao diz '
              'para onde ir sem a camera. Ela era a UNICA tela do app com um '
              'segundo caminho embutido (`Digitar o código`), e o segundo '
              'caminho virou uma frase: procurar a pessoa pelo nome na '
              'Comunidade. Sem a frase, quem nao pode usar a camera fica '
              'olhando um aviso e nada mais.',
        );
      });
    }

    for (final permissao in EstadoDaPermissao.values) {
      testWidgets('`${permissao.name}`: NAO ha campo de digitacao',
          (tester) async {
        await abrirOLeitor(tester, permissao: permissao);

        expect(
          find.byType(TextField),
          findsNothing,
          reason:
              'REPROVA: com a permissao `${permissao.name}` a tela tem campo '
              'de texto. O codigo de 16 simbolos saiu em 16/12/2026 com o '
              'leitor de plaquinha, e um campo que voltasse pediria um codigo '
              'que esta tela nao resolve: ela resolve CONVITE de tutor.',
        );
        expect(
          find.textContaining('Digitar o código'),
          findsNothing,
          reason:
              'REPROVA: a oferta de digitar o codigo voltou com a permissao '
              '`${permissao.name}`.',
        );
      });
    }

    testWidgets('concedida: a camera le, e nenhuma alternativa sobe por cima',
        (tester) async {
      await abrirOLeitor(tester, permissao: EstadoDaPermissao.concedida);

      expect(
        find.text(TelaLeitorDeQr.instrucaoDoVisor),
        findsOne,
        reason: 'REPROVA: a camera esta liberada e a tela nao mostra o visor.',
      );
      expect(
        find.byType(BotaoPrimario),
        findsNothing,
        reason: 'REPROVA: com a camera lendo, a tela promoveu uma acao '
            'principal por cima dela. A acao principal e a que resolve, e '
            'aqui quem resolve e a camera -- promover uma alternativa e dizer '
            'a pessoa que o caminho que ela escolheu nao e o certo.',
      );
      expect(
        find.text(TelaLeitorDeQr.tituloSemLeitura),
        findsNothing,
        reason: 'REPROVA: a tela diz que o aparelho nao le, e ele esta lendo.',
      );
    });

    testWidgets('negada: a explicacao aparece e LIGAR A CAMERA e a acao '
        'principal', (tester) async {
      await abrirOLeitor(tester, permissao: EstadoDaPermissao.negada);

      expect(find.text(TelaLeitorDeQr.tituloPermissaoNegada), findsOne);
      expect(find.text(TelaLeitorDeQr.explicacaoPermissaoNegada), findsOne);

      // **A ACAO PRINCIPAL TROCOU, e nao desapareceu.** Era `Digitar o
      // código`, porque digitar era o caminho que funcionava sem a camera.
      // Sem codigo para digitar, o caminho que resolve esta tela e liberar a
      // camera, e e ele que ocupa o lugar.
      final principal = find.widgetWithText(
        BotaoPrimario,
        TelaLeitorDeQr.ligarACamera,
      );
      expect(
        principal,
        findsOne,
        reason: 'REPROVA: com a camera negada, `${TelaLeitorDeQr.ligarACamera}` '
            'nao e a acao principal. Ele e o unico caminho que reabre esta '
            'tela, e o caminho que funciona nao fica em segundo plano.',
      );
      final alvo = tamanhoDoAlvo(tester, principal);
      expect(
        alvo.height,
        greaterThanOrEqualTo(pisoCritico),
        reason: 'REPROVA: alvo de ${alvo.height} dp. O piso critico e '
            '$pisoCritico dp.',
      );
    });

    testWidgets('negada: o dialogo do sistema NAO e gasto na montagem',
        (tester) async {
      // A ISCA QUE NENHUM TEXTO DE TELA ENXERGA. No iOS o pedido de camera e
      // irreversivel: negado uma vez, so pelos Ajustes. Uma tela que pede na
      // montagem queima essa chance antes de a pessoa ler por que o app
      // precisa da camera -- e o app fica sem camera para sempre, sem ninguem
      // ter decidido isso.
      //
      // E a mesma regra que a BICHUS-24 pos na antessala de notificacao, e o
      // mesmo tipo de contador que a sustenta la.
      final camera = CameraDeTeste(
        EstadoDaPermissao.negada,
        depoisDePedir: EstadoDaPermissao.concedida,
      );
      await abrirOLeitor(
        tester,
        permissao: EstadoDaPermissao.negada,
        camera: camera,
      );

      expect(
        camera.vezesQuePediu,
        0,
        reason: 'REPROVA: a tela pediu a permissao ${camera.vezesQuePediu} '
            'vez(es) **so por ter aberto**. No iOS o dialogo aparece uma vez '
            'na vida do app; gasta-lo antes de a pessoa tocar em nada tira '
            'dela a unica chance que existe.',
      );
      expect(
        camera.vezesQueConsultouEstado,
        greaterThan(0),
        reason: 'REPROVA: a tela nem consultou o estado. Consultar nao abre '
            'dialogo, e sem consultar ela nao tem como escolher o que '
            'mostrar.',
      );

      // E quando a pessoa toca, aí sim -- e a camera liga de verdade.
      await tocar(tester, find.text(TelaLeitorDeQr.ligarACamera));
      expect(camera.vezesQuePediu, 1);
      expect(
        find.text(TelaLeitorDeQr.instrucaoDoVisor),
        findsOne,
        reason: 'REPROVA: a permissao foi concedida e a tela nao abriu o '
            'visor. O toque que gasta o dialogo do sistema precisa entregar o '
            'que prometeu.',
      );
    });

    testWidgets('negada de vez: o caminho e os ajustes, e ele funciona',
        (tester) async {
      final camera = CameraDeTeste(EstadoDaPermissao.negadaPermanentemente);
      await abrirOLeitor(
        tester,
        permissao: EstadoDaPermissao.negadaPermanentemente,
        camera: camera,
      );

      expect(
        find.text(TextosDoCadastro.abrirOsAjustes),
        findsOne,
        reason: 'REPROVA: negada permanentemente e o unico estado em que '
            'pedir de novo NAO abre dialogo. Sem o caminho dos ajustes a '
            'pessoa fica sem nenhum, e ela nem sabe que foi isso que houve.',
      );
      expect(
        find.text(TelaLeitorDeQr.ligarACamera),
        findsNothing,
        reason: 'REPROVA: a tela oferece um controle que abriria um dialogo '
            'que o sistema nao mostra mais. Toque que nao faz nada e pior que '
            'controle ausente.',
      );

      await tocar(tester, find.text(TextosDoCadastro.abrirOsAjustes));
      expect(
        camera.abriuAjustes,
        isTrue,
        reason: 'REPROVA: `Abrir os ajustes` nao abriu os ajustes.',
      );
      expect(camera.vezesQuePediu, 0);
    });

    testWidgets('indisponivel: nao manda aos ajustes procurar o que nao '
        'existe', (tester) async {
      final camera = CameraDeTeste(EstadoDaPermissao.indisponivel);
      await abrirOLeitor(
        tester,
        permissao: EstadoDaPermissao.indisponivel,
        camera: camera,
      );

      expect(find.text(TelaLeitorDeQr.tituloSemLeitura), findsOne);
      expect(
        find.text(TextosDoCadastro.abrirOsAjustes),
        findsNothing,
        reason: 'REPROVA: nao ha permissao a conceder (controle parental, '
            'politica de dispositivo, ou aparelho sem camera) e a tela manda '
            'a pessoa aos ajustes. Ela vai percorrer o sistema atras de uma '
            'chave que nao esta la.',
      );
      expect(camera.abriuAjustes, isFalse);
    });

    testWidgets('build sem leitor: a permissao concedida nao inventa camera',
        (tester) async {
      // macOS, web e o teste de widget. A permissao esta liberada e nao ha
      // leitor: decidir so pela permissao abriria um visor sobre nada.
      await abrirOLeitor(
        tester,
        permissao: EstadoDaPermissao.concedida,
        leitor: LeitorDeQrDeTeste(embarcado: false),
      );

      expect(find.text(TelaLeitorDeQr.tituloSemLeitura), findsOne);
      expect(find.text(TelaLeitorDeQr.instrucaoDoVisor), findsNothing);
    });
  });

  // -- ACESSIBILIDADE MEDIDA NO APP MONTADO --------------------------------
  //
  // O achado: quatro widgets do produto se anunciavam como botao **sem acao de
  // toque** (`btn=true tap=false`), `Copiar o código` entre eles. Quem usa
  // leitor de tela ouve "botão", tenta ativar, e nada acontece -- o leitor de
  // tela nao tem como saber que aquilo e so uma etiqueta com cara de controle.
  //
  // Nenhuma verificacao de texto, de layout ou de rotulo pega isso: os quatro
  // TINHAM rotulo. A pergunta e outra, e ela so tem resposta na arvore de
  // SEMANTICA do app montado -- `hasFlag(isButton)` contra
  // `hasAction(SemanticsAction.tap)`.
  group('nenhum falso botao na arvore de semantica (btn=true tap=false)', () {
    /// Todo no que se declara botao e **nao** aceita toque.
    List<String> falsosBotoes(WidgetTester tester) {
      final achados = <String>[];
      void visitar(SemanticsNode no) {
        final dados = no.getSemanticsData();
        final marcas = dados.flagsCollection;
        final ehBotao = marcas.isButton;
        final aceitaToque = dados.hasAction(SemanticsAction.tap);
        final desabilitado = marcas.isEnabled == Tristate.isFalse;
        // Controle DESABILITADO e outra coisa: ele se anuncia como
        // desabilitado, e o leitor de tela diz isso. O defeito e o que se diz
        // ativo e nao responde.
        if (ehBotao && !aceitaToque && !desabilitado) {
          achados.add('"${dados.label}"');
        }
        no.visitChildren((filho) {
          visitar(filho);
          return true;
        });
      }

      // A raiz de semantica nao pendura no `rootPipelineOwner`: ela mora num
      // dono FILHO dele. Procurar so no de cima devolve `null`, e um caso que
      // tratasse isso como "nao ha falso botao" ficaria verde sem ter olhado.
      SemanticsNode? raiz;
      void procurarADono(PipelineOwner dono) {
        raiz ??= dono.semanticsOwner?.rootSemanticsNode;
        dono.visitChildren(procurarADono);
      }

      procurarADono(tester.binding.rootPipelineOwner);
      if (raiz == null) {
        fail(
          'REPROVA: a arvore de semantica nao existe. Sem ela este caso nao '
          'tem o que varrer, e ficar verde por ausencia e o defeito que ele '
          'existe para pegar.',
        );
      }
      visitar(raiz!);
      return achados;
    }

    for (final permissao in EstadoDaPermissao.values) {
      testWidgets('estado `${permissao.name}`', (tester) async {
        final handle = tester.ensureSemantics();
        try {
          await abrirOLeitor(tester, permissao: permissao);
          final falsos = falsosBotoes(tester);
          expect(
            falsos,
            isEmpty,
            reason: 'REPROVA: ${falsos.join(", ")} se anuncia(m) como botao e '
                'nao aceita(m) toque (`btn=true tap=false`) em F2.1 com a '
                'permissao `${permissao.name}`. Quem usa VoiceOver ou '
                'TalkBack ouve "botão", ativa, e nada acontece -- WCAG 2.1 '
                'SC 4.1.2.',
          );
        } finally {
          handle.dispose();
        }
      });
    }

    // ========================================================================
    // A TELA DE SEM CONEXAO MORREU, E O QUE ELA PINTAVA E O DEFEITO AGORA
    // ========================================================================
    //
    // O caso que morava aqui chegava na tela de sem conexao -- onde `Copiar o
    // código` era um dos quatro falsos botoes achados no produto -- e varria a
    // semantica dela. Essa tela saiu em 16/12/2026 com o leitor de plaquinha,
    // e ela nao pode voltar do jeito que era: ela desenhava o CONTEUDO LIDO
    // num `SelectableText`, para a pessoa copiar. Com o leitor de plaquinha
    // isso era um codigo de tag impresso na coleira; com o leitor de convite e
    // uma CREDENCIAL -- `opaqueToken` de 32 bytes, que resolve o perfil de
    // outra pessoa para quem o tiver.
    //
    // O caso inverteu: ele chega ao mesmo desfecho (a resolucao cai por falta
    // de rede) e cobra que o token NAO esteja na tela, e que a camera continue
    // ligada em vez de ser trocada por uma tela de falha.
    //
    // DESLIGAMENTO: em `_resolverConvite`, volte o ramo de `FalhaDeConexao` a
    // montar uma tela com o conteudo lido. Este caso reprova no token.
    testWidgets('a falha de conexao NAO pinta o token lido, e a camera fica',
        (tester) async {
      final handle = tester.ensureSemantics();
      try {
        final leitor = LeitorDeQrDeTeste();
        await abrirOLeitor(
          tester,
          permissao: EstadoDaPermissao.concedida,
          leitor: leitor,
          rede: (_) async => throw const SocketException('sem rede'),
        );
        leitor.ler(tokenDeConvite);
        await tester.pump();
        await tester.pump();

        // O CONTROLE: a resolucao foi tentada e caiu. Sem isto o caso ficaria
        // verde com a leitura nem tendo acontecido.
        expect(
          find.text(MensagensDeErro.semConexaoImpossivel),
          findsOne,
          reason: 'REPROVA (controle): a falha de conexao nao virou faixa na '
              'tela, entao o caso nao chegou no desfecho que ele mede.',
        );

        expect(
          find.textContaining(tokenDeConvite, skipOffstage: false),
          findsNothing,
          reason: 'REPROVA: o TOKEN DO CONVITE esta desenhado na tela. Ele e '
              'uma credencial de 32 bytes que resolve o perfil de outra '
              'pessoa para quem o tiver, e a tela que existia aqui o pintava '
              'num `SelectableText` para copiar -- o que fazia sentido com um '
              'codigo impresso numa coleira e nenhum com isto.',
        );
        expect(
          find.text(TelaLeitorDeQr.instrucaoDoVisor),
          findsOne,
          reason: 'REPROVA: a tela trocou a camera por uma tela de falha. Quem '
              'esta com o celular apontado para o aparelho de outra pessoa '
              'perde o enquadramento, e a rede pode ter voltado no quadro '
              'seguinte.',
        );

        final falsos = falsosBotoes(tester);
        expect(
          falsos,
          isEmpty,
          reason: 'REPROVA: ${falsos.join(", ")} se anuncia(m) como botao sem '
              'aceitar toque na falha de conexao de F2.1.',
        );
      } finally {
        handle.dispose();
      }
    });
  });

  // -- O QUE A CAMERA LE ----------------------------------------------------
  group('o que chega pela camera', () {
    testWidgets('um QR que nao e do Bichu e recusado SEM SAIR DA CAMERA',
        (tester) async {
      // Criterio 3. A recusa e local: um QR de outra origem nao gasta uma ida
      // e volta de rede, e a pessoa ja esta apontando para o proximo aparelho
      // quando o aviso some.
      var chamou = 0;
      final leitor = LeitorDeQrDeTeste();
      await abrirOLeitor(
        tester,
        permissao: EstadoDaPermissao.concedida,
        leitor: leitor,
        rede: (_) async {
          chamou += 1;
          return problema('not-found', 404);
        },
      );

      // **O CONTADOR ZERA AQUI, e isto nao afrouxa nada.** Desde 18/10/2026 o
      // app abre na `Rede`, e a agenda pede `GET /v1/network/events` no
      // arranque -- uma chamada que acontece ANTES de este caso existir e que
      // nao tem nada a ver com o que ele mede. O que ele mede e a janela entre
      // a leitura do QR e a recusa: zerar aqui deixa a conta exata em vez de
      // trocar o `0` por `1`, que seria afrouxar.
      chamou = 0;

      leitor.ler('https://exemplo.com.br/promocao');
      await tester.pump();

      expect(find.text(TelaLeitorDeQr.naoEDoBichu), findsOne);
      expect(
        chamou,
        0,
        reason: 'REPROVA: a tela mandou ao servidor um texto que nao tem forma '
            'nem de convite nem de codigo do Bichu. Quem esta num evento paga '
            'isso em segundos e em dados moveis, e a resposta ja era '
            'conhecida antes de sair.',
      );
      expect(
        find.text(TelaLeitorDeQr.instrucaoDoVisor),
        findsOne,
        reason: 'REPROVA: a tela saiu da camera para dizer que o QR nao era '
            'do Bichu. O criterio 3 e explicito: **sem sair da camera**.',
      );

      // E o aviso e efemero: some sozinho, sem exigir um toque de quem esta
      // com o aparelho apontado para o celular de outra pessoa.
      await tester.pump(TelaLeitorDeQr.duracaoDoAvisoEfemero);
      await tester.pumpAndSettle();
      expect(find.text(TelaLeitorDeQr.naoEDoBichu), findsNothing);
      expect(find.text(TelaLeitorDeQr.instrucaoDoVisor), findsOne);
    });

    // ========================================================================
    // A INVERSAO: O QR DA PLAQUINHA NAO VAI MAIS AO SERVIDOR
    // ========================================================================
    //
    // O caso que morava aqui cobrava o contrario, e era a cunha do produto: um
    // QR de plaquinha ia ao servidor **com o codigo, e so ele** (e nao a URL
    // inteira). Esse caminho saiu em 16/12/2026 -- a plaquinha virou NFC e
    // abre `{WEB_BASE_URL}/t/{codigo}` no NAVEGADOR, sem passar por tela
    // nenhuma do app.
    //
    // Ele nao virou um `findsNothing` solto. A triagem da plaquinha
    // SOBREVIVEU dentro de `_aoLer`, e sobreviveu com um proposito: quem mira
    // a coleira precisa ouvir o que fazer, e nao "este codigo nao e do
    // Bichu". Entao o caso cobra as TRES metades:
    //
    //   (a) nenhuma chamada sai -- nem ao `/tags/`, nem a lugar nenhum;
    //   (b) a mensagem e a DA PLAQUINHA, e nao a de QR estranho;
    //   (c) a camera continua ligada, como em qualquer recusa local.
    //
    // DESLIGAMENTO: em `_aoLer`, troque o ramo de `codigoDeTagDoQr` por
    // `_mostrarAvisoEfemero(TelaLeitorDeQr.naoEDoBichu)`. O caso reprova na
    // metade (b), que e a que diz a verdade a quem esta com o animal no colo.
    testWidgets('um QR da plaquinha NAO vai ao servidor, e a tela diz o gesto',
        (tester) async {
      final chamadas = <String>[];
      final leitor = LeitorDeQrDeTeste();
      await abrirOLeitor(
        tester,
        permissao: EstadoDaPermissao.concedida,
        leitor: leitor,
        rede: (requisicao) async {
          chamadas.add(requisicao.url.path);
          return problema('not-found', 404);
        },
      );
      chamadas.clear();

      leitor.ler(qrDaPlaquinha);
      await tester.pump();

      expect(
        chamadas,
        isEmpty,
        reason: 'REPROVA: a tela foi ao servidor com o QR da plaquinha '
            '(pediu $chamadas). Ela resolvia o codigo da tag ate 16/12/2026; '
            'hoje a plaquinha e NFC e abre no navegador, e a tela que o codigo '
            'abria nao tem porta no app.',
      );
      expect(
        find.text(TelaLeitorDeQr.ePlaquinhaNaoConvite),
        findsOne,
        reason: 'REPROVA: quem apontou a camera para a coleira de um bicho '
            'nao ouviu o que fazer. A triagem da plaquinha existe so para '
            'isto: dizer que aquilo e um pet e nao um tutor, e que o gesto e '
            'encostar o celular na plaquinha.',
      );
      expect(
        find.text(TelaLeitorDeQr.naoEDoBichu),
        findsNothing,
        reason: 'REPROVA: a plaquinha do Bichu foi tratada como QR de origem '
            'estranha. Ela E do Bichu: o que ela nao e, e convite de tutor.',
      );
      expect(
        find.text(TelaLeitorDeQr.instrucaoDoVisor),
        findsOne,
        reason: 'REPROVA: a tela saiu da camera para recusar a plaquinha.',
      );
    });

    testWidgets('a camera existe e NAO le: a tela diz onde achar o convite',
        (tester) async {
      // O caso sem erro nenhum: QR fora de foco, tela do outro celular escura,
      // pouca luz, lente arranhada. Nada falhou -- e justamente por isso a
      // tela nao pode ficar muda, nem acusar.
      //
      // **O QUE ELA OFERECIA MUDOU.** Era `Digitar o código` promovido a acao
      // principal; sem codigo para digitar, o que ela deve e dizer ONDE o
      // convite mora no aparelho da outra pessoa, que e a unica coisa que
      // destrava a situacao.
      await abrirOLeitor(tester, permissao: EstadoDaPermissao.concedida);

      expect(
        find.text(TelaLeitorDeQr.aindaProcurando),
        findsNothing,
        reason: 'REPROVA: a tela ja desiste antes de dar tempo de enquadrar. '
            'Quem acabou de abrir a camera esta com o aparelho no ar.',
      );

      await tester.pump(TelaLeitorDeQr.esperaAteAOfertaManual);
      await tester.pumpAndSettle();

      expect(
        find.text(TelaLeitorDeQr.aindaProcurando),
        findsOne,
        reason: 'REPROVA: passaram '
            '${TelaLeitorDeQr.esperaAteAOfertaManual.inSeconds} s sem leitura '
            'e a tela nao disse nada. As duas pessoas estao uma de frente '
            'para a outra, uma delas segurando o celular, sem saber se o app '
            'esta vivo.',
      );
      expect(
        TelaLeitorDeQr.aindaProcurando,
        contains('Meus dados'),
        reason: 'REPROVA: a frase da demora nao diz ONDE o convite mora no '
            'aparelho da outra pessoa. Dizer "ainda nao achei" sem dizer onde '
            'procurar deixa as duas tentando de novo o mesmo que nao '
            'funcionou.',
      );
      expect(
        find.byType(TextField),
        findsNothing,
        reason: 'REPROVA: a demora fez nascer um campo de digitacao. Nao ha '
            'codigo para digitar desde 16/12/2026.',
      );
      expect(
        find.text(TelaLeitorDeQr.instrucaoDoVisor),
        findsOne,
        reason: 'REPROVA: a tela desligou a camera para dizer que demorou. '
            'Nada falhou: o proximo quadro ainda pode ler, e desistir por '
            'conta propria joga fora o caminho principal.',
      );
    });
  });

  // ==========================================================================
  // O ERRO DO CODIGO DA TAG: A DECISAO POR `type` CONTINUA, SEM TELA
  // ==========================================================================
  //
  // Este grupo digitava o codigo e media o desfecho na TELA: 400
  // (`tag-code-malformed`) mandava conferir o que foi digitado, 404
  // (`tag-code-not-found`) dizia que o codigo nao e de nenhuma tag, e o `title`
  // do servidor -- enganoso de proposito -- nao decidia nada.
  //
  // **NAO HA MAIS ONDE DIGITAR, e as duas mensagens continuam.** Elas vivem no
  // `switch` exaustivo de `MensagensDeErro.de` sobre `ProblemTipo`, que o
  // compilador cobra e o portao de conformidade confere contra o contrato: os
  // dois tipos continuam declarados, e o dia em que o cliente mandar a
  // plaquinha ter porta de novo elas tem de estar certas.
  //
  // O grupo desceu da TELA para a FUNCAO, e o que ele mede nao mudou: os dois
  // `type` dao textos DIFERENTES, e nenhum dos dois repete o `title` do
  // servidor. **A diferenca entre os dois textos e cobrada por igualdade e nao
  // por "contem"**, porque um texto vazio satisfaria um `isNot(contains())`.
  //
  // DESLIGAMENTO: em `mensagens_de_erro.dart`, faca os dois ramos devolverem
  // `codigoNaoEncontrado`. O primeiro caso reprova.
  group('o erro do codigo decide por type, e nunca por status', () {
    /// O `title` que `problema()` manda, e que a tela nao pode repetir.
    const String tituloDoServidor = 'Nao foi possivel concluir';

    MensagemDeErro mensagemDe(ProblemTipo tipo, int status) {
      return MensagensDeErro.de(
        FalhaDaApi(
          Problem(
            tipo: tipo,
            tipoUri: 'https://api.bichu.app/problems/${tipo.name}',
            status: status,
            titulo: tituloDoServidor,
            detalhe: tituloDoServidor,
          ),
        ),
      );
    }

    test('os dois tipos dao textos DIFERENTES, e nao um texto so', () {
      final malformado =
          mensagemDe(ProblemTipo.codigoDeTagMalformado, 400).texto;
      final naoEncontrado =
          mensagemDe(ProblemTipo.codigoDeTagNaoEncontrado, 404).texto;

      expect(
        malformado,
        isNot(equals(naoEncontrado)),
        reason: 'REPROVA: `tag-code-malformed` e `tag-code-not-found` dao o '
            'MESMO texto. Para quem esta na rua com um animal no colo, '
            '"confira o endereco da plaquinha" e "esse codigo nao e de '
            'nenhuma tag" sao respostas diferentes, e a diferenca e util.',
      );
      expect(malformado, isNotEmpty);
      expect(naoEncontrado, isNotEmpty);
    });

    test('a decisao e por `type`, e o status nao entra nela', () {
      // **A ISCA DO STATUS.** Hoje os dois tipos tem status diferente, e um
      // `switch` sobre status passaria. O caso manda o status TROCADO: se
      // alguem decidir por status, os dois textos trocam de lugar.
      expect(
        mensagemDe(ProblemTipo.codigoDeTagMalformado, 404).texto,
        equals(mensagemDe(ProblemTipo.codigoDeTagMalformado, 400).texto),
        reason: 'REPROVA: o texto de `tag-code-malformed` mudou com o status. '
            'A decisao e por `type`: no dia em que dois tipos dividirem um '
            'status, quem decidiu por status erra calado.',
      );
      expect(
        mensagemDe(ProblemTipo.codigoDeTagNaoEncontrado, 400).texto,
        equals(mensagemDe(ProblemTipo.codigoDeTagNaoEncontrado, 404).texto),
        reason: 'REPROVA: o texto de `tag-code-not-found` mudou com o status.',
      );
    });

    test('o texto do servidor nao decide nada', () {
      for (final tipo in <ProblemTipo>[
        ProblemTipo.codigoDeTagMalformado,
        ProblemTipo.codigoDeTagNaoEncontrado,
      ]) {
        expect(
          mensagemDe(tipo, 400).texto,
          isNot(contains(tituloDoServidor)),
          reason: 'REPROVA: a mensagem de `$tipo` repete o `title` do '
              'servidor. O texto do servidor pode ser reescrito a qualquer '
              'momento; o comportamento e o texto de tela nao podem mudar '
              'junto.',
        );
      }
    });
  });
}
