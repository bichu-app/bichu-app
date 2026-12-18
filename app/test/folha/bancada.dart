// A BANCADA DAS PRANCHAS DE COMPONENTES (17/12/2026).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`.
//
// Uma PRANCHA e uma imagem com uma coluna de pecas. Cada linha tem, a
// esquerda, o nome do componente e o estado, e a direita o componente REAL de
// `app/lib`, pintado num palco de 390 dp (a largura do celular) sobre a cor de
// fundo que as telas usam. O rotulo fica ao lado e fora do palco: nada do que
// a bancada escreve entra na largura que o componente recebe.
//
// A bancada nao desenha componente nenhum. Ela so empilha, rotula e mede.

import 'package:bichu/theme/bichu_colors.dart';
import 'package:bichu/theme/bichu_tokens.g.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';

import 'apoio_de_previa.dart';
import 'direcao.dart';

/// A largura da calha de rotulos, a esquerda do palco.
const double larguraDaCalha = 230;

/// A largura da prancha inteira.
const double larguraDaPrancha = larguraDaCalha + larguraDoCelular;

/// O teto de altura de uma prancha. Acima disso a imagem deixa de ser legivel
/// numa tela e passa do teto de textura do motor na densidade 2.
const double tetoDeAlturaDaPrancha = 6000;

/// As cores da BANCADA (rotulo, calha, fio). Nao sao tokens do produto, e de
/// proposito: a calha tem de se distinguir do palco em qualquer direcao.
const Color _tintaDoRotulo = Color(0xFF1C1B19);
const Color _tintaDoEstado = Color(0xFF4B4944);
const Color _tintaDaNota = Color(0xFF67655D);
const Color _fundoDaCalha = Color(0xFFFFFFFF);
const Color _fioDaBancada = Color(0xFFD0CEC6);
const Color _fundoDoTitulo = Color(0xFF1C1B19);

/// Uma peca: um componente num estado.
class Peca {
  const Peca({
    required this.nome,
    required this.estado,
    required this.filho,
    this.nota,
    this.sangra = false,
    this.solta = false,
    this.altura,
    this.chave,
  });

  /// O nome do componente, como esta no codigo.
  final String nome;

  /// O estado pintado.
  final String estado;

  /// O que explica a peca: arquivo de origem, medida, ressalva.
  final String? nota;

  /// O componente real.
  final WidgetBuilder filho;

  /// Verdadeiro quando o componente ocupa a largura inteira do celular (barra
  /// de topo, barra de baixo, barra de acao). Falso, ele recebe a margem
  /// lateral de 16 dp que as telas dao ao conteudo.
  final bool sangra;

  /// Falso (o padrao), o componente recebe a largura JUSTA do palco, que e o
  /// que um filho de `ListView` ou de coluna esticada recebe numa tela.
  /// Verdadeiro, ele fica do tamanho que pede (selo, botao flutuante, QR):
  /// esticar uma peca dessas seria pintar o que nenhuma tela pinta.
  final bool solta;

  /// Altura fixa, para o componente que so tem tamanho dentro de uma tela.
  final double? altura;

  /// Chave do palco da peca, para o gerador achar o componente e por foco.
  final Key? chave;
}

/// Um grupo de pecas com um titulo.
class Grupo {
  const Grupo(this.titulo, this.pecas);

  final String titulo;
  final List<Peca> pecas;
}

/// Uma prancha: um arquivo PNG.
class Prancha {
  const Prancha({
    required this.arquivo,
    required this.titulo,
    required this.grupos,
    this.subtitulo,
    this.aposMontar,
  });

  final String arquivo;
  final String titulo;
  final String? subtitulo;
  final List<Grupo> grupos;

  /// Roda depois da primeira montagem e antes da captura: por foco, marcar.
  final Future<void> Function(WidgetTester tester)? aposMontar;

  int get quantasPecas =>
      grupos.fold<int>(0, (soma, grupo) => soma + grupo.pecas.length);
}

const Key _chaveDaPrancha = ValueKey<String>('folha/prancha');

TextStyle _daBancada(double tamanho, FontWeight peso, Color cor) => TextStyle(
  fontFamily: 'Inter',
  fontSize: tamanho,
  height: 1.3,
  fontWeight: peso,
  color: cor,
  letterSpacing: 0,
  decoration: TextDecoration.none,
);

class _Linha extends StatelessWidget {
  const _Linha(this.peca);

