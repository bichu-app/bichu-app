import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

/// As travas do SUBSET da `Inter`, escritas como teste porque comentario nao
/// reprova merge.
///
/// Em 12/12/2026 as quatro `assets/fonts/Inter-*.ttf` deixaram de ser a Inter
/// 4.001 completa (2.849 codepoints, ~325 KB cada) e viraram um subset latino
/// (606 codepoints, ~108 KB cada), gerado por `app/tool/subsetar_inter.sh`.
/// Subset mal feito nao da erro: o caractere que falta cai CALADO na fonte do
/// sistema, e metrica vertical diferente muda a altura de linha do app
/// inteiro sem quebrar teste nenhum. Estas travas sao o que faz isso aparecer.
///
/// Este arquivo le os `.ttf` DIRETO do disco, tabela por tabela. Nao usa
/// pacote de fonte porque o app nao tem nenhum, e quatro tabelas nao
/// justificam dependencia.
///
/// **Quando reprovar por caractere faltando:** acrescente a faixa em
/// `UNICODES`, em `app/tool/subsetar_inter.sh`, rode o script e rode este
/// arquivo de novo. Nao ha o que mudar aqui.
const List<String> _pesos = <String>['Regular', 'Medium', 'SemiBold', 'Bold'];

/// Uma frase em portugues com tudo o que o app escreve todo dia: acento agudo,
/// grave, circunflexo, til, cedilha, valor em reais, aspas retas e curvas,
/// apostrofo, reticencias, travessao, marcador, ordinal, grau e vezes.
const String _frase =
    'Ração, pão de queijo e água às 7h: R\$ 1.234,56 “só hoje”… '
    '‘Totó’ não é "à toa" — o 1º e a 2ª avós vêm; lingüiça, AÇÃO, ÓTIMO, '
    'Ênfase, Índice, Úmido • 20 °C, 10 × 2 = 20, 50% + 5 − 3 · fim';

