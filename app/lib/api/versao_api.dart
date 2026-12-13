import 'api_client.dart';
import 'falhas.dart';

/// `#/components/schemas/AppVersionStatus/properties/verdict` do contrato: o
/// veredito do servidor sobre ESTA versao do aplicativo.
///
/// ## Por que ANCORADO, e nao `/// Local:`
///
/// O valor VEM do servidor, no campo `verdict` de `getAppVersionStatus`, e a
/// lista e fechada na spec. Ate 12/12/2026 este enum era pelado e a traducao
/// morava num mapa solto em [VersaoApi]: o portao de conformidade nao via os
/// tres literais, e um veredito renomeado no contrato nao reprovava nada. Aqui
/// o custo do silencio e o pior possivel, porque veredito que o app nao
/// reconhece vira [liberado]: `update_required` renomeado deixaria de fechar
/// a versao que o servidor mandou fechar, sem erro em lugar nenhum.
///
/// O codigo de fio fica na constante porque o portao compara o primeiro
/// literal de cada uma com a lista do contrato, e enum ancorado sem literal
/// reprova em `enum-sem-valores-lidos`.
enum VereditoDeVersao {
  /// Esta versao serve. **E o valor de toda ausencia e de toda falha.**
  liberado('supported'),

  /// Ha versao nova e esta ainda funciona.
  recomendado('update_recommended'),

  /// Esta versao nao serve mais.
  bloqueado('update_required');

  const VereditoDeVersao(this.codigo);

  /// O valor que chega em `verdict`.
  final String codigo;

  /// Devolve **nulo para veredito desconhecido**, e nao um valor de queda:
  /// quem decide o que o desconhecido significa e [VersaoApi.consultar], num
  /// lugar so, e la ele e [liberado].
  static VereditoDeVersao? porCodigo(String codigo) {
    for (final veredito in VereditoDeVersao.values) {
      if (veredito.codigo == codigo) return veredito;
    }
    return null;
  }
}

/// O que o portao de versao recebeu do servidor.
class RespostaDeVersao {
  const RespostaDeVersao({
    required this.veredito,
    this.loja,
    this.servidorRespondeu = true,
  });

  /// O veredito LIBERADO, sem loja.
  const RespostaDeVersao.liberado()
      : veredito = VereditoDeVersao.liberado,
        loja = null,
        servidorRespondeu = true;

  /// LIBERADO **e nao houve servidor do outro lado**.
  const RespostaDeVersao.semResposta()
      : veredito = VereditoDeVersao.liberado,
        loja = null,
        servidorRespondeu = false;

  final VereditoDeVersao veredito;

  /// Houve um servidor do outro lado desta pergunta.
  final bool servidorRespondeu;

  /// Para onde mandar a pessoa.
  final Uri? loja;
}

/// A consulta ao veredito de versao (`getAppVersionStatus`).
class VersaoApi {
  const VersaoApi(this._api);

  final ApiClient _api;

  static const String caminho = '/app/version-status';

  /// Pergunta o veredito. **Nunca lanca, e nunca bloqueia por falha.**
  Future<RespostaDeVersao> consultar({
    required String plataforma,
    required String? versao,
  }) async {
    if (versao == null || versao.isEmpty) return const RespostaDeVersao.liberado();
    try {
      final json = await _api.get(
        caminho,
        query: <String, String>{'platform': plataforma, 'version': versao},
        exigeToken: false,
      );
      final bruto = json['verdict'];
      if (bruto is! String) return const RespostaDeVersao.liberado();
      final veredito =
          VereditoDeVersao.porCodigo(bruto) ?? VereditoDeVersao.liberado;
      if (veredito == VereditoDeVersao.liberado) {
        return const RespostaDeVersao.liberado();
      }
      return RespostaDeVersao(veredito: veredito, loja: _loja(json['store_url']));
    } on FalhaDeConexao {
      return const RespostaDeVersao.semResposta();
    } on FalhaDeTempo {
      return const RespostaDeVersao.semResposta();
    } on Object {
      return const RespostaDeVersao.liberado();
    }
  }

  static Uri? _loja(Object? bruto) {
    if (bruto is! String || bruto.isEmpty) return null;
    final uri = Uri.tryParse(bruto);
    if (uri == null || uri.scheme != 'https' || uri.host.isEmpty) return null;
    return uri;
  }
}