  final Peca peca;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final nota = peca.nota;
    Widget componente = Builder(builder: peca.filho);
    if (peca.altura != null) {
      componente = SizedBox(height: peca.altura, child: componente);
    }
    // SEM `IntrinsicHeight`: varios componentes do produto medem com
    // `LayoutBuilder`, que nao responde a medida intrinseca. A calha e branca
    // como o fundo da prancha, entao nao precisa esticar ate a altura do palco.
    return DecoratedBox(
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: _fioDaBancada)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Container(
            width: larguraDaCalha,
            padding: const EdgeInsets.fromLTRB(12, 12, 10, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  peca.nome,
                  style: _daBancada(13, FontWeight.w700, _tintaDoRotulo),
                ),
                const SizedBox(height: 2),
                Text(
                  peca.estado,
                  style: _daBancada(12, FontWeight.w500, _tintaDoEstado),
                ),
                if (nota != null) ...<Widget>[
                  const SizedBox(height: 4),
                  Text(
                    nota,
                    style: _daBancada(10.5, FontWeight.w400, _tintaDaNota),
                  ),
                ],
              ],
            ),
          ),
          // O PALCO. E um `Material` com a cor de fundo das telas, para a
          // tinta de toque e o fundo de `ListTile` pintarem como no app. O
          // `MediaQuery` diz ao componente que a tela tem 390 dp, que e o que
          // ele ouviria no aparelho; sem isso ele ouviria a largura da
          // prancha, calha incluida.
          SizedBox(
            key: peca.chave,
            width: larguraDoCelular,
            child: Material(
              color: cores.surface,
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 64),
                // A coluna centra a peca na altura minima do palco SEM
                // obrigar a peca a ter essa altura: um `Divider` de 1 dp
                // esticado ate 64 seria pintar o que nenhuma tela pinta.
                child: Padding(
                  padding: EdgeInsets.symmetric(
                    horizontal: peca.sangra ? 0 : BichuEspaco.e4,
                    vertical: peca.sangra ? 0 : BichuEspaco.e3,
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      MediaQuery(
                        data: MediaQuery.of(context).copyWith(
                          size: const Size(larguraDoCelular, alturaDoCelular),
                        ),
                        child: peca.solta
                            ? Align(
                                alignment: Alignment.centerLeft,
                                heightFactor: 1,
                                child: componente,
                              )
                            : componente,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _CorpoDaPrancha extends StatelessWidget {
  const _CorpoDaPrancha(this.prancha);

  final Prancha prancha;

  @override
  Widget build(BuildContext context) {
    final subtitulo = prancha.subtitulo;
    return Column(
      key: _chaveDaPrancha,
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Container(
          color: _fundoDoTitulo,
          padding: const EdgeInsets.fromLTRB(12, 14, 12, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                prancha.titulo,
                style: _daBancada(18, FontWeight.w700, Colors.white),
              ),
              const SizedBox(height: 2),
              Text(
                'direcao: $direcaoPedida   |   palco de 390 dp, tema claro'
                '${subtitulo == null ? '' : '   |   $subtitulo'}',
                style: _daBancada(11, FontWeight.w500, const Color(0xFFD8D6CF)),
              ),
            ],
          ),
        ),
        for (final grupo in prancha.grupos) ...<Widget>[
          Container(
            color: const Color(0xFFECEAE3),
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
            child: Text(
              grupo.titulo.toUpperCase(),
              style: _daBancada(
                11,
                FontWeight.w700,
                _tintaDoEstado,
              ).copyWith(letterSpacing: 0.6),
            ),
          ),
          for (final peca in grupo.pecas) _Linha(peca),
        ],
      ],
    );
  }
}

/// Monta a prancha, mede a altura que ela pede, ajusta a janela e captura.
Future<void> pintarAPrancha(WidgetTester tester, Prancha prancha) async {
  prepararAJanela(
    tester,
    largura: larguraDaPrancha,
    altura: tetoDeAlturaDaPrancha,
    densidade: densidadeDasPranchas,
  );

  await tester.pumpWidget(
    MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: temaDaFolha(),
      // O mesmo idioma que `BichuApp` instala: sem isto o calendario e os
      // rotulos do Material saem em ingles, e o app nunca os pinta assim.
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      supportedLocales: const <Locale>[Locale('pt', 'BR')],
      home: Material(
        color: _fundoDaCalha,
        child: Align(
          alignment: Alignment.topLeft,
          child: SizedBox(
            width: larguraDaPrancha,
            child: _CorpoDaPrancha(prancha),
          ),
        ),
      ),
    ),
  );
  await deixarAsImagensChegarem(tester, assentar: false);

  final altura = tester.getSize(find.byKey(_chaveDaPrancha)).height;
  if (altura >= tetoDeAlturaDaPrancha) {
    throw StateError(
      'REPROVA: a prancha "${prancha.arquivo}" pede $altura dp e o teto e '
      '$tetoDeAlturaDaPrancha. Divida em duas: o que passa do teto sairia '
      'cortado, e a prancha cortada parece completa.',
    );
  }

  tester.view.physicalSize = Size(
    larguraDaPrancha * densidadeDasPranchas,
    altura.ceilToDouble() * densidadeDasPranchas,
  );
  await tester.pump();

  final aposMontar = prancha.aposMontar;
  if (aposMontar != null) await aposMontar(tester);
  await deixarAsImagensChegarem(tester, assentar: false);

  await capturar(tester, subpasta: 'componentes', nome: prancha.arquivo);
  // ignore: avoid_print
  print(
    'PRANCHA: ${prancha.arquivo} com ${prancha.quantasPecas} pecas, '
    '${altura.ceil()} dp de altura',
  );
}

/// Poe o foco de teclado no primeiro no focavel abaixo de [chave].
///
/// O Material so pinta o estado de foco quando a ultima entrada foi de
/// teclado; a bancada declara isso em vez de simular uma tecla.
Future<void> focarEm(WidgetTester tester, Key chave, Type alvo) async {
  FocusManager.instance.highlightStrategy =
      FocusHighlightStrategy.alwaysTraditional;
  addTearDown(
    () => FocusManager.instance.highlightStrategy =
        FocusHighlightStrategy.automatic,
  );
  final achado = find.descendant(
    of: find.byKey(chave),
    matching: find.byType(alvo),
  );
  if (achado.evaluate().isEmpty) {
    throw StateError(
      'REPROVA: nao achei $alvo abaixo de $chave para por o foco. A peca '
      'sairia rotulada "foco" e pintada em repouso.',
    );
  }
  final elemento = tester.element(achado.first);
  final widget = elemento.widget;
  // O `EditableText` cria o proprio `Focus` ABAIXO dele: `Focus.of` a partir
  // do elemento dele sobe e nao acha. O no e o que ele mesmo carrega.
  if (widget is EditableText) {
    widget.focusNode.requestFocus();
  } else {
    Focus.of(elemento).requestFocus();
  }
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 300));
}