/// Tudo o que a Inter 4.001 ORIGINAL cobria, em faixas hexadecimais.
///
/// Medido nos quatro arquivos que estavam em `assets/fonts/` ate 12/12/2026
/// (os quatro pesos tinham exatamente o mesmo conjunto). Serve para separar
/// "sumiu por causa do subset", que e regressao e REPROVA, de "a Inter nunca
/// teve", que ja caia na fonte do sistema (emoji, por exemplo) e nao reprova.
const String _faixasDaInterOriginal =
    '0 20-7E A0-AC AE-148 14A-1C3 1C5-254 256-27B 27E-284 286-290 292-2A4 '
    '2A6-304 306-30A 30C 30F 313 315 31B 323 326-328 32C 337-338 342-343 '
    '346-36F 374-376 37A-37F 384-38A 38C 38E-3A1 3A3-3D7 3DC-3DD 3F0-3F6 '
    '3F9-3FA 3FC-479 480-49D 4A0-4FF 52F E3F 1D00 1D0D 1D1B 1D43 '
    '1D47-1D49 1D4D 1D4F-1D50 1D52 1D56-1D58 1D5B 1D62-1D65 1D9C 1DA0 '
    '1DBB 1DBF-1DF5 1DFC-1E9B 1E9D-1F15 1F18-1F1D 1F20-1F45 1F48-1F4D '
    '1F50-1F57 1F59 1F5B 1F5D 1F5F-1F7D 1F80-1FB4 1FB6-1FC4 1FC6-1FD3 '
    '1FD6-1FDB 1FDD-1FEF 1FF2-1FF4 1FF6-1FFE 2000-200B 2010-2027 '
    '202F-2055 2057 205F 2070-2071 2074-208E 2090-209C 20A0-20AF '
    '20B1-20B5 20B8-20BA 20BC-20BF 20DB-20DE 20E8 20F0 2100-2101 2103 '
    '2105-2106 2109 2113 2116-2117 211E-2122 2126 212A-212B 212E 2132 '
    '213B 214D 2150-217F 2183-2186 2189 2190-2199 21A9-21AA 21B0-21B1 '
    '21B3-21B5 21BA-21BB 21D0 21D2 21D4 21DE-21DF 21E4-21E5 21E7 21EA '
    '2202 2205-2206 220F 2211-2212 221A 221E 222B 2236 2248 2260 '
    '2264-2265 2295-2298 2303-2305 2318 2325-2327 232B 2380 2387 238B '
    '23CE-23CF 2423 2460-2468 24B6-24CF 24EA 25A0-25A2 25AA 25B2-25B3 '
    '25B6-25B7 25BA-25BD 25C0-25C1 25C4-25C7 25CA-25CB 25CF 25E6 25EF '
    '2600 2605-2606 263C 2661 2665 26A0 2713 2717 2756 2764 2780-2788 '
    '27EF 27F5-27FA 2913 2A38 2B06 2B12-2B13 2B1C 2B24 2C7C 2C7F 2DFF '
    '2E18 A69F A7FF A92E E000 E002-E05E E06A-E0BD E0C8-E0CC E0DC-E0E6 '
    'E0F3-E0F5 E106 E109-E10A E10C-E10F E111-E113 E117-E118 E121-E122 '
    'E124 E12A-E15E E163 E1C3 E1D2-E1DF E1E1-E2DC EE01-EE07 EE09-EE0A '
    'EE0C-EE12 EE14 EE17 EE1D-EE45 EE47-EE84 EE87-EED6 EED8-EEE1 F6C3 '
    'FEFF 1F12F-1F149 1F16A-1F16B 1F850 1F852 ';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final Map<String, _Fonte> fontes = <String, _Fonte>{
    for (final String peso in _pesos) peso: _Fonte.doDisco('Inter-$peso.ttf'),
  };
  final Set<int> original = _abrirFaixas(_faixasDaInterOriginal);

  setUpAll(() async {
    final FontLoader carregador = FontLoader('Inter');
    for (final _Fonte fonte in fontes.values) {
      carregador.addFont(Future<ByteData>.value(fonte.dados));
    }
    await carregador.load();
  });

  group('o subset continua sendo subset', () {
    test('a lista da Inter original foi lida inteira', () {
      // Verificacao que nao consegue verificar REPROVA: se a constante for
      // truncada, toda comparacao "a original cobria?" vira "nao" e os casos
      // de baixo aprovam por nao terem o que cobrar.
      expect(original.length, 2849);
    });

    for (final String peso in _pesos) {
      test('Inter-$peso.ttf pesa menos de 150 KB', () {
        // A original pesava ~325 KB. O teto tem folga para acrescentar
        // caractere, e nao tem folga para a fonte completa voltar calada.
        expect(
          fontes[peso]!.dados.lengthInBytes,
          lessThan(150 * 1024),
          reason:
              'REPROVA: Inter-$peso.ttf voltou a engordar. Se a fonte '
              'completa foi recolocada, o subset se perdeu: rode '
              'app/tool/subsetar_inter.sh.',
        );
      });

      test('Inter-$peso.ttf nao ganhou caractere que a original nao tinha', () {
        expect(fontes[peso]!.codepoints.difference(original), isEmpty);
      });
    }

    test('os quatro pesos cobrem exatamente o mesmo conjunto', () {
      final Set<int> regular = fontes['Regular']!.codepoints;
      for (final String peso in _pesos) {
        expect(
          fontes[peso]!.codepoints,
          regular,
          reason:
              'REPROVA: Inter-$peso.ttf cobre um conjunto diferente da '
              'Regular. Um peso sem o caractere troca de fonte no meio da '
              'frase em negrito.',
        );
      }
    });
  });

  group('cobertura', () {
    for (final String peso in _pesos) {
      test('Inter-$peso.ttf cobre a frase em portugues inteira', () {
        expect(
          _faltando(_frase.runes, fontes[peso]!.codepoints),
          isEmpty,
          reason: 'REPROVA: caractere da frase sem glifo em Inter-$peso.ttf.',
        );
      });

      test('Inter-$peso.ttf cobre Basic Latin, Latin-1 e Latin Extended-A '
          'onde a original cobria', () {
        final Iterable<int> pedido = <int>[
          for (int c = 0x20; c <= 0x7E; c++) c,
          for (int c = 0xA0; c <= 0x17F; c++) c,
        ].where(original.contains);
        // 95 + 95 + 127: a original nao tem U+00AD nem U+0149.
        expect(pedido.length, 317);
        expect(_faltando(pedido, fontes[peso]!.codepoints), isEmpty);
      });
    }

    test('todo caractere de app/lib que a Inter original cobria continua coberto', () {
      final Set<int> usados = _naoAsciiDe(Directory('lib'));
      // Controle positivo. Uma varredura que nao acha `ã` num app em portugues
      // esta olhando para o diretorio errado, e aprovaria por falta de massa.
      expect(
        usados,
        containsAll(<int>[0xE3, 0xE7, 0xE9]),
        reason:
            'REPROVA: a varredura de "lib" a partir de '
            '"${Directory.current.path}" nao achou nem ã, ç e é. Este caso '
            'roda de app/.',
      );
      final Iterable<int> cobrados = usados.where(original.contains);
      for (final String peso in _pesos) {
        expect(
          _faltando(cobrados, fontes[peso]!.codepoints),
          isEmpty,
          reason:
              'REPROVA: app/lib usa caractere que a Inter original cobria '
              'e que Inter-$peso.ttf nao cobre mais. Ele vai sair na fonte do '
              'sistema. Acrescente a faixa em UNICODES, em '
              'app/tool/subsetar_inter.sh, e rode o script.',
        );
      }
    });
  });

  group('o que o subset nao pode mudar', () {
    for (final String peso in _pesos) {
      test('Inter-$peso.ttf mantem as metricas verticais da original', () {
        // Os numeros sao os da Inter 4.001 original, iguais nos quatro pesos
        // e medidos antes do subset. Qualquer um deles diferente muda a
        // altura de linha de todo texto do app.
        final _Fonte fonte = fontes[peso]!;
        expect(fonte.u16('head', 18), 2048, reason: 'unitsPerEm');
        expect(fonte.i16('hhea', 4), 1984, reason: 'hhea.ascender');
        expect(fonte.i16('hhea', 6), -494, reason: 'hhea.descender');
        expect(fonte.i16('hhea', 8), 0, reason: 'hhea.lineGap');
        expect(fonte.i16('OS/2', 68), 1984, reason: 'OS/2.sTypoAscender');
        expect(fonte.i16('OS/2', 70), -494, reason: 'OS/2.sTypoDescender');
        expect(fonte.i16('OS/2', 72), 0, reason: 'OS/2.sTypoLineGap');
        expect(fonte.u16('OS/2', 74), 2269, reason: 'OS/2.usWinAscent');
        expect(fonte.u16('OS/2', 76), 660, reason: 'OS/2.usWinDescent');
        expect(fonte.i16('OS/2', 86), 1118, reason: 'OS/2.sxHeight');
        expect(fonte.i16('OS/2', 88), 1490, reason: 'OS/2.sCapHeight');
      });

      test('Inter-$peso.ttf mantem todas as features OpenType da original', () {
        final _Fonte fonte = fontes[peso]!;
        expect(fonte.features('GSUB'), <String>[
          'calt',
          'ccmp',
          'dnom',
          'frac',
          'locl',
          'numr',
          'pnum',
          'tnum',
        ]);
        expect(fonte.features('GPOS'), <String>['kern', 'mark', 'mkmk']);
      });
    }

    // Os dois casos abaixo medem no MOTOR, com a fonte carregada de verdade:
    // a feature constar na tabela nao prova que o glifo dela ficou no subset.
    for (final (String, FontWeight) par in <(String, FontWeight)>[
      ('Regular', FontWeight.w400),
      ('Medium', FontWeight.w500),
      ('SemiBold', FontWeight.w600),
      ('Bold', FontWeight.w700),
    ]) {
      final (String peso, FontWeight espessura) = par;

      test('algarismo tabular continua funcionando em $peso', () {
        final double umProporcional = _largura('1111111111', espessura);
        final double zeroProporcional = _largura('0000000000', espessura);
        // Guarda de fonte: na fonte sintetica do ambiente de teste todo
        // glifo tem a mesma largura, e este caso aprovaria sem medir nada.
        expect(
          zeroProporcional - umProporcional,
          greaterThan(50),
          reason:
              'REPROVA: "1" e "0" com a mesma largura SEM tnum. A Inter '
              'de assets/fonts/ nao carregou.',
        );
        final double umTabular = _largura(
          '1111111111',
          espessura,
          tabular: true,
        );
        final double zeroTabular = _largura(
          '0000000000',
          espessura,
          tabular: true,
        );
        expect(
          umTabular,
          closeTo(zeroTabular, 0.01),
          reason:
              'REPROVA: com FontFeature.tabularFigures() o "1" e o "0" '
              'tem larguras diferentes em $peso. A feature tnum ou os glifos '
              '*.tf sairam do subset, e BichuTipografia.tabular parou de '
              'alinhar data, hora e codigo.',
        );
        expect(umTabular, isNot(closeTo(umProporcional, 1)));
      });

      test('a altura de linha de $peso e a da Inter original', () {
        final TextPainter pintor = _pintor('Ração', espessura)..layout();
        final LineMetrics linha = pintor.computeLineMetrics().single;
        pintor.dispose();
        // Corpo de 204,8: cada unidade da fonte (2048 por eme) vale 0,1.
        expect(linha.ascent, closeTo(198.4, 0.01));
        expect(linha.descent, closeTo(49.4, 0.01));
      });
    }
  });
}

