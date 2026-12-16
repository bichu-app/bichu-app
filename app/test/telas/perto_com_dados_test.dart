// `Perto` com dado de verdade: a listagem de `GET /v1/directory/entries`.
//
// Os casos marcados ISCA sao os que precisam REPROVAR com o mecanismo
// desligado. Cada um diz, no proprio corpo, qual arquivo mexer e o que
// observar.
//
// **Nenhum `expect` deste arquivo compara texto renderizado com a constante
// que o produz.** Tres testes desta base faziam isso em 22/09 e passavam com
// a tela mostrando qualquer coisa: trocar a constante trocava os dois lados.
// Aqui o esperado esta escrito por extenso, com acento e pontuacao, e trocar
// a microcopy reprova -- que e o ponto.

import 'dart:convert';
import 'package:bichu/telas/casca_com_abas.dart';
import 'dart:io';

import 'package:bichu/telas/perto/lista_do_diretorio.dart';
import 'package:bichu/telas/rede/secao_da_rede.dart';
import 'package:bichu/telas/perto/pagina_do_local.dart';
import 'package:bichu/theme/bichu_theme.dart';
import 'package:bichu/widgets/barra_de_listagem.dart';
import 'package:bichu/widgets/rodape_da_paginacao.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

// ---------------------------------------------------------------------------
// A massa, no formato exato do contrato
// ---------------------------------------------------------------------------

/// Uma entrada como `DirectoryEntrySummary` a declara.
///
/// **Sem `id`**: a chave e o `slug`. Um teste que passasse `id` aqui estaria
/// exercitando um contrato que nao existe.
Map<String, dynamic> entradaDoContrato({
  String slug = 'clinica-santa-barbara',
  String kind = 'clinic',
  String displayName = 'Clínica Santa Bárbara',
  String? city = 'São Paulo',
  String? state = 'SP',
  String? neighborhood = 'Pinheiros',
  String? about,
  String? phoneE164,
  String level = 'document_verified',
  List<String> evidence = const <String>['cnpj', 'crmv'],
  int? distanceM,
  // `entity_kind` do contrato (`EntityKind`). **Ausente por padrao, de
  // proposito**: o campo e novo (migracao `20261018000012`) e um servidor que
  // nao subiu nao o manda. O padrao da massa e o caso que o APK publicado ja
  // le hoje; quem precisa do eixo o passa.
  Object? entityKind,
  // `kinds` do contrato (`ProfessionalKinds`), as atividades de 1 a 10.
  //
  // **Ausente por padrao, e a ausencia e o ponto.** O servidor sempre o manda
  // (ele e `required` em `DirectoryEntrySummary`); a massa o omite para que a
  // QUEDA PARA `kind` continue medida por todo caso que usa este helper. Quem
  // mede varias atividades o passa.
  List<String>? kinds,
}) {
  return <String, dynamic>{
    'slug': slug,
    'kind': kind,
    'kinds': ?kinds,
    'entity_kind': ?entityKind,
    'display_name': displayName,
    'city': city,
    'state': state,
    'neighborhood': neighborhood,
    'about': about,
    'phone_e164': phoneE164,
    'verification': <String, dynamic>{
      'level': level,
      'evidence_kinds': evidence,
    },
    'distance_m': distanceM,
  };
}

/// A resposta de `DirectoryEntryPage`.
Map<String, dynamic> paginaDoContrato(
  List<Map<String, dynamic>> itens, {
  required bool distanciaDisponivel,
  int? total,
  int pagina = 1,
  int limite = 20,
  Map<String, String> filtros = const <String, String>{'scope': 'all'},
}) {
  return <String, dynamic>{
    'items': itens,
    'page': pagina,
    'limit': limite,
    'total': total ?? itens.length,
    'distance_available': distanciaDisponivel,
    'applied_filters': filtros,
  };
}

/// Vinte e cinco entradas distintas, com nome e `slug` numerados.
///
/// **Vinte e cinco, e nao cinco.** Um caso com cinco itens cabe inteiro na
/// primeira pagina e fica verde com a paginacao quebrada -- foi o que
/// aconteceu: a tela foi entregue com massa de dez e doze itens e o defeito
/// passou. O teto do contrato e `limit: 20`, entao so acima de vinte existe um
/// item que a pagina 1 nao alcanca.
List<Map<String, dynamic>> vinteECincoEntradas() {
  return <Map<String, dynamic>>[
    for (var i = 1; i <= 25; i++)
      entradaDoContrato(
        slug: 'entrada-$i',
        displayName: 'Entrada $i',
        distanceM: i * 100,
      ),
  ];
}

/// A rede que **pagina de verdade**: recorta a massa por `page` e `limit`, do
/// jeito que o contrato manda, e registra cada URL pedida.
///
/// Ela nao devolve um corpo fixo. Um duble que responde a mesma pagina para
/// qualquer `page` deixaria passar exatamente o defeito que estes casos
/// existem para pegar: a tela pode nunca pedir a pagina 2 e o teste nao
/// perceberia.
Future<http.Response> Function(http.Request) redeQuePaginaODiretorio(
  List<Map<String, dynamic>> massa, {
  required List<Uri> urls,
  bool distanciaDisponivel = true,
  Map<String, String> Function(Map<String, String> pedido)? filtrosAplicados,
  List<Map<String, dynamic>> Function(Map<String, String> pedido)? recorte,
}) {
  return (req) async {
    if (req.url.path != '/v1/directory/entries' || req.method != 'GET') {
      return problema('not-found', 404);
    }
    urls.add(req.url);
    final pedido = req.url.queryParameters;
    final pagina = int.parse(pedido['page'] ?? '1');
    final limite = int.parse(pedido['limit'] ?? '20');
    final visivel = recorte == null ? massa : recorte(pedido);
    final inicio = (pagina - 1) * limite;
    final fatia = inicio >= visivel.length
        ? const <Map<String, dynamic>>[]
        : visivel.sublist(
            inicio,
            inicio + limite > visivel.length ? visivel.length : inicio + limite,
          );
    return json200(
      paginaDoContrato(
        fatia,
        distanciaDisponivel: distanciaDisponivel,
        total: visivel.length,
        pagina: pagina,
        limite: limite,
        filtros: filtrosAplicados?.call(pedido) ??
            const <String, String>{'scope': 'all'},
      ),
    );
  };
}

/// Rola ate o rodape e toca em `Carregar mais`.
///
/// O `ensureVisible` nao e cerimonia de teste: com vinte cartoes o botao nasce
/// muito abaixo da dobra, e chegar ate ele rolando e o desenho do paragrafo
/// 11.20 -- e o que a rolagem infinita impediria.
Future<void> tocarEmCarregarMais(WidgetTester tester) async {
  final botao = find.text(RodapeDaPaginacao.rotuloDeCarregarMais);
  expect(
    botao,
    findsOneWidget,
    reason: 'REPROVA: nao ha `Carregar mais` na tela, e os itens depois do '
        '20o sao inalcancaveis.',
  );
  await tester.ensureVisible(botao);
  await tester.pumpAndSettle();
  await tester.tap(botao);
  await tester.pumpAndSettle();
}

/// A rede que atende o diretorio e **404 em qualquer outra rota**.
///
/// 404 no resto, e nao 200 vazio: um caso que dependesse de uma chamada nao
/// declarada aqui precisa falhar alto, e nao passar por acidente.
Future<http.Response> Function(http.Request) redeDoDiretorio(
  Map<String, dynamic> corpo, {
  List<Uri>? urls,
  int status = 200,
}) {
  return (req) async {
    if (req.url.path == '/v1/directory/entries' && req.method == 'GET') {
      urls?.add(req.url);
      if (status != 200) return problema('rate-limited', status);
      return json200(corpo);
    }
    return problema('not-found', 404);
  };
}

Future<void> abrirPerto(
  WidgetTester tester, {
  required Future<http.Response> Function(http.Request) rede,
  /// A escala de fonte do sistema. Nulo usa a do ambiente (1,0).
  ///
  /// Repassada a [abrirOApp], e **nao aplicada aqui por um `MediaQuery`
  /// proprio**: o `BichuApp` faz um `clamp` de 1 a 2 no proprio `builder`, e
  /// um `MediaQuery` cru por cima da arvore montada exercitaria outra coisa
  /// que nao o app (BICHUS-313, 28/10/2026 -- o risco conhecido da linha da
  /// nota no cartao e a fonte a 200%).
  double? escala,
}) async {
  await abrirOApp(
    tester,
    rede: rede,
    deposito: depositoLogado(),
    escala: escala,
  );
  // **O CAMINHO MUDOU EM 19/10/2026: `Rede` -> aba `Comunidade`.**
  //
  // A secao `Perto` deixou de existir por decisao do cliente: o diretorio
  // virou a aba `Comunidade` da `Rede`. Tocar em `Perto` na barra nao acha
  // nada -- o slot nem existe.
  //
  // **Este helper e a porta de entrada de SETE arquivos de teste**, e e por
  // isso que ele faz a navegacao inteira em vez de cada caso repetir os dois
  // toques: sete copias divergiriam na proxima mudanca de navegacao, e foi
  // essa concentracao que fez a mudanca de hoje custar UMA edicao aqui.
  await tester.tap(find.widgetWithText(NavigationDestination, 'Rede'));
  await tester.pumpAndSettle();
  await tester.tap(
    find.widgetWithText(Tab, AbaDaSecaoRede.comunidade.rotulo),
  );
  await tester.pumpAndSettle();
}

