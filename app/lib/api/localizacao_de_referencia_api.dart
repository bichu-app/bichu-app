/// `PUT /v1/me/location` do contrato: a localizacao de referencia da conta.
library;

import 'api_client.dart';

/// A rota que grava a localizacao de referencia (`putMyLocation`).
///
/// O servidor quantiza para uma grade de cerca de 100 m e guarda so a ultima,
/// por 30 dias. Quem decide QUANDO chamar e
/// `sessao/envio_da_localizacao_de_referencia.dart`; esta classe so monta o
/// corpo.
class LocalizacaoDeReferenciaApi {
  const LocalizacaoDeReferenciaApi(this._api);

  final ApiClient _api;

  /// Informa o ponto medido pelo aparelho (`source: device_gps`).
  Future<void> informar({required double lat, required double lon}) async {
    await _api.put(
      '/me/location',
      corpo: <String, dynamic>{
        'lat': lat,
        'lon': lon,
        'source': 'device_gps',
      },
    );
  }
}