TextPainter _pintor(String texto, FontWeight peso, {bool tabular = false}) {
  return TextPainter(
    text: TextSpan(
      text: texto,
      style: TextStyle(
        fontFamily: 'Inter',
        fontWeight: peso,
        fontSize: 204.8,
        fontFeatures: tabular
            ? const <FontFeature>[FontFeature.tabularFigures()]
            : null,
      ),
    ),
    textDirection: TextDirection.ltr,
  );
}

double _largura(String texto, FontWeight peso, {bool tabular = false}) {
  final TextPainter pintor = _pintor(texto, peso, tabular: tabular)..layout();
  final double largura = pintor.width;
  pintor.dispose();
  return largura;
}

/// Os codepoints de [pedidos] que nao estao em [cobertos], ja legiveis.
List<String> _faltando(Iterable<int> pedidos, Set<int> cobertos) {
  final List<int> fora = pedidos.toSet().difference(cobertos).toList()..sort();
  return <String>[
    for (final int c in fora)
      'U+${c.toRadixString(16).toUpperCase().padLeft(4, '0')} '
          '(${String.fromCharCode(c)})',
  ];
}

Set<int> _abrirFaixas(String faixas) {
  final Set<int> conjunto = <int>{};
  for (final String faixa in faixas.trim().split(RegExp(r'\s+'))) {
    final List<String> pontas = faixa.split('-');
    final int inicio = int.parse(pontas.first, radix: 16);
    final int fim = int.parse(pontas.last, radix: 16);
    for (int c = inicio; c <= fim; c++) {
      conjunto.add(c);
    }
  }
  return conjunto;
}

