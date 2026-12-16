// O CARTAO DA LISTA DE `PERTO` MOSTRA TODAS AS ATIVIDADES DA ENTRADA.
//
// Reclamacao do cliente em 16/12/2026: na listagem aparece so `Clínica`, ou so
// o primeiro item que ele escolheu, em vez de todas as especialidades.
//
// ---------------------------------------------------------------------------
// O DEFEITO, MEDIDO ANTES DE MEXER
// ---------------------------------------------------------------------------
// `EntradaDoDiretorio.doJson` lia `json['kind']`, NO SINGULAR, que o proprio
// contrato define como *"a PRIMEIRA atividade de `kinds`, e ele existe para
// compatibilidade"*. O array inteiro so era lido pelo DETALHE
// (`DetalheDoLocal._atividadesDoJson`), e e por isso que a pagina do local
// sempre mostrou todas as etiquetas e o cartao da lista nunca mostrou.
//
// **O servidor nunca teve culpa**: `kinds` e `required` em
// `DirectoryEntrySummary` e a consulta da listagem ja o seleciona
// (`EntradaPublica` em `entrada-do-diretorio.ts` publica os dois campos).
//
// ---------------------------------------------------------------------------
// O QUE CADA GRUPO PRECISA REPROVAR
// ---------------------------------------------------------------------------
//  1. `ISCA`: em `modelos_diretorio.dart`, troque `atividadesDoJson(json)` de
//     volta por `AtividadeDoDiretorio.porCodigo(json['kind'])` numa lista de um
//     item so. O caso das tres atividades reprova dizendo que `Banho e tosa`
//     nao esta no cartao.
//  2. `SERVIDOR ANTIGO`: em `atividadesDoJson`, apague a queda para `kind`
//     (devolva lista vazia quando `kinds` nao for `List`). O caso reprova: a
//     massa sem `kinds` para de desenhar segmento nenhum. **Este grupo e o que
//     impede a correcao de quebrar quem esta em campo.**
//  3. `TETO`: em `lista_do_diretorio.dart`, troque
//     `atividadesEscritasNoCartao` para 10. O caso do `+7` reprova. Apague o
//     embrulho de `Semantics`, e o caso do leitor de tela reprova.
//
// **Por que o teto e medido por TEXTO e nao por altura.** Dez rotulos no lugar
// de tres mudam a altura do cartao, e medir altura exigiria uma linha de base
// de dp que esta maquina (macOS) e a esteira (Linux) nao rasterizam igual. O
// que o cliente ve e QUAIS nomes estao escritos, e e isso que estes casos
// afirmam.

import 'package:bichu/api/modelos_diretorio.dart';
import 'package:flutter/widgets.dart' show Size;
import 'package:bichu/telas/perto/lista_do_diretorio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'perto_com_dados_test.dart'
    show abrirPerto, entradaDoContrato, paginaDoContrato, redeDoDiretorio;

