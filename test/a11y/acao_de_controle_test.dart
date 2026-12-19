// O PORTAO DA CLASSE: nenhum controle anunciado como botao fica sem acao.
//
// WCAG 2.1 SC 4.1.2 (nome, **funcao**, valor) e SC 2.1.1 (operavel sem
// ponteiro). Este arquivo nao guarda um widget: guarda a CLASSE de defeito.
//
// Por que ele existe
// ------------------
// O app acumulou dois defeitos de acessibilidade da mesma familia em menos de
// um dia, e os dois passaram pela suite inteira verdes:
//
//  1. o `ListView` das abas embrulhava cada secao num `IndexedSemantics`: a
//     secao inteira virava UM no anunciado como botao, com o nome sendo a
//     concatenacao de todo o texto da tela (corrigido na BICHUS-62 com
//     `addSemanticIndexes: false`);
//  2. o inverso: o no existe, e anunciado como botao, e **perdeu a acao**.
//     `Semantics(button: true, excludeSemantics: true)` sem redeclarar `onTap`
//     apaga a arvore do filho e leva junto a acao que o `InkWell` ou o
//     `*Button` publicava.
//
// Os dois passaram porque a verificacao de acessibilidade do projeto olhava
// **rotulo e contraste, e nunca olhou acao**. Consertar os quatro widgets nao
// fecha a classe: o proximo `excludeSemantics` a reabre, calado. Isto fecha.
//
// A medida do defeito 2, antes da correcao, na secao de aterrissagem:
//
//     btn=true  tap=false  "Cadastrar meu pet"      <- BotaoPrimario
//     btn=true  tap=true   "Escanear uma tag"       <- BotaoSecundario
//
// e na tela de identificacao do pet, onde ele comia o formulario inteiro:
//
//     btn=true  tap=false  "Cao" / "Gato" / "Outro"     <- GrupoSegmentado
//     btn=true  tap=false  "Raca, ..."                  <- SeletorDeLista
//     btn=true  tap=false  "Continuar"                  <- BotaoPrimario
//
// Como ele mede, e por que nao mede o arquivo
// -------------------------------------------
// A fonte e a **arvore de semantica em execucao**, montando o app de verdade,
// e nunca o texto do codigo. Uma varredura de fonte casa com a mencao ao
// proprio mecanismo dentro de um comentario -- uma isca da BICHUS-164 nasceu
// furada exatamente assim, e apagar o codigo de verdade a deixava verde. Este
// portao nao tem como olhar para um comentario: ele le o que o aparelho
// entrega ao leitor de tela.
//
// A prova negativa mora aqui dentro, no grupo `autoteste`: um controle
// deliberadamente quebrado que o portao PRECISA reprovar, e um correto e um
// desabilitado que ele PRECISA aprovar. Portao que so sabe reprovar some do CI
// do mesmo jeito que portao que so sabe aprovar.

import 'dart:ui' show Tristate;

import 'package:bichu/api/modelos_pet.dart';
import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/telas/pet/resultado_do_cadastro.dart';
import 'package:bichu/telas/pet/textos_do_detalhe.dart';
import 'package:bichu/theme/bichu_theme.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';
import 'verificador.dart';

/// O pet que T.1 e a edicao precisam existir para serem varridas.
///
/// A varredura das outras telas continua com a conta **vazia**: elas nao
/// dependem de pet nenhum, e encher a lista mudaria a contagem de botoes delas
/// por um motivo que nao e o do caso.
const String _idDoPet = '3f1d7a9e-0000-7000-8000-000000000001';

Map<String, dynamic> _petDaVarredura() => <String, dynamic>{
      'id': _idDoPet,
      'name': 'Nina',
      'species': 'dog',
      'size': 'M',
      'breed_label': 'Vira-lata (SRD)',
      'status': 'active',
      'active_tag_count': 1,
      'photos': <dynamic>[],
      'open_case_id': null,
      'created_at': '2026-09-20T12:00:00Z',
    };

