/// QUANDO o ponto que o aparelho ja mediu vira localizacao de referencia da
/// conta (`PUT /v1/me/location`).
///
/// ## Por que existe (19/12/2026)
///
/// O alerta de pet perdido alcanca quem tem localizacao de referencia valida a
/// ate 5 km do ponto do caso (ADR-0006, `kysely-alcance-por-postgis.ts`). O
/// app nunca chamava a rota, entao a tabela ficava vazia e o alerta nao
/// alcancava ninguem. A origem `device_gps` e uma das duas que o ADR-0006
/// previu: "permissao concedida no app".
///
/// ## O que este arquivo NAO faz
///
/// - **Nao mede nada.** Ele nao fala com a porta `Localizacao`: recebe o ponto
///   que `LocalizacaoDaSessao` ja obteve para resolver a cidade, e so quando a
///   permissao foi concedida (sem permissao nao ha ponto). Nenhuma leitura de
///   GPS a mais, nunca em segundo plano.
/// - **Nao grava nada no aparelho.** O ultimo ponto enviado fica em memoria,
///   e some quando o app fecha.
/// - **Nao envia sem conta.** Sem sessao o ponto fica pendente em memoria e
///   so sai depois do login, pela lista `aoEntrar` de `app.dart`.
///
/// ## O que sai
///
/// Latitude e longitude ARREDONDADAS a tres casas (cerca de 110 m), antes de
/// sair do aparelho. O servidor quantiza de novo para a grade de 100 m do
/// contrato e guarda so a ultima, por 30 dias (politica de privacidade, 4.7).
library;

import 'dart:async';
import 'dart:math' as math;

/// Quem de fato chama a rota. Em producao, `LocalizacaoDeReferenciaApi.informar`.
typedef InformarLocalizacaoDeReferencia = Future<void> Function({
  required double lat,
  required double lon,
});

/// Um ponto ja arredondado, pronto para sair.
class PontoDeReferencia {
  const PontoDeReferencia(this.lat, this.lon);
  final double lat;
  final double lon;

  @override
  bool operator ==(Object other) =>
      other is PontoDeReferencia && other.lat == lat && other.lon == lon;

  @override
  int get hashCode => Object.hash(lat, lon);
}

/// Decide quando enviar, e envia.
class EnvioDaLocalizacaoDeReferencia {
  EnvioDaLocalizacaoDeReferencia({
    required InformarLocalizacaoDeReferencia informar,
    required bool Function() logado,
  })  : _informar = informar,
        _logado = logado;

  final InformarLocalizacaoDeReferencia _informar;
  final bool Function() _logado;

  /// A partir de quanto deslocamento o ponto novo e enviado de novo na mesma
  /// sessao. O raio do alerta e de 5 km; 1 km de mudanca ja muda quem esta
  /// dentro dele, e menos que isso e ruido de medicao de baixa precisao.
  static const double distanciaRelevanteEmMetros = 1000;

  /// Tres casas decimais: cerca de 110 m na latitude, a mesma ordem da grade
  /// de 100 m que o servidor aplica.
  static const int casasDecimais = 3;

  /// Os limites de `UserLocationInput` no contrato. Fora deles o servidor
  /// recusa com 400, entao o ponto nem sai.
  static const double latMinima = -34;
  static const double latMaxima = 6;
  static const double lonMinima = -74;
  static const double lonMaxima = -32;

  PontoDeReferencia? _ultimoEnviado;
  PontoDeReferencia? _pendente;
  bool _enviando = false;

  /// O ultimo ponto que o servidor aceitou nesta sessao do app, ou nulo.
  PontoDeReferencia? get ultimoEnviado => _ultimoEnviado;

  /// Arredonda a [casasDecimais].
  static PontoDeReferencia arredondar(double lat, double lon) {
    final fator = math.pow(10, casasDecimais).toDouble();
    return PontoDeReferencia(
      (lat * fator).roundToDouble() / fator,
      (lon * fator).roundToDouble() / fator,
    );
  }

  /// Distancia em metros entre dois pontos (haversine).
  static double distanciaEmMetros(PontoDeReferencia a, PontoDeReferencia b) {
    const raioDaTerra = 6371000.0;
    double rad(double graus) => graus * math.pi / 180;
    final dLat = rad(b.lat - a.lat);
    final dLon = rad(b.lon - a.lon);
    final h = math.pow(math.sin(dLat / 2), 2) +
        math.cos(rad(a.lat)) *
            math.cos(rad(b.lat)) *
            math.pow(math.sin(dLon / 2), 2);
    return 2 * raioDaTerra * math.asin(math.min(1, math.sqrt(h)));
  }

  static bool _dentroDoContrato(PontoDeReferencia p) =>
      p.lat >= latMinima &&
      p.lat <= latMaxima &&
      p.lon >= lonMinima &&
      p.lon <= lonMaxima;

  /// O aparelho mediu um ponto. Envia se ha conta e se ele mudou o bastante.
  Future<void> aoObterPonto(double lat, double lon) {
    final ponto = arredondar(lat, lon);
    if (!_dentroDoContrato(ponto)) return Future<void>.value();
    _pendente = ponto;
    return _tentar();
  }

  /// Depois do login: a conta nova ainda nao tem o ponto desta sessao.
  Future<void> aoEntrar() {
    final pendente = _pendente ?? _ultimoEnviado;
    _ultimoEnviado = null;
    _pendente = pendente;
    return _tentar();
  }

  Future<void> _tentar() async {
    if (_enviando) return;
    final ponto = _pendente;
    if (ponto == null || !_logado()) return;
    final anterior = _ultimoEnviado;
    if (anterior != null &&
        distanciaEmMetros(anterior, ponto) < distanciaRelevanteEmMetros) {
      _pendente = null;
      return;
    }
    _enviando = true;
    try {
      await _informar(lat: ponto.lat, lon: ponto.lon);
      _ultimoEnviado = ponto;
      if (_pendente == ponto) _pendente = null;
    } on Object {
      // Fica pendente: a proxima medicao ou o proximo login tenta de novo. A
      // falha nao aparece para a pessoa, que nao pediu nada nesta hora.
    } finally {
      _enviando = false;
    }
    final seguinte = _pendente;
    if (seguinte != null && seguinte != ponto) unawaited(_tentar());
  }
}
