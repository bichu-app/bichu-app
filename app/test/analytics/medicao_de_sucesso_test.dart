// Os CINCO eventos de sucesso nascem no `ApiClient.post`, no desfecho 2xx --
// o unico ponto por onde passam o caminho online e a drenagem da fila
// offline. Aqui se prova o mapa caminho->evento e que o `POST` so mede depois
// da resposta de sucesso.

import 'package:bichu/analytics/analitica.dart';
import 'package:bichu/api/api_client.dart';
import 'package:bichu/api/falhas.dart';
import 'package:bichu/config/app_config.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// Uma [Analitica] que anota o que foi chamado.
class AnaliticaEspia implements Analitica {
  final List<String> criacoes = <String>[];

  @override
  void criacaoConfirmada(String caminho) => criacoes.add(caminho);

  @override
  void telaVista(String nome) {}

  @override
  void erro({
    required String contexto,
    required String mensagemCurta,
    String? codigo,
  }) {}

  @override
  void validacaoDeCampo({
    required String tela,
    required String campo,
    required String regra,
  }) {}
}

const Map<String, String> _json = <String, String>{
  'content-type': 'application/json',
};

void main() {
  setUp(AppConfig.limparParaTeste);

  group('eventoDeCriacao mapeia os cinco caminhos de sucesso', () {
    test('cada caminho vira o evento certo', () {
      expect(eventoDeCriacao('/auth/register'), 'cadastro_concluido');
      expect(eventoDeCriacao('/network/events'), 'evento_publicado');
      expect(eventoDeCriacao('/directory/suggestions'),
          'profissional_recomendado');
      expect(eventoDeCriacao('/found-reports'), 'pet_encontrado_publicado');
      expect(eventoDeCriacao('/pets/pet-42/lost-cases'),
          'pet_perdido_publicado');
    });

    test('caminho sem evento de sucesso devolve null', () {
      expect(eventoDeCriacao('/auth/login'), isNull);
      expect(eventoDeCriacao('/me'), isNull);
      expect(eventoDeCriacao('/network/events/evt-1/checkin'), isNull);
    });
  });

  group('ApiClient.post mede a criacao DEPOIS do 2xx', () {
    ApiClient cliente(
      http.Response Function(http.Request) responder,
      Analitica analitica,
    ) {
      return ApiClient(
        config: AppConfig.carregar(apiBaseUrlDeTeste: 'http://localhost:3000'),
        cliente: MockClient((req) async => responder(req)),
        analitica: analitica,
      );
    }

    test('um POST de criacao bem-sucedido avisa a medicao com o caminho',
        () async {
      final espia = AnaliticaEspia();
      final api = cliente(
        (req) => http.Response('{}', 201, headers: _json),
        espia,
      );
      await api.post('/network/events', corpo: <String, dynamic>{});
      expect(espia.criacoes, <String>['/network/events']);
      expect(eventoDeCriacao(espia.criacoes.single), 'evento_publicado');
    });

    test('um POST que FALHA nao mede nada', () async {
      final espia = AnaliticaEspia();
      final api = cliente(
        (req) => http.Response('{}', 500, headers: _json),
        espia,
      );
      await expectLater(
        api.post('/network/events', corpo: <String, dynamic>{}),
        throwsA(isA<FalhaDeChamada>()),
      );
      expect(espia.criacoes, isEmpty);
    });

    test('um GET nunca mede criacao', () async {
      final espia = AnaliticaEspia();
      final api = cliente(
        (req) => http.Response('{}', 200, headers: _json),
        espia,
      );
      await api.get('/me');
      expect(espia.criacoes, isEmpty);
    });
  });
}