/// Todo caractere nao ASCII dos `.dart` de [raiz], mais os escritos como
/// escape (`\u00E3`, `\u{1F436}`).
///
/// Varre o ARQUIVO INTEIRO, comentario incluso, e nao so os literais de
/// string. E de proposito: separar literal de comentario exige um analisador
/// de Dart, e o erro de um analisador caseiro seria deixar passar um literal.
/// O excesso so cobra cobertura de caractere que esta em comentario, e isso
/// custa um glifo, nao uma regressao.
Set<int> _naoAsciiDe(Directory raiz) {
  final RegExp escape = RegExp(r'\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})');
  final Set<int> achados = <int>{};
  for (final FileSystemEntity entrada in raiz.listSync(recursive: true)) {
    if (entrada is! File || !entrada.path.endsWith('.dart')) continue;
    final String fonte = entrada.readAsStringSync();
    achados.addAll(fonte.runes.where((int c) => c > 0x7E));
    for (final RegExpMatch m in escape.allMatches(fonte)) {
      achados.add(int.parse(m.group(1) ?? m.group(2)!, radix: 16));
    }
  }
  return achados;
}

/// Um `.ttf` aberto, com o minimo de leitura que estas travas pedem.
class _Fonte {
  _Fonte._(this.nome, this.dados) {
    final int quantas = dados.getUint16(4);
    for (int i = 0; i < quantas; i++) {
      final int registro = 12 + 16 * i;
      final String etiqueta = String.fromCharCodes(<int>[
        for (int b = 0; b < 4; b++) dados.getUint8(registro + b),
      ]);
      _tabelas[etiqueta] = dados.getUint32(registro + 8);
    }
    codepoints = _lerCmap();
  }

