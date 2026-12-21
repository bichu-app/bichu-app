// Contraste recalculado sobre o JSON: os pares do paragrafo 7, os do visual
// do app e os do painel, medidos direto de design/tokens.json e nao de uma
// copia.
//
// Passaram de 124 a 143 em 19/12/2026 com o visual do backoffice aprovado
// pelo cliente naquele dia: o painel passou a PINTAR as cores do grupo
// `painel` de tokens.json, e cor pintada sem par na lista e cor que nenhum
// portao mede. Sao 19 pares, so no tema claro (o painel e so claro): 15 de
// texto com piso de 4.5 (AA, o que o handoff pede), a borda de campo com 3.0 e
// tres contornos decorativos isentos. Nenhum entra com piso de 7.0, entao os
// cobrados em 7:1 continuam 60. Nenhum par antigo mudou.
//
// Passaram de 92 a 124 em 17/12/2026 com o visual do app aprovado pelo
// cliente naquele dia: o app passou a PINTAR cores que nao sao papeis do
// paragrafo 7 (a pagina, o papel, o fundo suave, a linha quente, a barra de
// topo carmim e o snackbar, todas do grupo `app` de tokens.json), e cor
// pintada sem par na lista e cor que nenhum portao mede. Sao 16 pares por
// tema; 11 de cada tema sao texto sobre superficie e entram com piso de 7.0,
// entao os cobrados em 7:1 passaram de 38 a 60. Nenhum par antigo mudou.
//
// Passaram a 86 em 21/09/2026 com o conjunto `Icone de pet` (BICHUS-144): duas
// tintas e so duas -- `text-secondary` no estado padrao e `primary` no
// selecionado -- medidas contra surface, surface-alt, surface-sunken e
// primary-container nos dois temas. Os 16 entram com piso de 3:1 (SC 1.4.11,
// objeto grafico), entao a conta dos pares cobrados em 7:1 continua 38.
//
// Eram 58 na paleta ambar. Passaram a 70 com a identidade Framboesa: quatro
// papeis novos (community-fill, on-community-fill, accent-fill,
// on-accent-fill), a framboesa medida como tinta nas tres superficies claras e
// nas tres escuras, e o anel de foco medido sobre os TRES preenchimentos de
// marca em vez de um so.
//
// E o item 3 da trava B (paragrafo 18.2.2). A lista de pares vive em
// design/contrast-pairs.json, nao no codigo daqui, para que mudar um par seja
// mudar um dado e nao editar um verificador.
//
// Duas regras, e a segunda e a que pega o caso real:
//   1. par com veredito `passa` precisa ficar acima do piso;
//   2. a razao calculada precisa bater com a publicada no paragrafo 7. Um
//      token alterado sem a tabela ser regerada continua passando no piso e
//      nenhuma ferramenta de contraste reclamaria; e por essa fresta que o
//      documento e o produto se afastam sem alarme.

import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'tokens.dart';
import 'verificador.dart';