Future<http.Response> _redeComPet(http.Request req) async {
  if (req.url.path == '/v1/pets' && req.method == 'GET') {
    return json200(<String, dynamic>{
      'items': <dynamic>[_petDaVarredura()],
    });
  }
  if (req.url.path == '/v1/pets/$_idDoPet') {
    if (req.method == 'DELETE') return http.Response('', 204);
    return json200(_petDaVarredura());
  }
  if (req.url.path.endsWith('/reference-data')) {
    return json200(referenciaDeTeste());
  }
  return http.Response('', 404);
}

/// A rede de `Perto`: uma entrada COM telefone, para o botao de ligar entrar
/// na varredura, e `distance_available: true`, para nao haver faixa de ordem.
Future<http.Response> _redeComDiretorio(http.Request req) async {
  if (req.url.path == '/v1/directory/entries' && req.method == 'GET') {
    return json200(<String, dynamic>{
      'items': <dynamic>[
        <String, dynamic>{
          'slug': 'clinica-santa-barbara',
          'kind': 'clinic',
          'display_name': 'Clinica Santa Barbara',
          'city': 'Sao Paulo',
          'state': 'SP',
          'neighborhood': 'Pinheiros',
          'about': null,
          'phone_e164': '+5511987654321',
          'verification': <String, dynamic>{
            'level': 'document_verified',
            'evidence_kinds': <dynamic>['cnpj', 'crmv'],
          },
          'distance_m': 2700,
        },
      ],
      'page': 1,
      'limit': 20,
      'total': 1,
      'distance_available': true,
      'applied_filters': <String, dynamic>{'scope': 'all'},
    });
  }
  return _rede(req);
}

Future<http.Response> _rede(http.Request req) async {
  if (req.url.path == '/v1/pets' && req.method == 'GET') {
    return json200(<String, dynamic>{'items': <dynamic>[]});
  }
  if (req.url.path.endsWith('/reference-data')) {
    return json200(referenciaDeTeste());
  }
  if (req.url.path.endsWith('/tags') && req.method == 'POST') {
    return json200(
      <String, dynamic>{
        'id': '11111111-2222-3333-4444-555555555555',
        'status': 'active',
        'code_suffix': '1QD',
        'created_at': '2026-09-17T18:20:00Z',
        'code': 'BCH-7K2M-91QD',
        'url': 'https://bichu.app/t/BCH-7K2M-91QD',
      },
      status: 201,
    );
  }
  return http.Response('', 404);
}

/// O `expect` unico da varredura, para a mensagem ser a mesma em toda tela.
/// [botoesEsperados] fixa a contagem; [tocaveis] so exige que haja **algum**
/// botao e que todos tenham acao.
///
/// A contagem exata e melhor quando ela e estavel, e e por isso que as telas
/// antigas a usam: ela reprova quando o portao passa a enxergar menos do que a
/// tela tem, que e como uma varredura morre em silencio. As telas empilhadas
/// sobre a casca de abas (T.1, a edicao, a folha) nao tem contagem estavel --
/// ela muda com o que a casca deixa na arvore por baixo --, e um numero
/// chutado ali viraria manutencao a cada mexida em outra tela. O que **nao**
/// pode e o piso virar zero: [tocaveis] reprova a tela sem botao nenhum, que e
/// como esta varredura ficaria verde por vazio.
void exigirTodoBotaoComAcao(
  WidgetTester tester, {
  required String tela,
  int? botoesEsperados,
  bool tocaveis = false,
}) {
  assert(
    botoesEsperados != null || tocaveis,
    'sem contagem e sem `tocaveis` este portao nao confere nada',
  );
  final v = verificarAcaoDosControles(
    tester,
    tela: tela,
    tema: 'claro',
    botoesEsperados: botoesEsperados,
  );
  expect(
    v,
    isEmpty,
    reason:
        'REPROVA: ha controle anunciado como botao e sem acao em "$tela".\n'
        '${relatorio(v)}\n'
        'Quem usa TalkBack ou VoiceOver ouve que existe um botao e nao tem '
        'como aciona-lo. Se o controle embrulha o filho num '
        '`Semantics(..., excludeSemantics: true)`, redeclare `onTap` com a '
        'MESMA acao do `onPressed`/`onTap` do filho.',
  );
}