/// Os nomes dos cartoes, **na ordem em que a tela os desenhou**.
///
/// Lidos da arvore montada, e nao da resposta: e a ordem da TELA que os casos
/// de ordenacao medem, e ler da resposta provaria que o JSON esta ordenado.
List<String> nomesNaTela(WidgetTester tester) {
  final nomes = <String>[];
  for (final cartao in find.byType(CartaoDoDiretorio).evaluate()) {
    final entrada = (cartao.widget as CartaoDoDiretorio).entrada;
    nomes.add(entrada.nome);
  }
  return nomes;
}

/// Quantos pontos tocaveis ha dentro de [cartao].
///
/// Conta `InkWell` com `onTap` preenchido, que e o que um `TextButton` publica
/// por dentro e o que um cartao tocavel publicaria.
int tocaveisComAcao(Finder cartao) {
  var quantos = 0;
  for (final elemento
      in find.descendant(of: cartao, matching: find.byType(InkWell)).evaluate()) {
    if ((elemento.widget as InkWell).onTap != null) quantos += 1;
  }
  return quantos;
}

/// A raiz do repositorio, subindo a partir do diretorio de execucao.
Directory raizDoRepositorio() {
  var dir = Directory.current.absolute;
  while (true) {
    if (File('${dir.path}/api/openapi.yaml').existsSync()) return dir;
    final pai = dir.parent;
    if (pai.path == dir.path) break;
    dir = pai;
  }
  throw StateError(
    'REPROVA: nao achei `api/openapi.yaml` subindo a partir de '
    '"${Directory.current.path}". Sem o contrato este arquivo nao tem contra '
    'o que conferir, e ficar verde sem conferir e o que ele existe para '
    'impedir.',
  );
}