void main() {
  late TokensBichu tokens;
  late Map<String, dynamic> pares;

  setUpAll(() {
    tokens = TokensBichu.doDisco();
    final arquivo = File('${diretorioDesign().path}/contrast-pairs.json');
    if (!arquivo.existsSync()) {
      throw StateError(
        'REPROVA: ${arquivo.path} nao existe. Sem a lista de pares o portao de '
        'contraste fica verde sem olhar para nada, que e a confianca falsa que '
        'ele existe para impedir.',
      );
    }
    pares = jsonDecode(arquivo.readAsStringSync()) as Map<String, dynamic>;
  });

  test('a lista tem os 143 pares: paragrafo 7, app e painel', () {
    expect(
      (pares['pares'] as List).length,
      143,
      reason:
          'o paragrafo 7 mede 92 pares, o visual do app mais 32 e o do painel '
          'mais 19. Se o numero '
          'mudou, a tabela do '
          'documento e este arquivo sairam de sincronia, e o portao passa a '
          'cobrir menos do que anuncia.',
    );
  });

  test('todos os pares fecham contra tokens.json', () {
    final resultados = verificarPares(tokens, pares);
    final reprovados = resultados.where((r) => !r.aprovado).toList();

    expect(
      reprovados,
      isEmpty,
      reason:
          'pares fora de conformidade:\n'
          '${reprovados.map((r) => '  - $r').join('\n')}',
    );

    // A reprovacao nomeada de sempre: o anel de foco sobre o preenchimento de
    // acao no escuro, isento por nao-adjacencia. Se ela deixar de estar
    // marcada como isenta, ou o anel perdeu o afastamento de 2px ou alguem
    // apagou a justificativa. O valor caiu de 1.18 (anel ambar sobre ambar)
    // para 1.15 (anel framboesa-claro sobre manteiga) com a identidade nova.
    final anel = resultados.firstWhere(
      (r) => r.id == 'escuro/anel-sobre-action-fill',
    );
    expect(anel.veredito, 'isento');
    expect(anel.calculado, closeTo(1.15, 0.005));

    // A isencao por nao-adjacencia deixou de ser UMA e passou a ser TRES, e o
    // numero fica exato aqui de proposito. A identidade nova tem tres
    // preenchimentos de marca (Manteiga, Verde suave, Goiaba suave) com o
    // mesmo valor nos dois temas, enquanto a tinta da marca clareia no escuro:
    // o anel claro sobre preenchimento claro da 1.15, 1.24 e 1.05. Um limite
    // "pelo menos uma" deixaria uma quarta isencao entrar sem diff visivel.
    final naoAdjacentes = (pares['pares'] as List)
        .cast<Map<String, dynamic>>()
        .where(
          (p) =>
              p['veredito'] == 'isento' &&
              (p['isencao'] as Map<String, dynamic>?)?['motivo']
                      ?.toString()
                      .startsWith('NAO-ADJACENCIA') ==
                  true,
        )
        .map((p) => p['id'])
        .toList();
    expect(
      naoAdjacentes,
      unorderedEquals(<String>[
        'escuro/anel-sobre-action-fill',
        'escuro/anel-sobre-community-fill',
        'escuro/anel-sobre-accent-fill',
      ]),
      reason:
          'a lista de isencoes por nao-adjacencia mudou. Ou o anel de foco '
          'perdeu o afastamento de 2px, ou um preenchimento de marca novo '
          'entrou sem ser medido.',
    );
  });

  test('o piso critico de 7.0 cobre as superficies criticas', () {
    final lista = (pares['pares'] as List).cast<Map<String, dynamic>>();
    final criticos = lista.where((p) => (p['piso'] as num) >= 7.0);
    // 19 no claro e 19 no escuro do paragrafo 7, e mais 11 no claro e 11 no
    // escuro do app (17/12/2026). O numero e exato de proposito: um limite
    // "pelo menos N" deixa passar a troca silenciosa de um piso de 7.0 por 4.5
    // desde que outro par entre no lugar, e e assim que um piso AAA some par a
    // par sem nenhuma linha de diff chamar atencao.
    expect(
      criticos.length,
      60,
      reason:
          'o numero de pares cobrados em 7:1 mudou. Ou uma superficie '
          'critica saiu da lista, ou um piso foi afrouxado (paragrafo 6.5).',
    );
  });

  test('preenchimento de marca nao aparece como FRENTE em par nenhum', () {
    // Trava A vista do outro lado: se alguem acrescentar um par com um dos
    // preenchimentos de marca na FRENTE, e porque passou a existir texto
    // Manteiga, Verde suave ou Goiaba suave no sistema, e o documento diz que
    // isso e estrutural, nao um valor a ajustar.
    //
    // A lista NAO esta escrita aqui: sai de $extensions.bichu.nunca-texto em
    // design/tokens.json, que e o mesmo contrato que o gerador Dart precisa
    // cobrir com nome feio. Duas copias da mesma lista divergem; uma nao.
    final declarados =
        (tokens.raiz[r'$extensions']
                as Map<String, dynamic>)['bichu.nunca-texto']
            as Map<String, dynamic>;
    final papeis = declarados.keys.where((k) => !k.startsWith(r'$')).toSet();

    expect(
      papeis,
      unorderedEquals(<String>[
        'action-fill',
        'action-fill-pressed',
        'community-fill',
        'accent-fill',
      ]),
      reason:
          'a declaracao de papeis que nunca podem ser texto mudou em '
          'design/tokens.json. Ela e o contrato do nome feio no Dart '
          '(paragrafo 18.2.1): mexer nela sem mexer no gerador deixa uma cor '
          'de 1.6:1 disponivel com nome bonito.',
    );

    // Toda cor declarada precisa mesmo estar abaixo de 3:1 contra a superficie
    // CLARA, que e onde a medicao sustenta a proibicao (1.43 a 2.20:1). Papel
    // que entra nesta lista sendo legivel e ruido, e ruido em lista de
    // proibicao e como uma proibicao inteira deixa de ser levada a serio.
    //
    // No tema escuro estas mesmas cores sao legiveis sobre bark.900 (7.8 a
    // 12:1) e a proibicao continua valendo por DOUTRINA, nao por medicao:
    // preenchimento que vira texto so no escuro e um sistema com duas regras,
    // e a cor e a mesma da marca nos dois temas. Cobrar o limite de 3:1
    // tambem la faria este teste reprovar por um motivo falso. Quem cobre o
    // escuro e a ultima verificacao deste teste, que varre os dois temas.
    for (final papel in papeis) {
      final r = razaoWcag(
        tokens.cor('cor.claro.$papel'),
        tokens.cor('cor.claro.surface'),
      );
      expect(
        r,
        lessThan(3.0),
        reason:
            '"$papel" esta declarado como nunca-texto e mede '
            '${r.toStringAsFixed(2)}:1 sobre a superficie clara. Ou a cor '
            'mudou, ou o papel nao deveria estar na lista.',
      );
    }

    // Comparar o ultimo segmento do caminho, e nao procurar a substring:
    // `on-community-fill` CONTEM `community-fill`, e a versao por substring
    // acusaria justamente o par correto (tinta escura sobre o verde) como se
    // fosse o erro. Achado de busca aponta um lugar, nao um defeito.
    final lista = (pares['pares'] as List).cast<Map<String, dynamic>>();
    final comPreenchimentoNaFrente = lista
        .where((p) {
          final ref = (p['frente'] as String).replaceAll(RegExp(r'[{}]'), '');
          return papeis.contains(ref.split('.').last);
        })
        .map((p) => p['id'])
        .toList();
    expect(
      comPreenchimentoNaFrente,
      isEmpty,
      reason:
          'preenchimento de marca aparece como cor de FRENTE em: '
          '$comPreenchimentoNaFrente. Manteiga, Verde suave e Goiaba suave '
          'sao so preenchimento (paragrafo 6.3). Par de texto assim nao e um '
          'valor a ajustar: e o erro que a trava A existe para impedir.',
    );
  });
  test('tinta de alerta proibida nao aparece como FRENTE em par nenhum', () {
    // O MESMO MECANISMO do teste acima, para a TERCEIRA categoria de
    // preenchimento -- e ela existe porque passou pelas duas redes que ja
    // havia.
    //
    // Em 04/11/2026 o coracao de "curtido" do Mural pintava `urgency` sobre
    // `surface`: 1.62:1 no tema escuro, contra o piso de 3.0 do SC 1.4.11 para
    // icone. Nenhum portao alcancava:
    //
    //   - `nunca-texto` nao o cobre, e o teste acima explica por que: ele
    //     exige que o papel meca MENOS de 3:1 sobre a superficie CLARA, e
    //     `urgency` mede 6.99:1 la. Ele e ilegivel num tema SO;
    //   - a lista de pares nao o cobria porque `urgency` nao aparecia como
    //     frente em par nenhum, e lista a mao nao reprova o par que ninguem
    //     escreveu. A AUSENCIA era a fresta, e e ela que este teste fecha:
    //     daqui em diante a ausencia e COBRADA.
    //
    // Por que nao basta o portao de widget real: ele mede o que esta montado,
    // e as ~98 telas de `app/lib/telas` nao estao (BICHUS-322). Este teste nao
    // depende de montagem nenhuma -- ele proibe o par na TABELA, que e a fonte
    // de onde o desenho sai.
    final declarados = pares[r'$nunca_frente'] as Map<String, dynamic>?;
    expect(
      declarados,
      isNotNull,
      reason:
          r'REPROVA: $nunca_frente desapareceu de design/contrast-pairs.json. '
          'Sem a declaracao este teste nao tem o que cobrar e vira verde por '
          'nao estar olhando -- que e exatamente como o defeito de 04/11/2026 '
          'chegou ao cliente.',
    );

    final papeis = (declarados!['papeis'] as Map<String, dynamic>).keys.toSet();
    expect(
      papeis,
      unorderedEquals(<String>['urgency', 'urgency-container']),
      reason:
          'a lista de tintas proibidas como frente mudou. Ela nao e um detalhe '
          'de implementacao: cada papel ali e um preenchimento que tem tinta '
          'propria (`on-urgency`), e tirar um de lista libera a cor de 1.62:1 '
          'de volta.',
    );

    // CONTROLE POSITIVO DA MEDICAO, antes de a proibicao valer: todo papel
    // declarado precisa MESMO ser ilegivel sobre a superficie de ALGUM tema.
    // Papel que passa nos dois temas nao pertence a esta lista, e proibicao
    // com papel legitimo dentro e proibicao que a proxima pessoa contorna com
    // razao. O limite e por tema de proposito -- e justamente ser legivel em
    // UM tema que define esta categoria.
    for (final papel in papeis) {
      final claro = razaoWcag(
        tokens.cor('cor.claro.$papel'),
        tokens.cor('cor.claro.surface'),
      );
      final escuro = razaoWcag(
        tokens.cor('cor.escuro.$papel'),
        tokens.cor('cor.escuro.surface'),
      );
      expect(
        claro < 3.0 || escuro < 3.0,
        isTrue,
        reason:
            '"$papel" esta declarado como nunca-frente e mede '
            '${claro.toStringAsFixed(2)}:1 no claro e '
            '${escuro.toStringAsFixed(2)}:1 no escuro, acima de 3:1 nos DOIS. '
            'Ou a cor mudou, ou o papel nao deveria estar nesta lista.',
      );
    }

    // E O CASAMENTO E PELO ULTIMO SEGMENTO, nunca por substring: `on-urgency`
    // CONTEM `urgency`, e a versao por substring acusaria `banner-perdido` e
    // `selo-perdido` -- os dois pares CORRETOS, em que a tinta cai sobre o
    // preenchimento a que ela pertence. Esse erro ja foi cometido uma vez no
    // teste acima e a licao esta escrita la.
    final lista = (pares['pares'] as List).cast<Map<String, dynamic>>();
    final comAlertaNaFrente = lista
        .where((p) {
          final ref = (p['frente'] as String).replaceAll(RegExp(r'[{}]'), '');
          return papeis.contains(ref.split('.').last);
        })
        .map((p) => p['id'])
        .toList();
    expect(
      comAlertaNaFrente,
      isEmpty,
      reason:
          'tinta de alerta aparece como cor de FRENTE em: $comAlertaNaFrente. '
          '`urgency` e `urgency-container` sao PREENCHIMENTO: a tinta deles e '
          '`on-urgency` e `on-urgency-container`, e ela vale SOBRE eles. Par '
          'assim nao e um valor a ajustar -- e o defeito de 04/11/2026 '
          'voltando.',
    );

    // CONTROLE NEGATIVO DO PROPRIO FILTRO: ele tem de casar quando o par
    // proibido existe. Sem isto um erro de caminho ou de chave deixaria
    // `comAlertaNaFrente` vazio para sempre, e a lista vazia acima seria
    // cegueira em vez de conformidade -- o modo de falha mais provavel deste
    // teste, e o mais silencioso.
    final plantado = <Map<String, dynamic>>[
      ...lista,
      <String, dynamic>{
        'id': 'controle/par-plantado',
        'frente': '{cor.escuro.urgency}',
        'fundo': '{cor.escuro.surface}',
      },
    ];
    final pegou = plantado
        .where((p) {
          final ref = (p['frente'] as String).replaceAll(RegExp(r'[{}]'), '');
          return papeis.contains(ref.split('.').last);
        })
        .map((p) => p['id'])
        .toList();
    expect(
      pegou,
      <String>['controle/par-plantado'],
      reason:
          'REPROVA: o filtro nao pegou um par proibido PLANTADO. Ele esta '
          'olhando para o lugar errado, e a lista vazia do cheque acima nao '
          'significa nada.',
    );

    // E O CONTRARIO TAMBEM: a tinta que PERTENCE ao preenchimento continua
    // sendo medida sobre ele. Se estes dois pares sairem da tabela, a
    // proibicao acima passa a ser a unica coisa dita sobre `urgency` e o
    // banner de pet perdido fica sem medicao nenhuma.
    final ids = lista.map((p) => p['id']).toSet();
    expect(
      ids,
      containsAll(<String>[
        'claro/banner-perdido',
        'escuro/banner-perdido',
        'claro/selo-perdido',
        'escuro/selo-perdido',
      ]),
      reason:
          'os pares em que `urgency` e FUNDO sairam da tabela. A proibicao de '
          'frente nao substitui a medicao do uso correto.',
    );
  });
}