/// A janela de um celular de verdade (390 dp), e nao os 800 dp do padrao.
///
/// A 800 dp a coluna de texto do cartao tem 668 dp e os tres rotulos cabem com
/// folga de sobra -- o que torna a escolha do teto indistinguivel de nao haver
/// teto nenhum.
void _telaDeCelular(WidgetTester tester) {
  tester.view.physicalSize = const Size(390 * 3, 2400 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

/// A listagem com UMA entrada, do jeito que o contrato a declara.
Map<String, dynamic> _listagemCom({
  List<String>? kinds,
  String kind = 'clinic',
}) {
  return paginaDoContrato(
    <Map<String, dynamic>>[
      entradaDoContrato(
        displayName: 'Clínica Santa Bárbara',
        kind: kind,
        kinds: kinds,
      ),
    ],
    distanciaDisponivel: true,
  );
}

void main() {
  // ==========================================================================
  // 1. A LEITURA: `kinds` vira a lista, e `kind` continua servindo de queda
  // ==========================================================================
  group('ISCA: o modelo da LISTAGEM le o array `kinds`', () {
    test('as tres atividades do servidor viram as tres do modelo, NA ORDEM',
        () {
      final entrada = EntradaDoDiretorio.doJson(<String, dynamic>{
        'slug': 'clinica-santa-barbara',
        'kind': 'clinic',
        'kinds': <String>['clinic', 'groomer', 'store'],
        'display_name': 'Clínica Santa Bárbara',
        'verification': <String, dynamic>{
          'level': 'none',
          'evidence_kinds': <String>[],
        },
      });

      expect(
        entrada.atividades.map((a) => a.codigo).toList(),
        <String>['clinic', 'groomer', 'store'],
        reason: 'REPROVA: o modelo da listagem nao leu `kinds`. Lendo `kind`, '
            'que o contrato define como a PRIMEIRA atividade, a lista sai com '
            'um item so e o cartao escreve `Clínica` para uma clinica que '
            'tambem faz banho e tosa -- a reclamacao de 16/12/2026.\n'
            'A ORDEM faz parte da afirmacao: ela e a do servidor, e ordenar '
            'aqui mostraria uma ordem que ninguem escolheu.',
      );
    });

    test('a atividade PRINCIPAL e a primeira do array, e nao um campo a parte',
        () {
      final entrada = EntradaDoDiretorio.doJson(<String, dynamic>{
        'slug': 'banho-do-tobias',
        // `kind` DISCORDANDO do primeiro item de `kinds` de proposito: e assim
        // que se ve de qual dos dois a atividade principal sai.
        'kind': 'vet',
        'kinds': <String>['groomer', 'sitter'],
        'display_name': 'Banho do Tobias',
        'verification': <String, dynamic>{
          'level': 'none',
          'evidence_kinds': <String>[],
        },
      });

      expect(
        entrada.atividade,
        AtividadeDoDiretorio.groomer,
        reason: 'REPROVA: a atividade principal nao veio do array. Guardada '
            'num campo proprio ela e um SEGUNDO lugar para a mesma verdade, e '
            'e assim que o glifo do cartao e as etiquetas da pagina passam a '
            'discordar.',
      );
    });

    test('SERVIDOR ANTIGO: sem `kinds`, `kind` ainda vira uma atividade', () {
      final entrada = EntradaDoDiretorio.doJson(<String, dynamic>{
        'slug': 'clinica-santa-barbara',
        'kind': 'clinic',
        'display_name': 'Clínica Santa Bárbara',
        'verification': <String, dynamic>{
          'level': 'none',
          'evidence_kinds': <String>[],
        },
      });

      expect(
        entrada.atividades.map((a) => a.codigo).toList(),
        <String>['clinic'],
        reason: 'REPROVA: a queda para `kind` sumiu. Contra um servidor que '
            'ainda nao publica `kinds` (o campo entrou em 21/10/2026) o cartao '
            'passaria a desenhar o nome SEM segmento nenhum -- a correcao '
            'teria trocado um defeito por um pior.',
      );
    });

    test('atividade que esta versao do app nao conhece e DESCARTADA, e o '
        'resto continua', () {
      final entrada = EntradaDoDiretorio.doJson(<String, dynamic>{
        'slug': 'futuro',
        'kind': 'clinic',
        'kinds': <String>['clinic', 'acupunturista', 'groomer'],
        'display_name': 'Clínica do Futuro',
        'verification': <String, dynamic>{
          'level': 'none',
          'evidence_kinds': <String>[],
        },
      });

      expect(
        entrada.atividades.map((a) => a.codigo).toList(),
        <String>['clinic', 'groomer'],
        reason: 'REPROVA: um valor novo no vocabulario do servidor derrubou a '
            'leitura inteira, ou virou etiqueta vazia. O APK em campo precisa '
            'sobreviver a um valor que ele nao conhece.',
      );
    });
  });

  // ==========================================================================
  // 2. O CARTAO: o que o cliente LE na lista
  // ==========================================================================
  group('ISCA: o cartao da lista ESCREVE todas as atividades', () {
    testWidgets('as tres atividades aparecem no cartao, e nao so a primeira',
        (tester) async {
      _telaDeCelular(tester);
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          _listagemCom(kinds: const <String>['clinic', 'groomer', 'store']),
        ),
      );

      final cartao = find.byType(CartaoDoDiretorio);
      expect(
        cartao,
        findsOneWidget,
        reason: 'REPROVA POR VAZIO: sem o cartao na arvore nao ha texto para '
            'medir, e todo `expect` abaixo passaria sem olhar nada.',
      );

      // O ESPERADO ESTA ESCRITO POR EXTENSO, com acento e com o separador que
      // o cartao usa. Montado por `AtividadeDoDiretorio.clinic.rotulo` ele
      // compararia a constante com ela mesma e aprovaria a troca dos dois
      // lados de uma vez.
      expect(
        find.descendant(
          of: cartao,
          matching: find.text('Clínica · Banho e tosa · Loja'),
        ),
        findsOneWidget,
        reason: 'REPROVA: o cartao nao escreveu as tres atividades. Esta e a '
            'reclamacao de 16/12/2026 nas palavras do cliente: *"aparece so '
            'Clínica, ou so o primeiro item que foi selecionado, em vez de '
            'todas as especialidades"*.',
      );
    });

    testWidgets('SERVIDOR ANTIGO: so `kind` continua escrevendo o segmento',
        (tester) async {
      _telaDeCelular(tester);
      // A massa padrao de `entradaDoContrato` **nao emite `kinds`**, e e por
      // isso que ela serve a este caso crua.
      await abrirPerto(tester, rede: redeDoDiretorio(_listagemCom()));

      expect(
        find.descendant(
          of: find.byType(CartaoDoDiretorio),
          matching: find.text('Clínica'),
        ),
        findsOneWidget,
        reason: 'REPROVA: contra um servidor que so manda `kind` o cartao '
            'ficou sem segmento. Uma atividade so tem de sair PELADA, sem '
            'separador orfao e sem `+0`.',
      );
    });

    testWidgets('TETO: as dez do contrato viram tres escritas e um `+7`',
        (tester) async {
      _telaDeCelular(tester);
      // **Descartado NO CORPO e nao por `addTearDown`**: a verificacao de
      // handles vivos do `flutter_test` roda ANTES dos tear-downs, e um
      // `addTearDown(handle.dispose)` reprova o caso com "A SemanticsHandle was
      // active at the end of the test" depois de todas as afirmacoes dele
      // passarem. Medido nesta maquina hoje.
      final handle = tester.ensureSemantics();

      // AS DEZ, que e o teto de `ProfessionalKinds` (29/10/2026). Escritas uma
      // a uma, na ordem do enum, porque e o teto do CONTRATO que o cartao tem
      // de aguentar e nao um numero qualquer.
      await abrirPerto(
        tester,
        rede: redeDoDiretorio(
          _listagemCom(
            kinds: const <String>[
              'vet',
              'groomer',
              'walker',
              'sitter',
              'trainer',
              'clinic',
              'hospital',
              'store',
              'boarding',
              'daycare',
            ],
            kind: 'vet',
          ),
        ),
      );

      final cartao = find.byType(CartaoDoDiretorio);
      expect(cartao, findsOneWidget);

      expect(
        find.descendant(
          of: cartao,
          matching: find.text('Veterinário · Banho e tosa · Dog Walker +7'),
        ),
        findsOneWidget,
        reason: 'REPROVA: o cartao nao resumiu as dez atividades. Dez rotulos '
            'numa linha unica de 258 dp empurram o bairro, a nota e o `Ligar` '
            'tela abaixo, com um cartao por entrada numa pagina de ate 20 -- e '
            'o cliente veria uma lista que nao cabe em vez de uma lista '
            'completa. Quem mostra TODAS e a pagina do local.',
      );

      // O `+7` NAO SE LE EM VOZ ALTA. O que faz alguem decidir se o local
      // serve e o NOME da atividade, e o leitor de tela precisa ouvir os dez.
      //
      // **Por `RegExp` e nao por igualdade, e o motivo e o `MergeSemantics`**:
      // o cartao inteiro e UM no de semantica (ele e um alvo de toque so), e o
      // rotulo desse no tem o nome do local, o bairro e a nota grudados junto.
      // Comparar por igualdade cobraria todos eles de uma vez e reprovaria na
      // proxima mudanca de qualquer outra linha do cartao.
      expect(
        find.bySemanticsLabel(
          RegExp(
            'Veterinário, Banho e tosa, Dog Walker, Pet Sitter, Adestrador, '
            'Clínica, Hospital, Loja, Hospedagem, Creche',
          ),
        ),
        findsOneWidget,
        reason: 'REPROVA: quem usa leitor de tela ouve `mais 7` e nao fica '
            'sabendo de nenhuma das sete. O resumo e do ESPACO da tela, e a '
            'tela do leitor nao tem esse limite.',
      );

      handle.dispose();
    });
  });
}
