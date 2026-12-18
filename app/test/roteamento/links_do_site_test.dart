// OS LINKS DO SITE QUE O APP ABRE (App Links, decisao do cliente de
// 18/12/2026): o mapeamento endereco para rota e o manifesto que o declara.
//
// Dois grupos, e o segundo e o que impede o primeiro de mentir:
//
//  1. `rotaDoLinkDoSite`: cada prefixo de cada hospedeiro leva a rota certa;
//     caminho desconhecido, hospedeiro desconhecido e segmento a mais caem na
//     abertura (que o `redirect` leva a tela inicial), nunca em rota que o
//     roteador nao conhece.
//  2. O `AndroidManifest.xml` declara EXATAMENTE os hospedeiros e prefixos da
//     tabela `prefixosPorHospedeiro`, com `autoVerify`, so `https` e sem
//     esquema proprio. Sem este grupo a tabela poderia dizer uma coisa e o
//     sistema operacional entregar outra.
//
// Os enderecos esperados estao escritos por extenso, e nao montados com as
// funcoes de `Rotas`: montados por elas, o caso ficaria verde com a rota
// errada.
import 'dart:io';

import 'package:bichu/roteamento/links_do_site.dart';
import 'package:flutter_test/flutter_test.dart';

Directory _raizDoRepositorio() {
  var dir = Directory.current.absolute;
  while (true) {
    if (Directory('${dir.path}/app/android').existsSync() &&
        Directory('${dir.path}/app/ios').existsSync()) {
      return dir;
    }
    final pai = dir.parent;
    if (pai.path == dir.path) break;
    dir = pai;
  }
  throw StateError(
    'REPROVA: nao achei a raiz do repositorio subindo a partir de '
    '"${Directory.current.path}". Sem ela o manifesto nao e conferido.',
  );
}

