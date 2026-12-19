// A LOCALIZACAO DE REFERENCIA sai do aparelho (19/12/2026).
//
// Ate aqui o app nunca chamava `PUT /v1/me/location`: `user_reference_locations`
// ficava vazia e o alerta de pet perdido em 5 km nao alcancava ninguem. Este
// arquivo cobra as quatro coisas que o envio promete:
//
//   1. sai o ponto que a sessao JA mediu para resolver a cidade, arredondado,
//      no corpo do contrato (`lat`, `lon`, `source: device_gps`);
//   2. sem conta, nada sai; depois do login, o ponto pendente sai;
//   3. na mesma sessao, ponto que mudou menos de 1 km nao sai de novo, e o que
//      mudou mais sai;
//   4. ponto fora dos limites do contrato nao sai (o servidor recusaria).

import 'dart:convert';

import 'package:bichu/api/api_client.dart';
import 'package:bichu/api/localizacao_de_referencia_api.dart';
import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/sessao/envio_da_localizacao_de_referencia.dart';
import 'package:bichu/sessao/localizacao_da_sessao.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:geocoding/geocoding.dart' show Placemark;
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

class _PortaComPonto extends LocalizacaoPorGeolocator {
  _PortaComPonto(this.captura, {super.geocodificacao});

  ResultadoDaCaptura captura;

  @override
  Future<ResultadoDaCaptura> pontoAproximado({required Duration prazo}) async =>
      captura;
}

class _GeocodificacaoQueResponde implements ServicoDeGeocodificacao {
  @override
  Future<bool> geocoderPresente() async => true;

  @override
  Future<List<Placemark>> lugaresDoPonto(double lat, double lon) async =>
      <Placemark>[const Placemark(locality: 'Campinas')];
}

CapturaComPonto _ponto(double lat, double lon) => CapturaComPonto(
      PontoCapturado(
        lat: lat,
        lon: lon,
        precisaoEmMetros: 700,
        origem: OrigemDoPonto.deviceGps,
      ),
    );

class _Chamada {
  _Chamada(this.lat, this.lon);
  final double lat;
  final double lon;
}