  factory _Fonte.doDisco(String nome) {
    final File arquivo = File('assets/fonts/$nome');
    // Verificacao que nao consegue verificar REPROVA.
    if (!arquivo.existsSync()) {
      fail(
        'REPROVA: nao achei "assets/fonts/$nome" a partir de '
        '"${Directory.current.path}". Este arquivo roda de app/.',
      );
    }
    return _Fonte._(
      nome,
      ByteData.sublistView(Uint8List.fromList(arquivo.readAsBytesSync())),
    );
  }

  final String nome;
  final ByteData dados;
  final Map<String, int> _tabelas = <String, int>{};
  late final Set<int> codepoints;

  int _inicioDe(String tabela) {
    final int? inicio = _tabelas[tabela];
    if (inicio == null) fail('REPROVA: $nome nao tem a tabela $tabela.');
    return inicio;
  }

  int u16(String tabela, int deslocamento) =>
      dados.getUint16(_inicioDe(tabela) + deslocamento);

  int i16(String tabela, int deslocamento) =>
      dados.getInt16(_inicioDe(tabela) + deslocamento);

  /// As etiquetas da FeatureList de `GSUB` ou `GPOS`, sem repeticao.
  List<String> features(String tabela) {
    final int lista = _inicioDe(tabela) + u16(tabela, 6);
    final int quantas = dados.getUint16(lista);
    final Set<String> etiquetas = <String>{
      for (int i = 0; i < quantas; i++)
        String.fromCharCodes(<int>[
          for (int b = 0; b < 4; b++) dados.getUint8(lista + 2 + 6 * i + b),
        ]),
    };
    return etiquetas.toList()..sort();
  }

  /// A uniao de todas as subtabelas Unicode do `cmap` (formatos 4 e 12).
  Set<int> _lerCmap() {
    final int cmap = _inicioDe('cmap');
    final int quantas = dados.getUint16(cmap + 2);
    final Set<int> conjunto = <int>{};
    final Set<int> lidas = <int>{};
    for (int i = 0; i < quantas; i++) {
      final int sub = cmap + dados.getUint32(cmap + 4 + 8 * i + 4);
      if (!lidas.add(sub)) continue;
      final int formato = dados.getUint16(sub);
      if (formato == 4) {
        final int segmentos = dados.getUint16(sub + 6) ~/ 2;
        final int fins = sub + 14;
        final int inicios = fins + 2 * segmentos + 2;
        final int deltas = inicios + 2 * segmentos;
        final int deslocamentos = deltas + 2 * segmentos;
        for (int s = 0; s < segmentos; s++) {
          final int inicio = dados.getUint16(inicios + 2 * s);
          final int fim = dados.getUint16(fins + 2 * s);
          final int delta = dados.getUint16(deltas + 2 * s);
          final int desloc = dados.getUint16(deslocamentos + 2 * s);
          for (int c = inicio; c <= fim && c != 0xFFFF; c++) {
            int glifo;
            if (desloc == 0) {
              glifo = (c + delta) & 0xFFFF;
            } else {
              glifo = dados.getUint16(
                deslocamentos + 2 * s + desloc + 2 * (c - inicio),
              );
              if (glifo != 0) glifo = (glifo + delta) & 0xFFFF;
            }
            if (glifo != 0) conjunto.add(c);
          }
        }
      } else if (formato == 12) {
        final int grupos = dados.getUint32(sub + 12);
        for (int g = 0; g < grupos; g++) {
          final int inicio = dados.getUint32(sub + 16 + 12 * g);
          final int fim = dados.getUint32(sub + 20 + 12 * g);
          for (int c = inicio; c <= fim; c++) {
            conjunto.add(c);
          }
        }
      } else if (formato != 14) {
        // O 14 so lista seletor de variacao e nao acrescenta caractere.
        fail(
          'REPROVA: $nome tem subtabela de cmap no formato $formato, que este '
          'leitor nao sabe abrir. Sem ela a cobertura medida seria parcial.',
        );
      }
    }
    return conjunto;
  }
}