void main() {
  String? rota(String endereco) => rotaDoLinkDoSite(Uri.parse(endereco));

  group('cada prefixo leva a tela equivalente', () {
    test('a plaquinha em tag.bichu.app/t/<codigo>', () {
      expect(rota('https://tag.bichu.app/t/7K2MQ1D4B8NV3XZ0'),
          '/t/7K2MQ1D4B8NV3XZ0');
    });

    test('a plaquinha tambem pelo apex, bichu.app/t/<codigo>', () {
      expect(rota('https://bichu.app/t/7K2MQ1D4B8NV3XZ0'),
          '/t/7K2MQ1D4B8NV3XZ0');
    });

    test('o encontro do site vira o encontro da Rede', () {
      expect(rota('https://bichu.app/encontro/caminhada-no-ibirapuera-x7'),
          '/rede/encontros/caminhada-no-ibirapuera-x7');
    });

    test('o cartaz do pet perdido, bichu.app/p/<token>', () {
      expect(rota('https://bichu.app/p/tok_AbC123'), '/p/tok_AbC123');
    });

    test('barra no fim e consulta nao mudam o destino', () {
      expect(rota('https://bichu.app/encontro/feira/?utm_source=whatsapp'),
          '/rede/encontros/feira');
      expect(rota('https://tag.bichu.app/t/7K2MQ1D4B8NV3XZ0/'),
          '/t/7K2MQ1D4B8NV3XZ0');
    });

    test('o valor volta codificado para o caminho do app', () {
      expect(rota('https://bichu.app/encontro/caf%C3%A9%20com%20c%C3%A3es'),
          '/rede/encontros/caf%C3%A9%20com%20c%C3%A3es');
    });

    test('hospedeiro em maiusculas e o mesmo hospedeiro', () {
      expect(rota('https://TAG.Bichu.App/t/7K2MQ1D4B8NV3XZ0'),
          '/t/7K2MQ1D4B8NV3XZ0');
    });
  });

  group('caminho sem tela equivalente cai na abertura, nunca em erro', () {
    for (final endereco in <String>[
      // institucionais do site, sem tela no app
      'https://bichu.app/',
      'https://bichu.app/sobre',
      'https://bichu.app/estabelecimentos',
      'https://bichu.app/redefinir-senha?token=abc',
      'https://bichu.app/verificar-email?token=abc',
      // a pagina de procurar codigo, que saiu do app em 16/12
      'https://bichu.app/t/',
      'https://bichu.app/t?codigo=ABC',
      // segmento a mais
      'https://bichu.app/t/ABC/extra',
      'https://bichu.app/encontro/feira/fotos',
      // o encontro `novo` abriria o formulario de criar
      'https://bichu.app/encontro/novo',
      // tag.bichu.app so serve /t/
      'https://tag.bichu.app/encontro/feira',
      'https://tag.bichu.app/p/tok',
      // hospedeiros fora da tabela
      'https://www.bichu.app/t/7K2MQ1D4B8NV3XZ0',
      'https://hml.bichu.app/t/7K2MQ1D4B8NV3XZ0',
      'https://exemplo.com/t/7K2MQ1D4B8NV3XZ0',
      // caminho do app com hospedeiro do site nao abre tela privada
      'https://bichu.app/perfil/dados',
      'https://bichu.app/pets/123',
    ]) {
      test(endereco, () => expect(rota(endereco), '/'));
    }
  });

  group('rota do proprio app segue intacta', () {
    for (final interna in <String>[
      '/',
      '/rede',
      '/t/7K2MQ1D4B8NV3XZ0',
      '/p/tok',
      '/rede/encontros/feira',
      '/rede/encontros/novo',
      '/perfil/dados',
    ]) {
      test(interna, () => expect(rota(interna), isNull));
    }

    test('so /encontro/<slug> sem hospedeiro e traduzido', () {
      expect(rota('/encontro/feira'), '/rede/encontros/feira');
      expect(rota('/encontro/novo'), '/');
    });
  });

  group('o AndroidManifest.xml declara a mesma tabela', () {
    final raiz = _raizDoRepositorio().path;
    final arquivo =
        File('$raiz/app/android/app/src/main/AndroidManifest.xml');
    // Comentario sai antes de medir: o manifesto EXPLICA em prosa por que
    // `www` e `bichu://` nao estao la, e medir o arquivo cru acharia os dois.
    final manifesto = arquivo
        .readAsStringSync()
        .replaceAll(RegExp(r'<!--[\s\S]*?-->'), '');

    final filtros = RegExp(r'<intent-filter\b([^>]*)>([\s\S]*?)</intent-filter>')
        .allMatches(manifesto)
        .toList(growable: false);
    final filtrosDeLink = filtros
        .where((f) => f.group(2)!.contains('android.intent.action.VIEW'))
        .toList(growable: false);

    List<String> valores(String corpo, String atributo) =>
        RegExp('android:$atributo="([^"]*)"')
            .allMatches(corpo)
            .map((m) => m.group(1)!)
            .toList(growable: false);

    test('ha filtro de link, e o leitor achou os filtros do arquivo', () {
      // Controle positivo da leitura: o filtro MAIN existe desde sempre. Zero
      // filtros lidos seria "o leitor nao enxerga", e nao "nao ha link".
      expect(filtros.any((f) => f.group(2)!.contains('intent.action.MAIN')),
          isTrue);
      expect(filtrosDeLink, isNotEmpty);
    });

    test('todo filtro de link tem autoVerify, DEFAULT, BROWSABLE e so https',
        () {
      for (final filtro in filtrosDeLink) {
        final corpo = filtro.group(2)!;
        expect(filtro.group(1), contains('android:autoVerify="true"'));
        expect(corpo, contains('android.intent.category.DEFAULT'));
        expect(corpo, contains('android.intent.category.BROWSABLE'));
        expect(valores(corpo, 'scheme'), <String>['https']);
        // Prefixo solto abriria o app em `/t/` sozinho, que e a pagina de
        // procurar codigo do site; o padrao exige valor depois da barra.
        expect(valores(corpo, 'pathPrefix'), isEmpty);
        expect(valores(corpo, 'path'), isEmpty);
      }
    });

    test('nenhum esquema proprio e nenhum www em lugar nenhum', () {
      final esquemas = valores(manifesto, 'scheme').toSet();
      expect(esquemas, <String>{'https'});
      expect(valores(manifesto, 'host'), isNot(contains('www.bichu.app')));
    });

    test('hospedeiros e prefixos sao os de prefixosPorHospedeiro', () {
      final declarado = <String, Set<String>>{};
      for (final filtro in filtrosDeLink) {
        final corpo = filtro.group(2)!;
        final hosts = valores(corpo, 'host');
        // Um hospedeiro por filtro: o Android cruza hospedeiros e caminhos do
        // MESMO filtro, e dois aqui abririam caminho em hospedeiro errado.
        expect(hosts, hasLength(1), reason: 'filtro com $hosts');
        final prefixos = valores(corpo, 'pathPattern').map((padrao) {
          expect(padrao, endsWith('/..*'), reason: padrao);
          return padrao.substring(0, padrao.length - '..*'.length);
        });
        declarado.putIfAbsent(hosts.single, () => <String>{}).addAll(prefixos);
      }
      expect(
        declarado,
        prefixosPorHospedeiro.map(
          (host, prefixos) => MapEntry(host, prefixos.toSet()),
        ),
      );
    });

    test('cada prefixo declarado leva a uma rota do app, e nao a abertura',
        () {
      for (final MapEntry(key: host, value: prefixos)
          in prefixosPorHospedeiro.entries) {
        for (final prefixo in prefixos) {
          final destino = rotaDoLinkDoSite(Uri.parse('https://$host${prefixo}x1'));
          expect(destino, isNot('/'), reason: 'https://$host${prefixo}x1');
        }
      }
    });
  });
}