void main() {
  // ---------------------------------------------------------------------
  // A varredura: as telas reais do app
  // ---------------------------------------------------------------------
  group('varredura — nenhum botao do app fica sem acao', () {
    testWidgets('secao de aterrissagem, logado', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
      await tester.pumpAndSettle();

      // 5 destinos da barra + `Escanear uma tag`.
      //
      // Eram 7 ate 22/09: `Cadastrar meu pet` era o setimo. Ele saiu de `Pets`
      // pela BICHUS-232 (cadastro e custodia, e custodia e `Perfil`), e a
      // contagem desce junto. **Baixar o numero aqui e obrigatorio, e nao
      // cosmetico:** e ele que faz este portao reprovar quando a arvore de
      // semantica nao sobe, em vez de ficar verde por nao ter o que olhar.
      exigirTodoBotaoComAcao(tester, tela: 'aterrissagem', botoesEsperados: 6);
      handle.dispose();
    });

    // -------------------------------------------------------------------
    // A ABA `Comunidade` da `Rede` (o que era `Perto`): os controles de
    // listagem, no app montado
    // -------------------------------------------------------------------
    //
    // Os tres controles novos -- o campo de busca, o icone de filtro e o de
    // ordenacao -- e as duas folhas que eles abrem. As pastilhas de filtro e
    // as linhas de ordenacao usam `Semantics(button: true, excludeSemantics:
    // true)`, que e a forma EXATA dos quatro `btn=true tap=false` que este
    // app ja teve. So a tela montada enxerga isso.

    testWidgets('Comunidade, com a lista carregada', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _redeComDiretorio, deposito: depositoLogado());
      // **O CAMINHO MUDOU EM 19/10/2026: `Rede` -> aba `Comunidade`.** A secao
      // `Perto` deixou de existir por decisao do cliente, e o diretorio virou
      // a aba `Comunidade` da `Rede`. O que esta varredura mede -- que nenhum
      // no anunciado como botao fica sem acao -- nao mudou.
      await tocar(tester, find.widgetWithText(NavigationDestination, 'Rede'));
      await tocar(tester, find.widgetWithText(Tab, 'Comunidade'));

      // 5 destinos da barra + `Filtrar` + `Ordenar` + `Ligar para ...`.
      //
      // A porta `Pets de ONGs para adoção` **nao entra na conta**: ela e um
      // `InkWell` cru, que publica a acao de toque sem declarar o papel de
      // botao, e este portao conta os nos ANUNCIADOS como botao. Ela nao e
      // defeito desta classe -- tem acao --, e arruma-la e da historia dela.
      //
      // **Nao ha nono controle, e a ausencia e medida aqui:** o cartao do
      // diretorio NAO e tocavel, porque a tela de detalhe do profissional nao
      // existe nesta versao.
      exigirTodoBotaoComAcao(tester, tela: 'perto', botoesEsperados: 8);
      handle.dispose();
    });

    testWidgets('Comunidade, a folha de filtros aberta', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _redeComDiretorio, deposito: depositoLogado());
      // **O CAMINHO MUDOU EM 19/10/2026: `Rede` -> aba `Comunidade`.** A secao
      // `Perto` deixou de existir por decisao do cliente, e o diretorio virou
      // a aba `Comunidade` da `Rede`. O que esta varredura mede -- que nenhum
      // no anunciado como botao fica sem acao -- nao mudou.
      await tocar(tester, find.widgetWithText(NavigationDestination, 'Rede'));
      await tocar(tester, find.widgetWithText(Tab, 'Comunidade'));
      // **`Filtrar e ordenar, Mais perto`**, e nao `Filtrar`. Desde 17/10 ha
      // UM controle de recorte na barra, e o nome acessivel dele e composto
      // pelo verbo mais o estado (`barra_de_listagem.dart`, linhas 313-331):
      // sem filtro ativo e com ordem oferecida ele sai como `Filtrar e
      // ordenar, Mais perto`. O `byTooltip('Filtrar')` achava zero e `tocar`
      // estourava `Bad state: No element`.
      await tocar(tester, find.byTooltip('Filtrar e ordenar, Mais perto'));

      // As pastilhas de atividade e de verificacao. `tocaveis` e nao contagem:
      // a folha fica sobre a casca e o que sobra embaixo na arvore nao e
      // estavel.
      exigirTodoBotaoComAcao(tester, tela: 'perto-filtros', tocaveis: true);
      handle.dispose();
    });

    testWidgets('Comunidade, a folha de ordenacao aberta', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _redeComDiretorio, deposito: depositoLogado());
      // **O CAMINHO MUDOU EM 19/10/2026: `Rede` -> aba `Comunidade`.** A secao
      // `Perto` deixou de existir por decisao do cliente, e o diretorio virou
      // a aba `Comunidade` da `Rede`. O que esta varredura mede -- que nenhum
      // no anunciado como botao fica sem acao -- nao mudou.
      await tocar(tester, find.widgetWithText(NavigationDestination, 'Rede'));
      await tocar(tester, find.widgetWithText(Tab, 'Comunidade'));
      // **A ordem passou a morar DENTRO da folha de filtros em 17/10**, e o
      // controle proprio de ordenacao deixou de existir: nao ha mais um
      // `Ordenar, Mais perto` na barra para tocar, e o `byTooltip` dele achava
      // zero.
      //
      // Para este caso nao virar copia do de cima, ele varre a folha no OUTRO
      // estado: com um filtro JA APLICADO. E ai que a folha ganha o `Limpar` e
      // a pastilha nasce marcada -- controles que o caso de cima nao alcanca,
      // e e isso que mantem as duas varreduras medindo coisas diferentes.
      await tocar(tester, find.byTooltip('Filtrar e ordenar, Mais perto'));
      await tocar(tester, find.text('Veterinário'));
      await tocar(tester, find.text('Aplicar'));
      await tocar(
        tester,
        find.byTooltip('Filtrar e ordenar, 1 filtro ativo, Mais perto'),
      );

      exigirTodoBotaoComAcao(tester, tela: 'perto-ordenacao', tocaveis: true);
      handle.dispose();
    });

    testWidgets('F1.3 identificacao, com a especie ja escolhida',
        (tester) async {
      // A especie precisa estar escolhida: o `SeletorDeLista` de raca nasce
      // DESABILITADO (a lista e por especie), e desabilitado o portao pula --
      // corretamente. Sem este toque a varredura nunca olharia para o seletor,
      // que e um dos quatro widgets em que o defeito estava.
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _rede);
      await irPara(tester, Rotas.cadastrarPet);
      await tocar(tester, find.text('Cachorro'));

      // 3 de especie + 3 de porte + 3 de sexo + raca + voltar + `Continuar`.
      // Os segmentos abaixo da dobra entram na conta: o portao nao pula no
      // escondido, porque acao ausente num controle que a pessoa alcanca
      // rolando e defeito igual.
      exigirTodoBotaoComAcao(tester, tela: 'f1.3', botoesEsperados: 12);
      handle.dispose();
    });

    testWidgets('F1.6 pet cadastrado', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _rede);
      await irPara(
        tester,
        Rotas.petCadastrado,
        extra: ResultadoDoCadastro(
          pet: const Pet(
            id: '018f7c1e-7a2b-7c3d-9e4f-2b1a0c9d8e7f',
            nome: 'Nina',
            especie: Especie.cao,
            redacoesDeCuidados: <RedacaoDeCuidados>[],
          ),
        ),
      );

      // Voltar + `Fazer a tag da coleira` + `Depois`. O segundo esta
      // declarado desabilitado: ele CONTA na cobertura (o portao o enxerga) e
      // nao e cobrado por acao. `Copiar o código` saiu em 18/12/2026: a
      // plaquinha e NFC e a tela nao mostra mais codigo.
      exigirTodoBotaoComAcao(tester, tela: 'f1.6', botoesEsperados: 3);
      handle.dispose();
    });

    testWidgets('Perfil > Meus pets', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
      await irParaAConta(tester);

      // 9 -> 8 em 22/09/2026: saiu do Perfil o `TextButton` de "Termos de uso
      // e privacidade", que tinha `onPressed: null` e nao levava a lugar
      // nenhum. Decisao do cliente no teste em aparelho -- os dois documentos
      // ficam so na F1.1, onde sao o objeto do aceite. O piso desce porque a
      // tela tem mesmo um controle a menos, e nao porque o portao passou a
      // olhar menos.
      // 8 -> 6 em 19/10, e a conta esta aqui porque este numero e um PISO
      // escrito a mao: ele cai so quando a tela tem mesmo menos controle.
      //
      // A tela da conta deixou de ser aba e virou rota irma da casca, aberta
      // pela foto da barra de topo. O que ela perdeu nao foi acao: perdeu a
      // barra de baixo e o hamburguer da gaveta, que cobriam a casca e nao
      // existem numa tela empilhada. O que ela ganhou foi o `Voltar`.
      //
      // Os seis, medidos na arvore de semantica, todos com acao de toque:
      // `Cadastrar meu pet`, `Meus dados`, `Escanear uma tag`,
      // `Sair da conta`, `Voltar` e a propria foto (`Sua conta`).
      //
      // **Nenhum destino da tela desapareceu**: os quatro primeiros sao
      // exatamente os que a aba `Perfil` tinha, e os cartoes de pet -- o
      // unico caminho ate o QR e `Marcar como perdido` -- continuam no corpo
      // (sem pet nesta fixture, por isso nao contam como botao aqui).
      exigirTodoBotaoComAcao(tester, tela: 'meus-pets', botoesEsperados: 6);
      handle.dispose();
    });

    // -------------------------------------------------------------------
    // BICHUS-60 e BICHUS-61: T.1, a edicao e a folha destrutiva
    // -------------------------------------------------------------------
    //
    // As tres entram na varredura porque as tres nasceram com controles que
    // embrulham o filho em `Semantics(..., excludeSemantics: true)` -- o
    // cartao de pet, as acoes em texto de T.1 e o botao destrutivo da folha.
    // E a forma EXATA dos quatro widgets que ja apareceram com
    // `btn=true tap=false`, e o portao so a enxerga com a tela montada.

    testWidgets('T.1 detalhe do pet', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _redeComPet, deposito: depositoLogado());
      await irParaAConta(tester);
      await irPara(tester, Rotas.detalheDoPetDe(_idDoPet));

      // **3, e nao 7: a casca de abas NAO esta na arvore aqui.** T.1 e
      // empilhada no navegador raiz, por cima da casca, e uma rota opaca tira
      // o que esta embaixo da arvore de semantica. Os tres sao a saida da
      // barra de topo, `Editar` e `Excluir`.
      //
      // `Excluir` entra na conta mesmo nascendo abaixo da dobra: o
      // verificador nao filtra `isHidden` de proposito, porque o controle do
      // fim de tela longa volta a aparecer assim que a pessoa rola e precisa
      // carregar a acao ja -- e e justamente o que ninguem testa a mao.
      exigirTodoBotaoComAcao(tester, tela: 't.1', botoesEsperados: 3);
      handle.dispose();
    });

    testWidgets('a folha destrutiva de excluir o pet', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _redeComPet, deposito: depositoLogado());
      await irParaAConta(tester);
      await irPara(tester, Rotas.detalheDoPetDe(_idDoPet));
      await rolarAte(tester, find.text(TextosDoDetalhe.excluir));
      await tocar(tester, find.text(TextosDoDetalhe.excluir));

      // **A folha e o lugar mais caro deste defeito no app inteiro.** Um
      // `Excluir mesmo assim` com `btn=true tap=false` deixaria quem usa
      // leitor de tela ouvindo que existe o botao da exclusao sem ter como
      // aciona-lo -- e, pior, sem ter como sair da folha pela acao segura.
      exigirTodoBotaoComAcao(tester, tela: 'folha-destrutiva', tocaveis: true);
      handle.dispose();
    });

    testWidgets('a edicao do pet', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _redeComPet, deposito: depositoLogado());
      await irParaAConta(tester);
      await irPara(tester, Rotas.detalheDoPetDe(_idDoPet));
      await rolarAte(tester, find.text(TextosDoDetalhe.editar));
      await tocar(tester, find.text(TextosDoDetalhe.editar));

      exigirTodoBotaoComAcao(tester, tela: 'editar-pet', tocaveis: true);
      handle.dispose();
    });

    // -------------------------------------------------------------------
    // F2.1, o leitor de QR
    // -------------------------------------------------------------------
    //
    // **Ela nao estava aqui, e um comentario dela ja contava com esta
    // varredura.** `tela_leitor_de_qr.dart` justifica uma decisao dizendo que
    // "nenhum botao novo entra na tela -- o que importa para a varredura de
    // acessibilidade, que conta os controles de cada tela", e a varredura
    // nunca montou esta tela. O comentario descrevia um portao que nao
    // existia.
    //
    // Ela entra por TRES estados porque os controles sao outros em cada um, e
    // porque o defeito desta classe mora justamente no controle embrulhado:
    //
    //  - `semLeitor` e o estado que o teste de widget alcanca sozinho
    //    (`LeitorDeQrNaoEmbarcado` e o padrao de `abrirOApp`). E o mesmo
    //    estado do macOS e da web;
    //  - `procurando` e o estado com camera, e e o unico em que a
    //    [SaidaDaTela] sobreposta esta na arvore. Sem camera nao ha visor, e
    //    sem visor a saida nao e a mesma;
    //  - `permissaoNegada` ENTROU EM 16/12/2026, e entrou para repor
    //    cobertura. Os dois primeiros tinham DOIS botoes cada ate aquela data:
    //    a saida mais `Digitar o código`. O campo de codigo saiu com o leitor
    //    de plaquinha, e com ele o segundo botao dos dois estados. O unico
    //    botao que esta tela ainda desenha alem da saida e `Ligar a câmera`, e
    //    ele so existe aqui -- sem este caso, a varredura passaria a olhar so
    //    para saidas.

    testWidgets('F2.1 leitor de QR, sem leitor embarcado', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
      await irPara(tester, Rotas.escanear);

      // **ERAM DOIS ATE 16/12/2026**: a saida sobreposta mais `Digitar o
      // código`. O campo de 16 simbolos saiu com o leitor de plaquinha, e
      // sobrou a saida -- a tela nao tem barra de topo nem barra de abas
      // (design system 11.11), e este estado e so texto. UM continua sendo
      // piso de verdade: o dia em que a arvore de semantica nao subir, o
      // portao acha ZERO e reprova, que e o unico jeito de esta varredura nao
      // ficar verde por nao estar olhando para nada.
      exigirTodoBotaoComAcao(tester, tela: 'f2.1-sem-leitor', botoesEsperados: 1);
      handle.dispose();
    });

    testWidgets('F2.1 leitor de QR, com a camera procurando', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(
        tester,
        rede: _rede,
        deposito: depositoLogado(),
        camera: CameraDeTeste(EstadoDaPermissao.concedida),
        leitorDeQr: LeitorDeQrDeTeste(),
      );
      await irPara(tester, Rotas.escanear);

      // O mesmo um, e aqui a saida sobreposta e o unico jeito de sair: sem
      // barra e sem abas, um `btn=true tap=false` nela deixaria quem usa leitor
      // de tela preso na camera. **E aqui ela e o unico controle da tela**, o
      // que torna este o estado em que o defeito desta classe seria pior.
      exigirTodoBotaoComAcao(tester, tela: 'f2.1-procurando', botoesEsperados: 1);
      handle.dispose();
    });

    testWidgets('F2.1 leitor de QR, com a permissao negada', (tester) async {
      final handle = tester.ensureSemantics();
      await abrirOApp(
        tester,
        rede: _rede,
        deposito: depositoLogado(),
        camera: CameraDeTeste(EstadoDaPermissao.negada),
        leitorDeQr: LeitorDeQrDeTeste(),
      );
      await irPara(tester, Rotas.escanear);

      // A saida sobreposta + `Ligar a câmera`, a unica acao de verdade que
      // sobrou nesta tela depois de 16/12/2026. Ela mora numa `BarraDeAcaoFixa`
      // e e critica: um `btn=true tap=false` nela deixaria quem usa leitor de
      // tela sem o unico controle que reabre a camera.
      exigirTodoBotaoComAcao(tester, tela: 'f2.1-negada', botoesEsperados: 2);
      handle.dispose();
    });
  });

  // ---------------------------------------------------------------------
  // O autoteste: a prova negativa, versionada
  // ---------------------------------------------------------------------
  group('autoteste — o portao sabe reprovar E sabe aprovar', () {
    /// O defeito, escrito a mao: `button: true` + `excludeSemantics: true` e
    /// nenhum `onTap` redeclarado. E a forma EXATA em que os quatro widgets
    /// do produto estavam.
    Widget quebrado() {
      return MaterialApp(
        home: Material(
          child: Semantics(
            button: true,
            label: 'Avisar o tutor',
            excludeSemantics: true,
            child: InkWell(onTap: () {}, child: const Text('Avisar o tutor')),
          ),
        ),
      );
    }

    /// O mesmo controle, com a linha que faltava.
    Widget correto() {
      return MaterialApp(
        home: Material(
          child: Semantics(
            button: true,
            label: 'Avisar o tutor',
            excludeSemantics: true,
            onTap: () {},
            child: InkWell(onTap: () {}, child: const Text('Avisar o tutor')),
          ),
        ),
      );
    }

    /// Botao desabilitado de verdade: sem acao, e isso esta CERTO.
    Widget desabilitado() {
      return MaterialApp(
        home: Material(
          child: Semantics(
            button: true,
            enabled: false,
            label: 'Transferir pet',
            excludeSemantics: true,
            child: Text('Transferir pet'),
          ),
        ),
      );
    }

    testWidgets('reprova o botao sem acao, e o nomeia', (tester) async {
      final handle = tester.ensureSemantics();
      await tester.pumpWidget(quebrado());
      await tester.pumpAndSettle();

      final v = verificarAcaoDosControles(
        tester,
        tela: 'isca',
        tema: 'claro',
        botoesEsperados: 1,
      );
      expect(
        v.where((x) => x.tipo == TipoDeViolacao.acaoAusente),
        isNotEmpty,
        reason:
            'REPROVA: o portao aprovou um `Semantics(button: true, '
            'excludeSemantics: true)` SEM `onTap`. E o defeito que ele existe '
            'para pegar; aprovando isto ele ficaria verde para sempre sem '
            'olhar para nada.',
      );
      expect(
        v.first.alvo,
        contains('Avisar o tutor'),
        reason: 'reprovou sem dizer QUAL controle. Relatorio que nao nomeia '
            'o alvo obriga quem recebe a procurar no escuro.',
      );
      handle.dispose();
    });

    testWidgets('aprova o mesmo controle com `onTap` redeclarado',
        (tester) async {
      final handle = tester.ensureSemantics();
      await tester.pumpWidget(correto());
      await tester.pumpAndSettle();

      final v = verificarAcaoDosControles(
        tester,
        tela: 'isca',
        tema: 'claro',
        botoesEsperados: 1,
      );
      expect(
        v,
        isEmpty,
        reason: 'REPROVA: o portao reprovou um controle CORRETO '
            '(${relatorio(v)}). Portao que reprova tudo e tao inutil quanto '
            'portao que aprova tudo, e some do CI do mesmo jeito.',
      );
      handle.dispose();
    });

    testWidgets('aprova o botao declarado desabilitado', (tester) async {
      final handle = tester.ensureSemantics();
      await tester.pumpWidget(desabilitado());
      await tester.pumpAndSettle();

      final v = verificarAcaoDosControles(
        tester,
        tela: 'isca',
        tema: 'claro',
        botoesEsperados: 1,
      );
      expect(
        v,
        isEmpty,
        reason: 'REPROVA: o portao cobrou acao de um botao DESABILITADO '
            '(${relatorio(v)}). Botao desabilitado corretamente nao tem acao; '
            'cobrar acao dele faria o portao exigir o contrario do certo, e a '
            'saida mais barata seria desligar o portao.',
      );
      handle.dispose();
    });

    testWidgets('reprova quando enxerga menos botoes do que a tela declara',
        (tester) async {
      // A armadilha: um portao cego devolve lista vazia, e lista vazia e
      // indistinguivel de "esta tudo certo".
      final handle = tester.ensureSemantics();
      await tester.pumpWidget(correto());
      await tester.pumpAndSettle();

      final v = verificarAcaoDosControles(
        tester,
        tela: 'isca',
        tema: 'claro',
        botoesEsperados: 99,
      );
      expect(
        v.where((x) => x.tipo == TipoDeViolacao.indeterminado),
        isNotEmpty,
        reason: 'o portao achou menos botoes do que a tela declara e mesmo '
            'assim aprovou. Assim ele aprova qualquer tela que ele nao '
            'consiga enxergar.',
      );
      handle.dispose();
    });
  });

  // ---------------------------------------------------------------------
  // A isca pontual do widget que originou a BICHUS-205
  // ---------------------------------------------------------------------
  group('BotaoPrimario — a acao chega de verdade ao leitor de tela', () {
    Widget comBotao({
      required VoidCallback? aoTocar,
      bool carregando = false,
    }) {
      return MaterialApp(
        theme: BichuTheme.claro,
        home: Scaffold(
          body: BotaoPrimario(
            rotulo: 'Avisar o tutor',
            aoTocar: aoTocar,
            carregando: carregando,
          ),
        ),
      );
    }

    testWidgets('sai da arvore com `tap`, e nao so com `button`',
        (tester) async {
      final handle = tester.ensureSemantics();
      await tester.pumpWidget(comBotao(aoTocar: () {}));
      await tester.pumpAndSettle();

      final v = verificarAcaoDosControles(
        tester,
        tela: 'botao-primario',
        tema: 'claro',
        botoesEsperados: 1,
      );
      expect(
        v,
        isEmpty,
        reason: 'REPROVA: `BotaoPrimario` voltou a sair com `tap=false`.\n'
            '${relatorio(v)}\n'
            'E a acao primaria de quase toda tela do produto: ela deixa de se '
            'anunciar como tocavel e some para quem usa leitor de tela. A '
            'causa e `excludeSemantics: true` sem `onTap` redeclarado em '
            'app/lib/widgets/botao_primario.dart.',
      );
      handle.dispose();
    });

    testWidgets('a acao declarada EXECUTA o mesmo callback do toque',
        (tester) async {
      // A trava que o cheque de bandeira sozinho nao da: declarar `onTap` e
      // liga-lo a nada tambem deixaria o portao verde, com o controle
      // igualmente morto no aparelho.
      final handle = tester.ensureSemantics();
      var vezes = 0;
      await tester.pumpWidget(comBotao(aoTocar: () => vezes += 1));
      await tester.pumpAndSettle();

      // `tester.semantics.tap` e o caminho REAL: ele percorre o mesmo
      // `SemanticsOwner.performAction` que o TalkBack e o VoiceOver acionam, e
      // ele proprio ja reprova quando o no nao declara a acao. Um
      // `tester.tap` comum nao serviria: ele entrega um ponteiro na tela e
      // passaria mesmo com a semantica vazia, que e o defeito.
      tester.semantics.tap(find.semantics.byLabel('Avisar o tutor'));
      await tester.pumpAndSettle();

      expect(
        vezes,
        1,
        reason: 'REPROVA: a acao de toque esta declarada na semantica e nao '
            'executa o callback do botao. Para o leitor de tela o controle '
            'existe e responde; no aparelho nao acontece nada.',
      );
      handle.dispose();
    });

    testWidgets('desabilitado nao anuncia acao, e carregando tambem nao',
        (tester) async {
      final handle = tester.ensureSemantics();

      await tester.pumpWidget(comBotao(aoTocar: null));
      await tester.pumpAndSettle();
      var dados = tester.getSemantics(find.byType(BotaoPrimario))
          .getSemanticsData();
      expect(dados.hasAction(SemanticsAction.tap), isFalse,
          reason: 'botao sem `aoTocar` anunciou acao de toque.');

      // `pump`, e nao `pumpAndSettle`: o indicador de progresso anima para
      // sempre e `pumpAndSettle` estoura o prazo esperando a arvore parar.
      await tester.pumpWidget(comBotao(aoTocar: () {}, carregando: true));
      await tester.pump();
      dados = tester.getSemantics(find.byType(BotaoPrimario))
          .getSemanticsData();
      expect(
        dados.hasAction(SemanticsAction.tap),
        isFalse,
        reason: 'o botao carregando anunciou acao de toque. O `onPressed` do '
            'Material ja e nulo nesse estado: declarar acao aqui prometeria '
            'uma resposta que nao vem.',
      );
      expect(
        dados.flagsCollection.isEnabled,
        isNot(Tristate.isTrue),
        reason: 'REPROVA: carregando, o botao se anuncia HABILITADO e nao tem '
            'acao nenhuma -- a combinacao exata que o portao da classe '
            'reprova, e que ficaria dentro do proprio widget.',
      );
      handle.dispose();
    });
  });
}