void main() {
  // -------------------------------------------------------------------------
  // 1. A lista aparece, com o que o cartao TEM
  // -------------------------------------------------------------------------
  group('a secao Perto mostra o diretorio', () {
    testWidgets('cada entrada vira um cartao com nome, atividade e bairro',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[
              entradaDoContrato(distanceM: 2700),
              entradaDoContrato(
                slug: 'banho-do-tobias',
                kind: 'groomer',
                displayName: 'Banho do Tobias',
                neighborhood: 'Vila Madalena',
                level: 'none',
                evidence: const <String>[],
                distanceM: 800,
              ),
            ],
            distanciaDisponivel: true,
          ),
        ),
      );

      expect(find.byType(CartaoDoDiretorio), findsNWidgets(2));
      expect(find.text('Clínica Santa Bárbara'), findsOneWidget);
      expect(find.text('Clínica'), findsOneWidget);
      // **SO O BAIRRO, desde 22/10/2026** (cliente: *"na listagem exibe so o
      // bairro e na pagina interna o endereco completo com o clique para
      // abrir o mapa"*, com o motivo *"a cidade na listagem nao e
      // necessario, porque ja vai estar filtrado pela localizacao do
      // usuario"*). Estas tres linhas afirmavam `Pinheiros · São Paulo · SP`
      // e `Vila Madalena · São Paulo · SP`.
      //
      // Cidade e UF **continuam na pagina interna**, e quem mede as duas
      // metades e `listagem_e_pagina_do_profissional_test.dart`.
      expect(find.text('Pinheiros'), findsOneWidget);
      expect(find.text('Banho e tosa'), findsOneWidget);
      expect(find.text('Vila Madalena'), findsOneWidget);
      // E a linha nao traz cidade nem UF coladas no bairro: `findsOneWidget`
      // sobre `Pinheiros` passaria com a linha de tres partes inteira, porque
      // `find.text` casa o texto EXATO -- mas esta assercao e a que diz, em
      // caso de reprova, o que voltou.
      expect(find.textContaining('· São Paulo'), findsNothing);
    });

    // O SELO SAIU DO CARTAO EM 22/10/2026, e este caso virou do avesso.
    //
    // Ele afirmava `find.text('Verificado: CNPJ, CRMV') findsOneWidget` NA
    // LISTAGEM. O cliente pediu *"a listagem dos profissionais deve ser apenas
    // o logo, nome, segmento, endereco e botao de ligar, remova as informacoes
    // adicionais, deixe apenas na pagina interna"*, e o selo e uma das
    // adicionais.
    //
    // **A regra que ele media NAO foi revogada**: o selo continua dizendo O
    // QUE foi verificado e nunca so "Verificado" (BICHUS-165), e quem a mede
    // agora e `test/telas/listagem_e_pagina_do_profissional_test.dart`, no
    // caso `e os quatro continuam na PÁGINA INTERNA` -- que confere o texto
    // por extenso lá. **Trocar presenca por ausencia aqui sem aquele caso lá
    // seria apagar a regra em vez de move-la.**
    testWidgets('o selo NAO aparece mais na listagem', (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[entradaDoContrato(distanceM: 2700)],
            distanciaDisponivel: true,
          ),
        ),
      );

      // ANCORA: o cartao existe e a verificacao CHEGOU na resposta -- sem as
      // duas, os `findsNothing` abaixo passariam sobre o vazio.
      expect(find.byType(CartaoDoDiretorio), findsOneWidget);
      expect(
        tester
            .widget<CartaoDoDiretorio>(find.byType(CartaoDoDiretorio))
            .entrada
            .verificacao
            .oQueFoiVerificado,
        'Verificado: CNPJ, CRMV',
        reason: 'REPROVA POR VAZIO: a entrada chegou à tela SEM verificação, '
            'então não desenhar o selo não mede decisão nenhuma.',
      );

      expect(find.text('Verificado: CNPJ, CRMV'), findsNothing);
      expect(find.textContaining('Verificado'), findsNothing);
    });

    testWidgets(
        'nivel `none` nao ganha carimbo nenhum, nem positivo nem negativo',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[
              entradaDoContrato(
                slug: 'passeios-da-ana',
                kind: 'walker',
                displayName: 'Passeios da Ana',
                level: 'none',
                evidence: const <String>[],
                distanceM: 400,
              ),
            ],
            distanciaDisponivel: true,
          ),
        ),
      );

      expect(find.text('Passeios da Ana'), findsOneWidget);
      // `none` e estado legitimo e publicavel (ADR-0011): passeador nao tem
      // conselho. Carimbar "Não verificado" seria um selo negativo sobre um
      // estado que o produto aceita de proposito.
      expect(find.textContaining('Verificado'), findsNothing);
      expect(find.textContaining('Não verificado'), findsNothing);
      expect(find.textContaining('Sem verificação'), findsNothing);
    });

    testWidgets('a chamada leva o recorte e NAO leva coordenada nenhuma',
        (tester) async {
      final urls = <Uri>[];
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[entradaDoContrato(distanceM: 100)],
            distanciaDisponivel: true,
          ),
          urls: urls,
        ),
      );

      expect(urls, isNotEmpty);
      final q = urls.last.queryParameters;
      expect(q['sort'], 'distance');
      expect(q['page'], '1');
      expect(q['limit'], '20');
      // Coordenada em URL vai para log de acesso, para o historico do
      // aparelho e para o `Referer`. A localizacao de referencia e do
      // servidor (BICHUS-92), e nenhum parametro daqui a carrega.
      for (final proibido in <String>['lat', 'lng', 'lon', 'latitude',
        'longitude', 'coords', 'point']) {
        expect(
          q.containsKey(proibido),
          isFalse,
          reason: 'REPROVA: a requisicao do diretorio levou "$proibido" na '
              'URL. Coordenada em URL vai para o log de acesso, para o '
              'historico do aparelho e para o cabecalho `Referer`.',
        );
      }
    });
  });

  // -------------------------------------------------------------------------
  // 2. ISCA — a ordem por nome nao passa calada
  // -------------------------------------------------------------------------
  group('a lista nao sai por nome sem MOSTRAR que e por nome', () {
    // **O GRUPO VIROU DE LADO EM 18/10/2026, e e o fim de uma pergunta
    // aberta.**
    //
    // Ele cobrava a FAIXA de explicacao: "Esta lista esta em ordem alfabetica,
    // nao por proximidade. O Bichu ainda nao tem a sua regiao de referencia,
    // entao nao da para calcular a distancia ate cada um." O cliente mandou
    // remover o bloco, literal: *"remova o bloco do texto: essa lista está em
    // ordem alfabética"*.
    //
    // **A decisao que estava em aberto era esta.** O caso `quem PEDIU nome nao
    // recebe explicacao nenhuma`, logo abaixo, ficava VERMELHO de proposito:
    // duas decisoes deliberadas colidiam (a faixa deve calar quando a pessoa
    // aceita a ordem, ou deve ficar enquanto a distancia nao existir?) e o
    // comentario dele dizia, com todas as letras, que escolher um lado nao era
    // decisao de quem escreve codigo. O cliente escolheu um TERCEIRO lado: nao
    // ha faixa. Com isso aquele caso fica verde pela regra, e nao por
    // afrouxamento.
    //
    // **O que o grupo continua provando e o que importa**: a tela nao esconde
    // a ordem real. A ordem EFETIVA aparece no controle de ordenacao e na
    // linha de resumo ("10 resultados · Nome"), medidos nos casos abaixo --
    // e e isso que impede a tela de mentir sobre proximidade. O que a pessoa
    // perdeu e a explicacao de POR QUE nao ha distancia.
    //
    // DESLIGAR PARA VER REPROVAR: em `lib/widgets/barra_de_listagem.dart`,
    // troque `efetiva: efetiva.codigo` por `efetiva: pedida.codigo` na tela. A
    // linha de resumo passa a dizer `Mais perto` com a lista alfabetica, e os
    // casos de ordem efetiva reprovam.
    testWidgets(
        '`distance_available: false` NAO desenha mais a faixa de explicacao',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[
              entradaDoContrato(displayName: 'Ana Vet'),
              entradaDoContrato(slug: 'zeca', displayName: 'Zeca Banho'),
            ],
            // A lista saiu por NOME, e o servidor esta dizendo isso.
            distanciaDisponivel: false,
          ),
        ),
      );

      // As duas frases escritas por extenso, e por extenso de proposito:
      // comparar com uma constante que nao existe mais nao compila, e
      // comparar com outra passaria com a tela mostrando qualquer coisa.
      expect(
        find.textContaining(
          'Esta lista está em ordem alfabética, não por proximidade.',
        ),
        findsNothing,
        reason: 'REPROVA: a faixa de ordem alfabetica voltou. O cliente a '
            'removeu nominalmente em 18/10/2026.',
      );
      expect(
        find.textContaining('O Bichu ainda não tem a sua região de referência'),
        findsNothing,
        reason: 'REPROVA: a segunda metade da faixa removida voltou a tela.',
      );
      // **E nao ha botao nenhum**, que nao era desta remocao e continua
      // valendo. O que falta e a regiao de referencia que o servidor guarda, e
      // nenhuma tela deste app a escreve: um `Ligar a localização` aqui
      // ligaria o GPS e a resposta continuaria a mesma, que e acao sem destino
      // com cara de conserto.
      expect(find.text('Ligar a localização'), findsNothing);
      // **A CONTRAPROVA, e ela e o que impede este caso de virar afirmacao de
      // ausencia e nada mais.** Sem a faixa, o unico lugar em que a pessoa
      // descobre a ordem real e o controle de ordenacao e a linha de resumo --
      // e `distance_available: false` tem de chegar neles como `Nome`.
      expect(
        find.textContaining('· Nome'),
        findsOneWidget,
        reason: 'REPROVA: a lista saiu por nome e a tela nao MOSTRA nome. Com '
            'a faixa de explicacao fora, esta linha e o que sobra para a '
            'pessoa saber que nao esta vendo proximidade -- e mostrar ordem '
            'errada em silencio e a forma mais barata de mentir sobre ela.',
      );
    });

    testWidgets('a linha de resumo mostra a ordem REAL, e nao a pedida',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[entradaDoContrato()],
            distanciaDisponivel: false,
            total: 10,
          ),
        ),
      );

      // O app pediu `sort=distance` (o padrao). O servidor entregou por nome.
      // O que a tela escreve e `Nome`.
      expect(find.text('10 resultados · Nome'), findsOneWidget);
      expect(find.text('10 resultados · Mais perto'), findsNothing);
    });

    testWidgets(
        'ISCA — o controle de ordenacao nao mostra uma ordem com a lista em '
        'outra', (tester) async {
      // DESLIGAR PARA VER REPROVAR: em `lib/widgets/barra_de_listagem.dart`,
      // troque `efetiva: efetiva.codigo` (em `_controleDeOrdenacao` da tela)
      // por `efetiva: pedida.codigo`. O rotulo passa a dizer `Mais perto` e a
      // lista continua alfabetica. Este caso reprova pelos dois lados: o
      // texto e a ordem dos cartoes.
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[
              entradaDoContrato(displayName: 'Ana Vet', distanceM: null),
              entradaDoContrato(
                slug: 'zeca',
                displayName: 'Zeca Banho',
                distanceM: null,
              ),
            ],
            distanciaDisponivel: false,
          ),
        ),
      );

      // O que o controle anuncia.
      final ordem = tester.widget<BarraDeListagem>(
        find.byType(BarraDeListagem),
      );
      expect(ordem.ordenacao!.rotuloEfetivo, 'Nome');

      // E a ordem em que os cartoes de fato estao.
      expect(nomesNaTela(tester), <String>['Ana Vet', 'Zeca Banho']);
    });

    testWidgets('quem PEDIU nome nao recebe explicacao nenhuma',
        (tester) async {
      // O app se desculpando por ter atendido seria ruido: nao ha divergencia
      // entre pedida e efetiva aqui.
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[entradaDoContrato()],
            distanciaDisponivel: false,
          ),
        ),
      );

      // A ordem mora DENTRO da folha de filtros desde 17/10.
      await tester.tap(find.byIcon(Icons.tune));
      await tester.pumpAndSettle();

      // **`tocar` E NAO `tap`, e a troca consertou um erro de medida que ja
      // estava aqui.**
      //
      // A opcao `Nome` nasce no PE da folha, e na janela da suite (800 x 600
      // dp) ela cai em `Rect.fromLTRB(321,6, 576,0, 386,2, 600,0)` -- centro
      // em y=588, dentro da faixa da barra de baixo. Um `tap` nessa coordenada
      // nunca tocou na opcao: ele tocava na ABA que estivesse naquele x.
      //
      // Ate 18/10/2026 isso passava sem aparecer, porque a aba naquele ponto
      // era `Perto` -- a propria secao aberta, e o toque era um nada. No mesmo
      // dia o cliente inverteu `Rede` e `Perto` na barra, aquele ponto virou
      // `Rede`, e o toque passou a NAVEGAR: a folha fechava, e o `Aplicar`
      // seguinte nao achava nada. A inversao nao criou o defeito, ela o
      // revelou.
      //
      // `tocar` faz `ensureVisible` antes do toque -- que e o que a pessoa faz
      // --, e com isso o caso passa a exercitar de verdade o que ele diz
      // exercitar: pedir `Nome` por esta folha.
      await tocar(tester, find.text('Nome').last);
      await tester.pumpAndSettle();
      await tocar(tester, find.text('Aplicar'));
      await tester.pumpAndSettle();

      // ---------------------------------------------------------------------
      // **ESTE CASO FICOU VERDE EM 18/10/2026, e nao por afrouxamento.**
      //
      // Ele ficava VERMELHO de proposito, e o motivo estava medido aqui em vez
      // de escondido num `skip`: com `distance_available: false`, a ordem
      // EFETIVA ja era `nome` e a PEDIDA nascia `distancia`, entao `divergiu`
      // era verdadeiro e a faixa aparecia -- e nao havia como pedir `Nome` por
      // esta folha, porque `_ordemPendente` nasce na ordem efetiva e o
      // `Aplicar` ficava desabilitado.
      //
      // Duas decisoes deliberadas colidiam, e o comentario antigo dizia, com
      // todas as letras, que escolher um lado nao era decisao de quem escreve
      // codigo:
      //   (a) a faixa cala quando a pessoa aceita a ordem alfabetica;
      //   (b) a faixa fica enquanto a distancia nao existir.
      //
      // **O cliente decidiu, e escolheu um terceiro lado: nao ha faixa.**
      // Literal: *"remova o bloco do texto: essa lista está em ordem
      // alfabética"*. Com `porQueNaoEAPedida` fora de `_controleDeOrdenacao`,
      // a pergunta deixou de existir e este `expect` passa pela REGRA.
      //
      // A colisao de folha que o comentario antigo descrevia continua de pe
      // como assunto de desenho (`_ordemPendente` nasce na ordem efetiva), mas
      // ela nao e mais um lado desta pergunta: nao ha faixa para calar.
      // ---------------------------------------------------------------------
      expect(
        find.textContaining('Esta lista está em ordem alfabética'),
        findsNothing,
      );
    });
  });

  // -------------------------------------------------------------------------
  // 3. ISCA — a distancia nula nao aparece
  // -------------------------------------------------------------------------
  group('ISCA — distancia nula nao vira texto', () {
    // DESLIGAR PARA VER REPROVAR: em
    // `lib/telas/perto/lista_do_diretorio.dart`, em
    // `CartaoDoDiretorio.distanciaEmTexto`, troque
    // `if (metros == null) return null;` por
    // `final m = metros ?? 0;` e siga usando `m`. O cartao passa a dizer
    // "a 0 m", que e o zero silencioso.
    testWidgets('entrada sem distancia nao mostra "a 0 m" nem travessao',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[
              entradaDoContrato(displayName: 'Sem ponto', distanceM: null),
            ],
            distanciaDisponivel: false,
          ),
        ),
      );

      expect(find.text('Sem ponto'), findsOneWidget);
      expect(find.text('a 0 m'), findsNothing);
      expect(find.text('a 0,0 km'), findsNothing);
      expect(find.textContaining(' m'), findsNothing);
      expect(find.textContaining(' km'), findsNothing);
    });

    // A DISTANCIA SAIU DO CARTAO EM 22/10/2026 (mesmo pedido do selo), e este
    // caso se dividiu em dois.
    //
    // Ele media DUAS coisas de uma vez: a REGRA de formatacao (grade de 100 m)
    // e a PINTURA dela no cartao. So a segunda mudou. Separa-las e o que
    // impede a regra de ir embora junto com a linha -- `distanciaEmTexto`
    // continua sendo a fonte da distancia na PAGINA do local
    // (`_Cabecalho`), e e lá que a pintura e medida agora
    // (`listagem_e_pagina_do_profissional_test.dart`).
    test('a REGRA continua: o texto respeita a grade de 100 m', () {
      // O servidor arredonda a 100 m, que e a grade em que o produto quantiza
      // a localizacao (ADR-0006). `2,73 km` inventaria dois digitos.
      expect(CartaoDoDiretorio.distanciaEmTexto(700), 'a 700 m');
      expect(CartaoDoDiretorio.distanciaEmTexto(2700), 'a 2,7 km');
      expect(CartaoDoDiretorio.distanciaEmTexto(999), 'a 999 m');
      expect(CartaoDoDiretorio.distanciaEmTexto(1000), 'a 1,0 km');
      expect(CartaoDoDiretorio.distanciaEmTexto(null), isNull);
    });

    testWidgets('e a PINTURA saiu: com distancia, o cartao nao a escreve',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[
              entradaDoContrato(displayName: 'Perto', distanceM: 700),
              entradaDoContrato(
                slug: 'longe',
                displayName: 'Longe',
                distanceM: 2700,
              ),
            ],
            distanciaDisponivel: true,
          ),
        ),
      );

      // ANCORA: os dois cartoes existem e as distancias CHEGARAM.
      expect(find.byType(CartaoDoDiretorio), findsNWidgets(2));
      expect(
        find.byType(CartaoDoDiretorio).evaluate().map(
              (e) => (e.widget as CartaoDoDiretorio).entrada.distanciaEmMetros,
            ),
        <int>[700, 2700],
        reason: 'REPROVA POR VAZIO: as entradas chegaram sem distância, então '
            'não desenhá-la não mede decisão nenhuma.',
      );

      expect(find.text('a 700 m'), findsNothing);
      expect(find.text('a 2,7 km'), findsNothing);
    });
  });

  // -------------------------------------------------------------------------
  // 4. ISCA — cartao sem telefone nao tem botao de ligar
  // -------------------------------------------------------------------------
  group('ISCA — o botao de ligar so existe com telefone', () {
    // DESLIGAR PARA VER REPROVAR: em
    // `lib/telas/perto/lista_do_diretorio.dart`, troque
    // `if (telefone != null) ...` por `if (true) ...` e passe
    // `entrada.telefoneE164 ?? ''` ao `_ligar`. O cartao sem telefone ganha um
    // botao que abre `tel:` vazio.
    testWidgets('sem `phone_e164`, nenhum botao de ligar na tela',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[
              entradaDoContrato(displayName: 'Sem telefone'),
            ],
            distanciaDisponivel: true,
          ),
        ),
      );

      expect(find.text('Sem telefone'), findsOneWidget);
      expect(find.byIcon(Icons.call_outlined), findsNothing);
      // **`Ligar`, e nao `Ligar para`.** Ate 18/10/2026 esta linha procurava
      // `textContaining('Ligar para')`, e ela PAROU DE MEDIR no dia em que o
      // rotulo visivel encurtou para `Ligar`: um botao indevido passaria a
      // existir sem que a busca o achasse. Verde por vazio e exatamente a
      // familia de defeito que este arquivo guarda.
      expect(
        find.text('Ligar'),
        findsNothing,
        reason: 'REPROVA: ha botao de ligar num cartao sem `phone_e164`. '
            'Cartao sem telefone nao ganha botao desabilitado: ganha nenhum '
            'botao.',
      );
      expect(find.textContaining('Ligar'), findsNothing);
    });

    testWidgets('com `phone_e164`, o botao existe e nomeia PARA QUEM',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[
              entradaDoContrato(
                displayName: 'Clínica Santa Bárbara',
                phoneE164: '+5511987654321',
              ),
              entradaDoContrato(
                slug: 'sem-fone',
                displayName: 'Banho do Tobias',
              ),
            ],
            distanciaDisponivel: true,
          ),
        ),
      );

      // Um botao, e nao dois: a segunda entrada nao tem telefone.
      expect(find.byIcon(Icons.call_outlined), findsOneWidget);

      // (1) O ROTULO VISIVEL E SO `Ligar`. Pedido do cliente em 18/10/2026:
      // o nome da clinica nao deve se repetir dentro do botao.
      expect(
        find.text('Ligar'),
        findsOneWidget,
        reason: 'REPROVA: o rotulo visivel do botao nao e `Ligar`. O cliente '
            'pediu `Ligar` com o icone, e o nome do local esta tres linhas '
            'acima, no titulo do mesmo cartao.',
      );

      // (2) E O NOME NAO VOLTA DENTRO DO BOTAO. Medido DENTRO do
      // `TextButton`, e nao na tela: o nome esta no titulo do cartao de
      // proposito, e um `findsNothing` na tela inteira reprovaria a tela
      // certa.
      expect(
        find.descendant(
          of: find.byType(TextButton),
          matching: find.textContaining('Santa Bárbara'),
        ),
        findsNothing,
        reason: 'REPROVA: o nome do local voltou ao texto VISIVEL do botao.',
      );

      // (3) E O LEITOR DE TELA CONTINUA DIZENDO PARA QUEM. Esta e a asserção
      // que carrega o caso: o rotulo visivel encurtou, o nome acessivel NAO.
      // Numa lista de dez entradas, dez controles chamados so `Ligar` sao dez
      // paradas indistinguiveis (WCAG 2.1 SC 4.1.2).
      final nodo = tester.getSemantics(find.byIcon(Icons.call_outlined));

      // O GUARDA CONTRA O VERDE POR VAZIO, e ele tem historia: este
      // repositorio ja teve um rotulo de semantica VAZIO fazendo um
      // `isNot(contains(...))` passar vacuamente -- a afirmacao era verdadeira
      // e nao media nada. Aqui a asserção e de IGUALDADE com a string escrita
      // a mao, com acento, e rotulo vazio reprova nela; este `isNotEmpty`
      // existe para a mensagem dizer QUAL dos dois defeitos ocorreu.
      expect(
        nodo.label,
        isNotEmpty,
        reason: 'REPROVA: o no do botao de ligar tem rotulo VAZIO. Um rotulo '
            'vazio nao e "sem repeticao do nome": e um controle sem nome, e '
            'ele faz asserção de ausencia passar sem medir nada.',
      );
      expect(
        nodo.label,
        'Ligar para Clínica Santa Bárbara',
        reason: 'REPROVA: o nome acessivel do botao e "${nodo.label}". O '
            'rotulo VISIVEL encurtou para `Ligar` (cliente, 18/10/2026) e o '
            'nome ACESSIVEL tem de continuar dizendo para quem a ligacao vai. '
            'Quem publica essa string e o `Semantics` de `CartaoDoDiretorio`, '
            'por `ligarPara`.',
      );

      // (4) E A ACAO CHEGOU AO NO. `excludeSemantics: true` apaga a arvore do
      // filho e leva junto a acao que o `TextButton` publicava; sem o `onTap`
      // redeclarado, o leitor de tela anuncia um botao que nao responde. E o
      // defeito 2 de `test/a11y/acao_de_controle_test.dart`.
      expect(
        nodo.getSemanticsData().hasAction(SemanticsAction.tap),
        isTrue,
        reason: 'REPROVA: o no anunciado como botao de ligar nao tem acao de '
            'toque. Ver `test/a11y/acao_de_controle_test.dart`.',
      );
    });
  });

  // -------------------------------------------------------------------------
  // 5. ISCA — nada leva a uma tela de detalhe que nao existe
  // -------------------------------------------------------------------------
  group('ISCA — nao ha caminho para detalhe nenhum', () {
    // DESLIGAR PARA VER REPROVAR: em
    // `lib/telas/perto/lista_do_diretorio.dart`, embrulhe o `Container` do
    // `CartaoDoDiretorio` num `InkWell(onTap: () {}, ...)` ou acrescente um
    // `Icon(Icons.chevron_right)`. Os dois casos abaixo reprovam.
    testWidgets('o cartao nao e tocavel e nao tem seta de avanco',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[
              entradaDoContrato(phoneE164: '+5511987654321'),
              entradaDoContrato(
                slug: 'banho-do-tobias',
                kind: 'groomer',
                displayName: 'Banho do Tobias',
              ),
            ],
            distanciaDisponivel: true,
          ),
        ),
      );

      final comFone = find.widgetWithText(
        CartaoDoDiretorio,
        'Clínica Santa Bárbara',
      );
      final semFone = find.widgetWithText(
        CartaoDoDiretorio,
        'Banho do Tobias',
      );
      expect(comFone, findsOneWidget);
      expect(semFone, findsOneWidget);

      // A seta de avanco e o desenho que promete destino. Ela existe na porta
      // das ONGs, que TEM destino, entao a busca e dentro do cartao.
      for (final cartao in <Finder>[comFone, semFone]) {
        expect(
          find.descendant(
            of: cartao,
            matching: find.byIcon(Icons.chevron_right),
          ),
          findsNothing,
          reason: 'REPROVA: o cartao do diretorio ganhou seta de avanco. Nao '
              'ha tela de detalhe nesta versao, e seta e promessa de destino.',
        );
      }

      // -------------------------------------------------------------------
      // REPONTADO: **a pagina do profissional EXISTE**, e o cartao leva a
      // ela.
      //
      // `lib/telas/perto/pagina_do_local.dart` foi construida, e
      // `CartaoDoDiretorio` a abre (`lista_do_diretorio.dart`, linha 580:
      // `PaginaDoLocal.abrir(context, entrada.slug)`). O criterio 2 da
      // BICHUS-62 proibe acao SEM destino; com o destino de pe, o cartao
      // tocavel passou a ser o desenho certo, e esta isca media a versao
      // anterior do produto -- ela afirmava `0` tocaveis e `nao ha tela de
      // detalhe nesta versao`, e as duas coisas deixaram de ser verdade.
      //
      // A volta dela FECHA um vao em vez de abrir um: `grep -rn
      // 'PaginaDoLocal' app/test` nao achava NADA antes desta edicao -- nenhum
      // caso media que o cartao alcanca a pagina.
      // -------------------------------------------------------------------

      // **UM ponto tocavel no cartao sem telefone**: o bloco de nome,
      // atividade, lugar e distancia, que leva a pagina do local. Dois
      // significariam duas portas para o mesmo lugar.
      expect(
        tocaveisComAcao(semFone),
        1,
        reason: 'REPROVA: o cartao do diretorio tem numero de pontos tocaveis '
            'diferente de um. O desenho e UM bloco que leva a pagina do '
            'local, e nada mais.',
      );

      // **DOIS no cartao com telefone**: o mesmo bloco, mais o `Ligar`.
      expect(
        tocaveisComAcao(comFone),
        2,
        reason: 'REPROVA: o cartao com telefone nao tem exatamente o bloco e o '
            '`Ligar`.',
      );
      expect(
        find.descendant(of: comFone, matching: find.byType(TextButton)),
        findsOneWidget,
      );

      // **E o `Ligar` fica FORA da area que navega.** E este o invariante que
      // o cartao descreve em prosa (`lista_do_diretorio.dart`, linhas
      // 572-580): o `InkWell` embrulha o `MergeSemantics`, e nao o cartao
      // inteiro, para o toque no botao de ligar LIGAR em vez de abrir a
      // pagina. Com o botao dentro do bloco, os dois gestos disputariam a
      // mesma area e o caso de cima continuaria verde.
      expect(
        find.descendant(
          of: find.descendant(
            of: comFone,
            matching: find.byType(MergeSemantics),
          ),
          matching: find.byType(TextButton),
        ),
        findsNothing,
        reason: 'REPROVA: o `Ligar` esta dentro do bloco que leva a pagina do '
            'local. Tocar para ligar passaria a navegar.',
      );

      // **E o bloco de fato chega la.** Sem esta linha, as contagens acima
      // ficariam verdes com um `InkWell` que nao leva a lugar nenhum -- que e
      // a acao sem destino que o criterio 2 proibe, so com outra cara.
      // `ensureVisible` ANTES do toque, e nao e cerimonia de teste: a secao
      // `Perto` ganhou a barra de abas (`Profissionais` / `Minhas
      // indicacoes`) em 18/10, e os ~48 dp dela empurram o SEGUNDO cartao
      // abaixo da area que recebe toque na janela de teste. Sem isto o `tap`
      // avisa "would not hit test on the specified widget" e o caso reprova
      // por posicao, nao por comportamento -- o mesmo arranjo que
      // `tocarEmCarregarMais` neste arquivo e `abrirAGaveta` em
      // `gaveta_com_submenus_test.dart` ja usam.
      //
      // **`ensureVisible` antes do toque, e a razao e de 19/10.** O gatilho de
      // filtro voltou para o topo do CORPO (decisao do cliente), e com ele a
      // lista desceu alguns dp. O primeiro cartao passou a nascer na dobra, e
      // um `tap` seco acertava fora dele -- o caso reprovava dizendo que o
      // cartao nao abre a pagina, quando o que falhava era o toque.
      //
      // O que o caso prova nao mudou: o cartao LEVA ao destino.
      final alvoDoCartao =
          find.descendant(of: semFone, matching: find.byType(InkWell)).first;
      await tester.ensureVisible(alvoDoCartao);
      await tester.pumpAndSettle();
      await tester.tap(alvoDoCartao);
      await tester.pumpAndSettle();
      expect(
        find.byType(PaginaDoLocal),
        findsOneWidget,
        reason: 'REPROVA: tocar no cartao nao abriu a pagina do local.',
      );
    });

    testWidgets('o `slug` nao vira rota: nenhuma rota do app o aceita',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[entradaDoContrato()],
            distanciaDisponivel: true,
          ),
        ),
      );

      final rotas = rotasRegistradasDoApp(tester);
      for (final rota in rotas) {
        expect(
          rota.contains('directory') || rota.contains('profissional'),
          isFalse,
          reason: 'REPROVA: o roteador registrou "$rota". Uma rota de detalhe '
              'do diretorio significa que alguem construiu o destino -- e '
              'entao o cartao precisa levar a ele, e este arquivo precisa '
              'mudar junto. Enquanto nao houver destino, nao pode haver '
              'caminho.',
        );
      }
    });
  });

  // -------------------------------------------------------------------------
  // 6. ISCA — o campo de busca nao promete alcance que nao tem
  // -------------------------------------------------------------------------
  group('ISCA — a busca nao mente sobre o alcance', () {
    // Este portao le o CONTRATO, e nao uma constante do app.
    //
    // Ele cobra os dois sentidos, e e por isso que ele nao pode ficar verde
    // por vazio: hoje `q` nao existe no contrato e o campo nao pode existir na
    // tela; no dia em que `q` entrar, o campo passa a ser OBRIGATORIO e este
    // caso reprova ate alguem liga-lo. Um portao que so cobrasse "o campo nao
    // existe" viraria uma afirmacao permanente que ninguem revisita.
    //
    // DESLIGAR PARA VER REPROVAR: em `lib/telas/perto/lista_do_diretorio.dart`
    // passe `busca: ControleDeBusca(...)` a `BarraDeListagem` sem `q` entrar
    // no contrato. Este caso reprova nomeando o parametro que falta.
    testWidgets('o campo de busca existe se, e somente se, a rota aceita `q`',
        (tester) async {
      final contrato =
          File('${raizDoRepositorio().path}/api/openapi.yaml').readAsStringSync();
      final operacao = contrato.split('operationId: listDirectoryEntries');
      expect(
        operacao.length,
        2,
        reason: 'REPROVA: nao achei `listDirectoryEntries` em '
            '`api/openapi.yaml`. Este portao confere a tela contra o contrato; '
            'sem a operacao nao ha o que conferir.',
      );
      // O corpo da operacao vai ate a proxima operacao declarada.
      final corpo = operacao[1].split('operationId:').first;
      final aceitaQ = RegExp(r'-\s*name:\s*q\b').hasMatch(corpo);

      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[entradaDoContrato()],
            distanciaDisponivel: true,
          ),
        ),
      );

      final barra = tester.widget<BarraDeListagem>(
        find.byType(BarraDeListagem),
      );

      if (!aceitaQ) {
        expect(
          barra.busca,
          isNull,
          reason: 'REPROVA: a tela desenhou campo de busca e '
              '`listDirectoryEntries` NAO declara o parametro `q`. Um campo '
              'que filtra as 20 entradas da pagina carregada funciona com 10 '
              'registros e mente com 200, e campo de busca que mente e pior '
              'que campo ausente. Ligue `q` no contrato e em '
              '`DiretorioApi.listar` antes de desenhar o campo.',
        );
        expect(find.byType(TextField), findsNothing);
        return;
      }

      expect(
        barra.busca,
        isNotNull,
        reason: 'REPROVA: `listDirectoryEntries` passou a declarar `q` e a '
            'tela de `Perto` continua sem campo de busca. O componente ja '
            'esta pronto: monte um `ControleDeBusca` com '
            '`alcance: AlcanceDaBusca.servidor`, e faca `RecorteDoDiretorio` '
            'levar o termo em `query`.',
      );
      expect(
        barra.busca!.alcance,
        AlcanceDaBusca.servidor,
        reason: 'REPROVA: a rota aceita `q` e a tela declarou a busca como '
            '`paginaCarregada`. O alcance declarado precisa ser o alcance '
            'real.',
      );
    });

    testWidgets(
        'o componente que busca so na pagina carregada DIZ isso na tela',
        (tester) async {
      // A prova positiva do mecanismo, montada direto no componente: ela e o
      // que impede o `AlcanceDaBusca.paginaCarregada` de existir sem
      // consequencia no dia em que alguem o usar.
      final controlador = TextEditingController();
      addTearDown(controlador.dispose);

      await tester.pumpWidget(
        MaterialApp(
          // O tema do app, e nao o do Material: `BichuColors` vive no
          // `ThemeData` e o componente estoura sem ele, de proposito.
          theme: BichuTheme.claro,
          home: Scaffold(
            body: BarraDeListagem(
              total: 3,
              busca: ControleDeBusca(
                controlador: controlador,
                aoAplicar: (_) {},
                alcance: AlcanceDaBusca.paginaCarregada,
                termoAplicado: null,
                rotulo: 'Nome',
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.text('A busca olha só o que já está carregado nesta página.'),
        findsOneWidget,
        reason: 'REPROVA: a busca declarou alcance de pagina carregada e o '
            'componente nao escreveu isso na tela.',
      );
    });

    testWidgets('com alcance de servidor, nao ha aviso de alcance',
        (tester) async {
      final controlador = TextEditingController();
      addTearDown(controlador.dispose);

      await tester.pumpWidget(
        MaterialApp(
          // O tema do app, e nao o do Material: `BichuColors` vive no
          // `ThemeData` e o componente estoura sem ele, de proposito.
          theme: BichuTheme.claro,
          home: Scaffold(
            body: BarraDeListagem(
              total: 3,
              busca: ControleDeBusca(
                controlador: controlador,
                aoAplicar: (_) {},
                alcance: AlcanceDaBusca.servidor,
                termoAplicado: null,
                rotulo: 'Nome',
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('já está carregado'), findsNothing);
    });
  });

  // -------------------------------------------------------------------------
  // 7. O filtro, que TEM destino
  // -------------------------------------------------------------------------
  group('o filtro recorta de verdade', () {
    testWidgets('escolher a atividade manda `kind` para a rota',
        (tester) async {
      final urls = <Uri>[];
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[entradaDoContrato()],
            distanciaDisponivel: true,
          ),
          urls: urls,
        ),
      );

      await tester.tap(find.byIcon(Icons.tune));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Veterinário'));
      await tester.pumpAndSettle();
      // **A pastilha nao recorta nada sozinha** (decisao do cliente de
      // 17/10): ate o `Aplicar` a folha esta aberta e a rota nao foi chamada.
      expect(urls.last.queryParameters.containsKey('kind'), isFalse);
      await tester.tap(find.text('Aplicar'));
      await tester.pumpAndSettle();

      expect(urls.last.queryParameters['kind'], 'vet');
      // E o distintivo passa a contar um filtro ativo, no nome acessivel.
      // O nome acessivel do controle da `AppBar` carrega os DOIS verbos e o
      // estado: o distintivo com o numero nao e lido por leitor de tela.
      expect(
        find.byTooltip('Filtrar e ordenar, 1 filtro ativo, Mais perto'),
        findsOneWidget,
      );
    });

    testWidgets('a folha explica que o nivel de verificacao e PISO',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[entradaDoContrato()],
            distanciaDisponivel: true,
          ),
        ),
      );

      await tester.tap(find.byIcon(Icons.tune));
      await tester.pumpAndSettle();

      // A regra do contrato que ninguem adivinha olhando a lista: filtro por
      // igualdade esconderia o registro mais forte de quem pediu o mais fraco.
      expect(
        find.textContaining(
          'É um piso: quem pede contato verificado recebe também quem tem '
          'documento verificado.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('filtrar ate o vazio mantem a barra e diz que foi o filtro',
        (tester) async {
      var chamadas = 0;
      await abrirPerto(
        tester,
        rede: (req) async {
          if (req.url.path == '/v1/directory/entries') {
            chamadas += 1;
            final vazio = req.url.queryParameters.containsKey('kind');
            return json200(
              paginaDoContrato(
                vazio
                    ? const <Map<String, dynamic>>[]
                    : <Map<String, dynamic>>[entradaDoContrato()],
                distanciaDisponivel: true,
              ),
            );
          }
          return problema('not-found', 404);
        },
      );

      await tester.tap(find.byIcon(Icons.tune));
      await tester.pumpAndSettle();
      // UNIAO DE 28/10/2026, e os DOIS lados valem ao mesmo tempo -- escolher
      // um deles reprovaria o caso:
      //
      // Do lado do #94 (rotulos do diretorio), `Dog Walker` e nao `Passeador`:
      // o cliente renomeou o rotulo de `walker` em 28/10/2026, e o chip mostra
      // `AtividadeDoDiretorio.walker.rotulo`. O VALOR DE FIO (`walker`) nao
      // mudou -- o que esta escrito aqui e o nome na tela, e na arvore MESCLADA
      // `modelos_diretorio.dart` declara `walker('walker', 'Dog Walker')`.
      //
      // Do lado do #93 (estrelas + filtro de bairro), o `ensureVisible` ENTROU
      // em 28/10/2026, e nao e cerimonia: a folha ganhou o campo de BAIRRO
      // (BICHUS-315), que nasce ACIMA das pastilhas -- `CampoDeTextoDoFiltro`
      // vem antes de `GrupoDeFiltro` na folha -- e empurrou a pastilha abaixo
      // da dobra da viewport de 600 dp do teste. Sem ele o `tap` erra o alvo
      // (`would not hit test on the specified widget`), a pastilha nao e
      // marcada, o `Aplicar` fica desabilitado por nao haver mudanca, e o caso
      // reprova em `chamadas` -- uma reprova que NAO fala do defeito que ele
      // mede.
      //
      // **A folha ROLA** (`Flexible` + `SingleChildScrollView`, com
      // `isScrollControlled: true`), entao no aparelho a pastilha continua
      // alcancavel: o que mudou e que ela deixou de estar visivel de saida numa
      // tela curta.
      //
      // Portanto: o `ensureVisible` do #93 sobre o rotulo NOVO do #94.
      await tester.ensureVisible(find.text('Dog Walker'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Dog Walker'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Aplicar'));
      await tester.pumpAndSettle();

      expect(chamadas, 2);
      // **A barra FICA.** Tirar a barra aqui prenderia a pessoa num vazio sem
      // o controle que o produziu.
      expect(find.byType(BarraDeListagem), findsOneWidget);
      expect(find.text('0 resultados · Mais perto'), findsOneWidget);
      // E o vazio diz que foi o filtro, e nao que a secao esta vazia.
      expect(find.text('Nada com esses filtros'), findsOneWidget);
      expect(find.text('Ainda não há profissionais por aqui'), findsNothing);
    });
  });

  // -------------------------------------------------------------------------
  // 8. Os estados da listagem: zero, um, falha
  // -------------------------------------------------------------------------
  group('os estados que Loja e Rede vao herdar', () {
    testWidgets('zero itens e nenhum recorte: a barra NAO nasce',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            const <Map<String, dynamic>>[],
            distanciaDisponivel: true,
          ),
        ),
      );

      // Filtrar o nada e ordenar o nada sao controles sem desfecho.
      expect(find.byType(BarraDeListagem), findsOneWidget);
      final barra = tester.widget<BarraDeListagem>(
        find.byType(BarraDeListagem),
      );
      expect(barra.total, 0);
      expect(find.byIcon(Icons.tune), findsNothing);
      // A ordem mora na MESMA folha desde 17/10: nao ha icone proprio.
      expect(find.byIcon(Icons.swap_vert), findsNothing);
      expect(find.text('Ainda não há profissionais por aqui'), findsOneWidget);
    });

    testWidgets('um item: o resumo vai para o singular', (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            <Map<String, dynamic>>[entradaDoContrato()],
            distanciaDisponivel: true,
          ),
        ),
      );

      expect(find.text('1 resultado · Mais perto'), findsOneWidget);
      // O fim da lista tambem vai para o singular: `todos os 1 profissionais`
      // e o defeito que uma frase montada com o total sozinho produziria.
      expect(
        find.text('Você viu o único profissional desta região.'),
        findsOneWidget,
      );
      expect(find.text(RodapeDaPaginacao.rotuloDeCarregarMais), findsNothing);
    });

    testWidgets('429: o texto diz que o teto e por CONTA, e ha como tentar',
        (tester) async {
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          paginaDoContrato(
            const <Map<String, dynamic>>[],
            distanciaDisponivel: true,
          ),
          status: 429,
        ),
      );

      expect(
        find.text(
          'Você consultou o diretório muitas vezes seguidas. '
          'Tente de novo daqui a pouco.',
        ),
        findsOneWidget,
      );
      expect(find.text('Atualizar'), findsOneWidget);
      // **A falha nao vira lista vazia.** O estado vazio que parece sucesso e
      // exatamente o que este ramo existe para nao produzir.
      expect(find.text('Ainda não há profissionais por aqui'), findsNothing);
    });

    testWidgets('resposta sem `distance_available` nao vira lista confiante',
        (tester) async {
      await abrirPerto(
        tester,
        rede: (req) async {
          if (req.url.path == '/v1/directory/entries') {
            return http.Response(
              jsonEncode(<String, dynamic>{
                'items': <dynamic>[entradaDoContrato()],
                'page': 1,
                'limit': 20,
                'total': 1,
              }),
              200,
              headers: const <String, String>{
                'content-type': 'application/json',
              },
            );
          }
          return problema('not-found', 404);
        },
      );

      // Assumir `true` seria a tela afirmar proximidade que ninguem calculou.
      expect(find.byType(CartaoDoDiretorio), findsNothing);
      expect(find.text('Atualizar'), findsOneWidget);
    });
  });

  // -------------------------------------------------------------------------
  // 9. ISCA — o 21o item e alcancavel, e trocar o filtro volta para a pagina 1
  // -------------------------------------------------------------------------
  group('ISCA — a paginacao avanca de verdade', () {
    // DESLIGAR PARA VER REPROVAR, caso do 21o item: em
    // `lib/telas/perto/lista_do_diretorio.dart`, em `_corpo`, troque o rodape
    // por `const SizedBox.shrink()` -- e o estado em que esta tela foi
    // entregue, sem botao de pagina seguinte. Ou, mais perto do defeito
    // original, troque `_itens.addAll(pagina.itens)` em `_carregarMais` por
    // `_itens..clear()..addAll(pagina.itens)`: a pagina 2 volta a SUBSTITUIR a
    // 1, e `Entrada 1` desaparece.
    //
    // DESLIGAR PARA VER REPROVAR, caso do filtro: no mesmo arquivo, em
    // `_carregar`, troque
    // `_recorte.pagina == 1 ? _recorte : _recorte.com(pagina: 1)` por
    // `_recorte`, e apague o `pagina: 1` da chamada de `_trocarRecorte` em
    // `aoEscolher`. O filtro passa a ser aplicado sobre a pagina 3 e a lista
    // fica vazia sem motivo aparente.
    testWidgets(
        'o 21o item e alcancavel: `Carregar mais` pede a pagina 2 e ACRESCENTA',
        (tester) async {
      final urls = <Uri>[];
      await abrirPerto(
        tester,
        rede: redeQuePaginaODiretorio(vinteECincoEntradas(), urls: urls),
      );

      // A pagina 1 traz as vinte primeiras, e `Entrada 21` nao esta na tela.
      expect(nomesNaTela(tester), hasLength(20));
      expect(find.text('Entrada 21'), findsNothing);
      expect(urls.single.queryParameters['page'], '1');

      // O rodape oferece o caminho, porque ha mais no servidor (25 > 20). E
      // NAO mostra a frase de fim de lista, que seria mentira aqui.
      expect(
        find.text(RodapeDaPaginacao.rotuloDeCarregarMais),
        findsOneWidget,
        reason: 'REPROVA: 25 entradas no servidor, 20 na tela, e nenhum '
            'caminho para as outras 5. Os itens depois do 20o ficam '
            'inalcancaveis, que e o defeito inteiro.',
      );
      expect(find.textContaining('Você viu todos'), findsNothing);

      await tocarEmCarregarMais(tester);

      // A tela PEDIU a pagina 2. Sem isto o resto e coincidencia.
      expect(
        urls.last.queryParameters['page'],
        '2',
        reason: 'REPROVA: a tela nao pediu a pagina seguinte. O parametro '
            '`page` existe no contrato e o cliente de API ja o manda: quem '
            'nao avancava era a tela.',
      );
      expect(urls.last.queryParameters['limit'], '20');

      // E ACRESCENTOU: as 25 estao na tela, a primeira continua lá, e a 21a
      // finalmente existe. Substituir em vez de acrescentar seria a outra
      // forma de o 21o item nao ser alcancavel.
      expect(nomesNaTela(tester), hasLength(25));
      expect(
        find.text('Entrada 21'),
        findsOneWidget,
        reason: 'REPROVA: a pagina 2 chegou e o 21o item continua fora da '
            'tela.',
      );
      expect(
        find.text('Entrada 1'),
        findsOneWidget,
        reason: 'REPROVA: a pagina 2 SUBSTITUIU a pagina 1 em vez de '
            'continua-la. A pessoa perdeu as vinte primeiras entradas ao '
            'pedir mais.',
      );

      // Fim da lista: o botao sai e entra a frase (paragrafo 11.20).
      expect(find.text(RodapeDaPaginacao.rotuloDeCarregarMais), findsNothing);
      expect(
        find.text('Você viu todos os 25 profissionais desta região.'),
        findsOneWidget,
      );
    });

    testWidgets('trocar o filtro VOLTA para a pagina 1', (tester) async {
      final urls = <Uri>[];
      await abrirPerto(
        tester,
        rede: redeQuePaginaODiretorio(
          vinteECincoEntradas(),
          urls: urls,
          // O recorte por `kind` deixa TRES entradas. Se o filtro for pedido
          // na pagina 2, o servidor responde uma fatia vazia e a tela mostra
          // "Nada com esses filtros" com tres entradas existindo -- que e
          // exatamente o "a lista ficou vazia sem motivo" deste defeito.
          recorte: (pedido) => pedido['kind'] == null
              ? vinteECincoEntradas()
              : vinteECincoEntradas().take(3).toList(),
          filtrosAplicados: (pedido) => pedido['kind'] == null
              ? const <String, String>{'scope': 'all'}
              : <String, String>{'kind': pedido['kind']!},
        ),
      );

      // Primeiro sai da pagina 1, para que manter a pagina seja um defeito
      // possivel. Sem este passo o caso fica verde com o defeito de pe.
      await tocarEmCarregarMais(tester);
      expect(urls.last.queryParameters['page'], '2');

      // A barra ficou 25 cartoes acima da dobra depois do `Carregar mais` --
      // e o controle de recorte subiu para a `AppBar` em 18/10, entao ele esta
      // visivel de todo jeito. O `ensureVisible` fica porque ele e barato e
      // porque o dia em que o controle voltar ao corpo nao pode ser o dia em
      // que este caso para de alcancar o defeito.
      await tester.ensureVisible(find.byIcon(Icons.tune));
      await tester.pumpAndSettle();
      await tester.tap(find.byIcon(Icons.tune));
      await tester.pumpAndSettle();

      // A fronteira da medicao: o que vier DEPOIS deste ponto e o que o toque
      // em `Aplicar` produziu, e nada antes dele conta.
      final antesDeAplicar = urls.length;

      await tester.tap(find.text('Veterinário'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Aplicar'));
      await tester.pumpAndSettle();

      // ---------------------------------------------------------------------
      // ESTE CASO FICOU VERMELHO ATE 18/10/2026, E HOJE ESTA VERDE PORQUE O
      // DEFEITO SAIU -- e o paragrafo anterior, que dizia "este caso fica
      // vermelho", esta aqui embaixo em vez de apagado, porque e a historia
      // que explica a forma deste caso.
      //
      // O QUE ERA MEDIDO quando ele reprovava, com os tres experimentos que
      // separavam a causa:
      //
      //   A) filtrar SEM `Carregar mais` ->
      //      `page=1` | `kind=vet&page=1`                      (correto)
      //   B) `Carregar mais` e DEPOIS filtrar ->
      //      `page=1` | `page=2` | `kind=vet&page=1` | `page=1`
      //      **a quarta chamada saia sem o filtro**, e era ela que ficava
      //      valendo -- `25 resultados · Mais perto` e a lista INTEIRA na tela
      //      de quem acabou de escolher `Veterinário`
      //   C) `Carregar mais`, abrir e FECHAR a folha sem aplicar ->
      //      `page=1` | `page=2`                   (nenhuma chamada a mais)
      //
      // A quarta chamada era o recorte PADRAO, identica a primeira, e o unico
      // lugar que produz recorte padrao e o campo `_recorte = const
      // RecorteDoDiretorio()` de `lista_do_diretorio.dart` -- isto e, um
      // ESTADO NOVO da lista, que ao nascer agenda a propria carga por
      // `didChangeDependencies`. O experimento (C) ja descartava o
      // `TickerMode`: fechar a folha, por si, nao recarregava nada.
      //
      // O QUE MUDOU, medido nesta arvore em 18/10 (base `3f9a57c2`), com o
      // mesmo roteiro de (B): `page=1` | `page=2` | `kind=vet&page=1`. **Tres
      // chamadas, e nao quatro.** O que recriava o estado era a arvore em que
      // a lista morava: ate 18/10 `AbaPerto`, em `abas.dart`, entregava
      // `ListaDoDiretorio` como filha direta da secao, e a mexida das acoes de
      // criar na barra de topo reconstruia esse filho; desde
      // `feat/minhas-indicacoes` (1b8a576b) a lista vive dentro do `TabBarView`
      // de `perto/corpo_do_perto.dart`, que mantem o estado vivo. **O conserto
      // foi colateral de outra frente, e nao deste arquivo** -- motivo de
      // sobra para este caso ficar mais severo, e nao menos.
      //
      // POR QUE A ASSERCAO OLHA TODAS AS CHAMADAS, e nao `urls.last`. Enquanto
      // ela olhava so a ultima, este caso estava a uma chamada de distancia de
      // virar verde falso: bastava a carga padrao chegar ANTES da filtrada em
      // vez de depois. E exatamente a lição que o caso irmao logo abaixo
      // (`voltar para a aba ...`) aprendeu medindo `[page=1, page=2, page=2,
      // page=1]`. Agora o caso afirma o conjunto: **toda** chamada disparada
      // pelo `Aplicar` leva o filtro e pede a pagina 1.
      //
      // PROVA DE QUE ELA AINDA ALCANCA O DEFEITO (18/10): com a regressao
      // reposta a mao em `_aplicarAFolha` -- um `addPostFrameCallback` que
      // zera `_recorte` e recarrega, que e a forma exata da quarta chamada
      // medida em (B) --, este caso REPROVOU com
      // `kind` nulo na 4a chamada. Revertida a mutacao, voltou a passar.
      // ---------------------------------------------------------------------
      final depoisDeAplicar = urls.sublist(antesDeAplicar);
      expect(
        depoisDeAplicar,
        isNotEmpty,
        reason: 'REPROVA: `Aplicar` nao chamou a rota, e o caso perdeu o que '
            'ele existe para medir.',
      );
      for (final (indice, url) in depoisDeAplicar.indexed) {
        expect(
          url.queryParameters['kind'],
          'vet',
          reason: 'REPROVA: a chamada ${indice + 1} de '
              '${depoisDeAplicar.length} disparada pelo `Aplicar` saiu SEM o '
              'filtro (`${url.query}`). A pessoa escolheu `Veterinário`, o '
              'filtro foi para a rota, e o aplicativo desfez sozinho -- o '
              'defeito de "filtrei e nao aconteceu nada", com o agravante de '
              'ter acontecido e sido revertido. Chamadas: '
              '${depoisDeAplicar.map((u) => u.query).toList()}',
        );
        expect(
          url.queryParameters['page'],
          '1',
          reason: 'REPROVA: a chamada ${indice + 1} de '
              '${depoisDeAplicar.length} aplicou o filtro mantendo a pagina 2. '
              'A fatia volta vazia e a tela diz que nada casa com o filtro, '
              'com tres entradas existindo. Este e o defeito que aparece como '
              '"a lista ficou vazia sem motivo". Chamadas: '
              '${depoisDeAplicar.map((u) => u.query).toList()}',
        );
      }

      // E a tela mostra as tres, e nao o vazio filtrado.
      expect(nomesNaTela(tester), hasLength(3));
      expect(find.text(ListaDoDiretorio.tituloDoVazioFiltrado), findsNothing);
      // A lista acumulada da pagina 2 foi DESCARTADA: sobraram tres, e nao
      // vinte e tres.
      expect(
        find.text('Você viu todos os 3 profissionais desta região.'),
        findsOneWidget,
      );
    });

    // **ESTE CASO MUDOU DE AFIRMACAO EM 29/10/2026, por pedido do cliente
    // (BICHUS-316).**
    //
    // Ele nasceu cobrando o CONTRARIO: que voltar para a aba recomecasse da
    // pagina 1. A razao era boa e continua valendo -- `_recorte.pagina` podia
    // estar em 3 por causa do `Carregar mais`, e pedir a pagina 3 como
    // PRIMEIRA chamada devolve uma fatia vazia num recorte pequeno, que e o
    // defeito "a lista ficou vazia sem motivo". O que estava errado era o
    // CONSERTO: recarregar jogava fora as paginas acumuladas e, com a lista
    // encurtando, o deslocamento era grampeado no extent menor. Nas palavras
    // dele: *"a rolagem esta voltando la para cima ... voce consegue fazer
    // voltar exatamente no mesmo registro que eu tinha visto, como se
    // mantivesse a paginacao?"*
    //
    // **A garantia antiga nao foi apagada, ela mudou de lugar.** Quem descarta
    // volta para a pagina 1 -- e `rolagem_preservada_test.dart` cobra isso por
    // gatilho --, e quem NAO descarta nao chama a rota nenhuma, de modo que a
    // pagina 3 nunca sai como primeira chamada. Este caso passou a medir as
    // duas metades: nenhuma chamada na volta, e page=1 em qualquer chamada que
    // saia.
    testWidgets(
        'voltar para a aba PRESERVA as paginas, e nao pede a pagina 3 como primeira',
        (tester) async {
      final urls = <Uri>[];
      await abrirPerto(
        tester,
        rede: redeQuePaginaODiretorio(vinteECincoEntradas(), urls: urls),
      );

      await tocarEmCarregarMais(tester);
      expect(urls.last.queryParameters['page'], '2');

      // Sai da secao e volta. **Volta so pela ABA**: `abrirAComunidade` rola a
      // lista ate o topo para achar o `Tab`, e isso mediria o ajudante.
      final antesDeSair = urls.length;
      await tester.tap(find.widgetWithText(NavigationDestination, 'Loja'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(NavigationDestination, 'Rede'));
      await tester.pumpAndSettle();

      final depoisDeVoltar = urls.sublist(antesDeSair);
      expect(
        depoisDeVoltar,
        isEmpty,
        reason: 'REPROVA: a volta foi a rede. Com as paginas preservadas nao ha '
            'o que buscar, e cada chamada aqui e uma espera que a pessoa paga '
            'em rede ruim. Pedidas: '
            '${depoisDeVoltar.map((u) => u.query).toList()}',
      );
      // **As 25 continuam na tela**, e nao as 20 da pagina 1.
      expect(nomesNaTela(tester), hasLength(25));
      expect(find.text('Entrada 1'), findsOneWidget);
      expect(find.text('Entrada 25'), findsOneWidget);
    });
  });

  // -------------------------------------------------------------------------
  // 10. O que a barra de topo do `Perto` carrega
  //
  // ESTE CASO MUDOU DE AFIRMACAO DUAS VEZES, e as duas foram decisao do
  // cliente. Ele nasceu cobrando que o slot de acao ficasse LIVRE, porque os
  // tres controles de listagem moravam no corpo. Em 17/10 o `Filtros` subiu
  // para a barra por pedido dele; em 18/10 a porta de INDICAR subiu tambem
  // ("os itens de criacao ... poderia ser icones na barra superior"). O lado
  // direito passou a ter DUAS acoes, e o 11.23.1 -- que da uma -- foi
  // atravessado de propria vontade e esta dito em `casca_com_abas.dart`.
  //
  // O caso nao foi apagado: ele passou a medir o ARRANJO, que e o que pode
  // quebrar agora. Duas coisas estragam esta barra, e nenhuma delas e "ter
  // acao": uma terceira acao, que nao cabe com o titulo, e a BUSCA ou os
  // controles de listagem subindo junto -- o cliente pediu a busca em largura
  // total NO CORPO, e esta rodada nao mexeu nisso.
  // -------------------------------------------------------------------------
  testWidgets(
      'a `AppBar` da aba `Comunidade` tem SO o sino, e a foto no `leading`',
      (tester) async {
    await abrirPerto(
      tester,
      rede: redeDoDiretorio(
        paginaDoContrato(
          <Map<String, dynamic>>[entradaDoContrato()],
          distanciaDisponivel: true,
        ),
      ),
    );

    // ========================================================================
    // DUAS -> TRES -> UMA, em tres dias, e as tres mudancas sao DELE
    // ========================================================================
    //
    // 18/10: a porta de INDICAR subiu para a barra. Eram DUAS acoes.
    // 19/10, manha: a foto da conta entrou no lado direito (TRES), e logo
    //        depois `criar` desceu para o corpo como acao flutuante
    //        (*"O botao criar sai da barra"*) e o sino entrou -- sino + foto.
    // 19/10, tarde: a foto foi para o slot do hamburguer (*"colocar o icone
    //        do usuario no lugar do menu, do lado esquerdo da pagina e o icone
    //        de notificacao vai ficar na barra principal do lado direito de
    //        todas as paginas"*). Sobrou UMA acao: o sino.
    //
    // **O teto continua sendo um teto, e ele ficou MAIS folgado.** Com foto 48
    // a esquerda e sino 48 a direita, o titulo recebe **224,00 dp** em 320 dp
    // a 200% -- medido em `gaveta_com_submenus_test.dart`. A conta antiga
    // (hamburguer 64 + indicar 64 + `Filtros` 64 + foto 48 = 240, sobrando
    // 48,00 dp de titulo) nao existe mais: cada controle que voltar para a
    // barra custa 48 ou 64 daqueles 224.
    final barra = tester.widget<AppBar>(find.byType(AppBar));
    expect(
      (barra.actions ?? const <Widget>[]).map((a) => a.runtimeType).toList(),
      <Type>[SinoDeNotificacoes],
      reason: 'REPROVA: o lado direito da barra nao e exatamente um '
          '`SinoDeNotificacoes`. A porta de indicar e a acao FLUTUANTE desta '
          'aba desde 19/10, o acesso a folha de filtro voltou para o topo do '
          'corpo, e a foto foi para o `leading`. Cada controle que volta para '
          'ca custa 48 ou 64 dp dos 216,00 do titulo.',
    );
    expect(
      barra.leading,
      isA<AvatarDaConta>(),
      reason: 'REPROVA: a foto da conta nao esta no slot da ESQUERDA. Ela '
          'assumiu o lugar do hamburguer em 19/10, e a ausencia dela a direita '
          'nao e a entrega -- a entrega e ela do outro lado.',
    );
    // **56 E NAO 48 DESDE 20/10/2026**: o slot e o alvo de 48 mais os 8 dp de
    // respiro que o cliente pediu entre a foto e o titulo (*"o icone do perfil
    // do usuario ficou muito perto do titulo da barra, de uma margem do
    // nome"*). O ALVO continua 48 -- ver `AvatarDaConta.chaveDoAlvo`.
    expect(
      barra.leadingWidth,
      AvatarDaConta.larguraNoLeading,
      reason: 'REPROVA: a reserva do `leading` deixou de ser '
          '${AvatarDaConta.larguraNoLeading} dp. O hamburguer tinha piso de 64 '
          '(11.23.1), a foto tem 48 (SC 2.5.8) e desde 20/10 ela carrega 8 dp '
          'de respiro ate o titulo.',
    );

    expect(
      find.descendant(
        of: find.byType(AppBar),
        matching: find.byType(TextField),
      ),
      findsNothing,
      reason: 'REPROVA: a busca subiu para a barra de topo. O campo mora no '
          'corpo, na primeira linha, e desde 19/10 o gatilho de filtro esta a '
          'DIREITA dele -- na mesma linha, no corpo.',
    );
  });
}