void main() {
  group('a rota: o corpo do contrato', () {
    test('PUT /v1/me/location com lat, lon e source device_gps', () async {
      final pedidos = <http.Request>[];
      final api = ApiClient(
        config: AppConfig.carregar(apiBaseUrlDeTeste: 'http://localhost:3000'),
        cliente: MockClient((req) async {
          pedidos.add(req);
          return http.Response(
            jsonEncode(<String, dynamic>{
              'lat': -22.91,
              'lon': -47.063,
              'precision_m': 100,
              'expires_at': '2027-01-18T00:00:00Z',
            }),
            200,
            headers: <String, String>{'content-type': 'application/json'},
          );
        }),
        tokenDeAcesso: () async => 'token-de-teste',
      );

      await LocalizacaoDeReferenciaApi(api).informar(lat: -22.91, lon: -47.063);

      expect(pedidos, hasLength(1));
      expect(pedidos.single.method, 'PUT');
      expect(pedidos.single.url.path, '/v1/me/location');
      expect(
        jsonDecode(pedidos.single.body),
        <String, dynamic>{'lat': -22.91, 'lon': -47.063, 'source': 'device_gps'},
      );
    });
  });

  group('o envio', () {
    late List<_Chamada> chamadas;
    late bool logado;
    late EnvioDaLocalizacaoDeReferencia envio;

    setUp(() {
      chamadas = <_Chamada>[];
      logado = true;
      envio = EnvioDaLocalizacaoDeReferencia(
        informar: ({required double lat, required double lon}) async {
          chamadas.add(_Chamada(lat, lon));
        },
        logado: () => logado,
      );
    });

    test('o ponto sai ARREDONDADO a tres casas', () async {
      await envio.aoObterPonto(-22.909912, -47.062634);
      expect(chamadas, hasLength(1));
      expect(chamadas.single.lat, -22.910);
      expect(chamadas.single.lon, -47.063);
    });

    test('sem conta nada sai; depois do login o ponto pendente sai', () async {
      logado = false;
      await envio.aoObterPonto(-22.9099, -47.0626);
      expect(chamadas, isEmpty, reason: 'REPROVA: saiu ponto sem conta.');

      logado = true;
      await envio.aoEntrar();
      expect(chamadas, hasLength(1));
    });

    test('login de OUTRA conta reenvia o ponto ja enviado', () async {
      await envio.aoObterPonto(-22.9099, -47.0626);
      await envio.aoEntrar();
      expect(
        chamadas,
        hasLength(2),
        reason: 'REPROVA: a conta que entrou depois ficou sem localizacao de '
            'referencia, porque o ponto ja tinha saido para a anterior.',
      );
    });

    test('mudanca menor que 1 km nao sai de novo; maior sai', () async {
      await envio.aoObterPonto(-22.9099, -47.0626);
      // ~ 330 m ao norte.
      await envio.aoObterPonto(-22.9069, -47.0626);
      expect(chamadas, hasLength(1));
      // ~ 15 km: outra regiao.
      await envio.aoObterPonto(-22.7700, -47.0626);
      expect(chamadas, hasLength(2));
      expect(chamadas.last.lat, -22.770);
    });

    test('ponto fora dos limites do contrato nao sai', () async {
      await envio.aoObterPonto(38.7223, -9.1393); // Lisboa
      expect(chamadas, isEmpty);
    });

    test('falha da rota deixa o ponto pendente para a proxima vez', () async {
      var falhar = true;
      final tentativas = <_Chamada>[];
      final comFalha = EnvioDaLocalizacaoDeReferencia(
        informar: ({required double lat, required double lon}) async {
          tentativas.add(_Chamada(lat, lon));
          if (falhar) throw StateError('sem rede');
        },
        logado: () => true,
      );
      await comFalha.aoObterPonto(-22.9099, -47.0626);
      expect(comFalha.ultimoEnviado, isNull);
      falhar = false;
      await comFalha.aoEntrar();
      expect(tentativas, hasLength(2));
      expect(comFalha.ultimoEnviado, isNotNull);
    });
  });

  group('a sessao entrega ao envio o ponto que ja mediu', () {
    test('cidade resolvida com ponto chama o envio, uma vez por resolucao',
        () async {
      final chamadas = <_Chamada>[];
      final porta = _PortaComPonto(
        _ponto(-22.9099, -47.0626),
        geocodificacao: _GeocodificacaoQueResponde(),
      );
      final envio = EnvioDaLocalizacaoDeReferencia(
        informar: ({required double lat, required double lon}) async {
          chamadas.add(_Chamada(lat, lon));
        },
        logado: () => true,
      );
      final sessao = LocalizacaoDaSessao(
        porta,
        aoObterPonto: envio.aoObterPonto,
      );

      final r = await sessao.cidade();
      expect(r, isA<CidadeResolvida>());
      await pumpEventQueue();
      expect(chamadas, hasLength(1));
      expect(chamadas.single.lat, -22.910);

      // A segunda leitura vem da memoria da sessao: nada medido, nada enviado.
      await sessao.cidade();
      await pumpEventQueue();
      expect(chamadas, hasLength(1));
    });

    test('CONTRAPESO: sem permissao nao ha ponto, e nada sai', () async {
      final chamadas = <_Chamada>[];
      final porta = _PortaComPonto(
        const CapturaSemPonto(MotivoDeNaoTerPonto.permissaoNegada),
        geocodificacao: _GeocodificacaoQueResponde(),
      );
      final sessao = LocalizacaoDaSessao(
        porta,
        aoObterPonto: (lat, lon) async => chamadas.add(_Chamada(lat, lon)),
      );

      final r = await sessao.cidade();
      expect(r, isA<CidadeNaoResolvida>());
      await pumpEventQueue();
      expect(chamadas, isEmpty);
    });
  });
}
