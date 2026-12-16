import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:bichu/api/cache_de_imagens.dart';
import 'package:bichu/widgets/imagem_em_cache.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// A BANCADA DO BUSCADOR DE IMAGENS PELA REDE (12/12/2026).
///
/// O que estes casos cobram: os bytes que NAO chegam viram **nulo**, seja por
/// status, por prazo ou por falha de rede, e todas as imagens saem pelo MESMO
/// cliente HTTP, que fica aberto.
///
/// `test` e nao `testWidgets`: o prazo e um `Timer` de verdade, e sob o
/// relogio falso ele so andaria com `pump`.
///
/// ## DESLIGAR PARA VER REPROVAR
///
/// Medido em 12/12/2026, cada um sozinho, em `BuscadorDeImagensPelaRede.buscar`
/// de `lib/widgets/imagem_em_cache.dart`:
///
/// - tirar o `.timeout(tempoLimite)` reprova UM: `prazo estourado devolve
///   NULO`;
/// - tirar o `on SocketException`, o `on TlsException` ou o `on
///   http.ClientException`, um de cada vez, reprova UM, e o mesmo nas tres:
///   `falha de rede devolve NULO`.
///
/// O caso do buscador PADRAO **nao reprova com nenhuma das tres sozinha**, e
/// isso foi medido: a recusa de conexao sai do pacote `http` como uma excecao
/// que e `SocketException` e `ClientException` ao mesmo tempo, entao sobra
/// sempre uma clausula que a pega. Ele esta aqui para exercitar o caminho de
/// producao de ponta a ponta com o cliente de verdade, e nao como isca.
///
/// ## O QUE ESTE ARQUIVO NAO MEDE
///
/// Que a conexao TCP e TLS e de fato reaproveitada entre duas imagens. Isso e
/// do `HttpClient` do sistema e so aparece numa captura de rede, no aparelho.
/// O que se mede aqui e a condicao para isso: um cliente so, e nunca fechado.
const String _url = 'https://m.bichu.app/p/9f3a/card.webp';

final Uint8List _bytes = Uint8List.fromList(<int>[1, 2, 3, 4]);

/// Conta envios e fechamentos, e responde 200 com [_bytes].
class _ClienteContado extends http.BaseClient {
  int envios = 0;
  int fechamentos = 0;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    envios++;
    return http.StreamedResponse(
      Stream<List<int>>.value(_bytes),
      200,
      request: request,
    );
  }

  @override
  void close() {
    fechamentos++;
  }
}

void main() {
  group('o que o buscador devolve', () {
    test('200 com corpo devolve os bytes', () async {
      final buscador = BuscadorDeImagensPelaRede(
        cliente: MockClient((_) async => http.Response.bytes(_bytes, 200)),
      );

      expect(await buscador.buscar(_url), _bytes);
    });

    test('status diferente de 200 e corpo vazio devolvem NULO', () async {
      final negado = BuscadorDeImagensPelaRede(
        cliente: MockClient((_) async => http.Response('', 404)),
      );
      final vazio = BuscadorDeImagensPelaRede(
        cliente: MockClient((_) async => http.Response.bytes(<int>[], 200)),
      );

      expect(await negado.buscar(_url), isNull);
      expect(await vazio.buscar(_url), isNull);
    });

    test('prazo estourado devolve NULO', () async {
      // A resposta CHEGA, e boa, so que depois do prazo. Com um servidor que
      // nunca responde, um buscador sem prazo penduraria este caso ate o teto
      // do proprio teste, sem mensagem que aponte a causa; assim ele devolve
      // os bytes e reprova na linha certa.
      final buscador = BuscadorDeImagensPelaRede(
        cliente: MockClient((_) async {
          await Future<void>.delayed(const Duration(milliseconds: 400));
          return http.Response.bytes(_bytes, 200);
        }),
        tempoLimite: const Duration(milliseconds: 50),
      );

      expect(
        await buscador.buscar(_url),
        isNull,
        reason: 'REPROVA: a imagem que passou do prazo nao virou ausencia. '
            'Sem prazo, conexao parada deixa a moldura esperando para sempre, '
            'sem falha que a pessoa possa tocar para tentar de novo.',
      );
    });

    test('falha de rede devolve NULO', () async {
      final falhas = <Object>[
        const SocketException('sem rota'),
        http.ClientException('conexao encerrada'),
        const HandshakeException('certificado recusado'),
        TimeoutException('o cliente desistiu'),
      ];

      for (final falha in falhas) {
        final buscador = BuscadorDeImagensPelaRede(
          cliente: MockClient((_) async => throw falha),
        );

        expect(
          await buscador.buscar(_url),
          isNull,
          reason: 'REPROVA: ${falha.runtimeType} saiu do buscador como '
              'excecao. Imagem que nao chega e imagem ausente, e nulo e o '
              'desfecho que `ImagemEmCache` trata por inteiro.',
        );
      }
    });

    test('o que nao e endereco devolve NULO sem ir a rede', () async {
      final cliente = _ClienteContado();
      final buscador = BuscadorDeImagensPelaRede(cliente: cliente);

      expect(await buscador.buscar(''), isNull);
      expect(await buscador.buscar('/p/9f3a/card.webp'), isNull);
      expect(await buscador.buscar('::nao e url::'), isNull);
      expect(cliente.envios, 0);
    });
  });

  group('um cliente HTTP para todas as imagens', () {
    test('as imagens saem pelo MESMO cliente, e ele fica aberto', () async {
      final cliente = _ClienteContado();
      final buscador = BuscadorDeImagensPelaRede(cliente: cliente);

      for (var i = 0; i < 3; i++) {
        expect(await buscador.buscar('https://m.bichu.app/p/$i/card.webp'), _bytes);
      }

      expect(cliente.envios, 3);
      expect(
        cliente.fechamentos,
        0,
        reason: 'REPROVA: o buscador fechou o cliente depois de uma imagem. '
            'Cliente fechado leva junto as conexoes abertas, e a miniatura '
            'seguinte, do mesmo servidor, paga o aperto de mao TCP e TLS de '
            'novo.',
      );
    });

    test(
        'o buscador PADRAO do escopo devolve NULO quando a conexao e recusada',
        () async {
      // O caminho de producao, com o cliente de verdade: a porta 1 da propria
      // maquina recusa na hora, e a recusa chega ate aqui como a excecao que
      // o pacote `http` monta, e nao como uma de bancada.
      final escopo = CacheDeImagensDoAplicativo(
        cache: CacheDeImagensNoAparelho(pasta: () async => Directory.systemTemp),
        child: const SizedBox.shrink(),
      );

      expect(await escopo.buscador('http://127.0.0.1:1/card.webp'), isNull);
    });
  });
}
