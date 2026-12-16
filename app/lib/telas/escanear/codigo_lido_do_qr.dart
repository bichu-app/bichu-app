/// O que separa o endereco da plaquinha do Bichu de qualquer outro QR do
/// mundo.
///
/// **16/12/2026:** o app deixou de RESOLVER codigo de tag -- a plaquinha virou
/// NFC, encostar o celular abre `{WEB_BASE_URL}/t/{codigo}` no navegador, e o
/// leitor de camera passou a ler so convite de conexao. Esta triagem continua
/// viva, e com um proposito so: quando alguem mira a coleira em vez do convite,
/// `TelaLeitorDeQr` precisa saber que o que entrou no visor E do Bichu, para
/// dizer `ePlaquinhaNaoConvite` em vez de `naoEDoBichu`. O que saiu com a
/// digitacao foi o DIAGNOSTICO de forma (`FormaDoCodigo`, a contagem de
/// simbolos e a mascara), que so servia ao campo de 16 caracteres.
library;

/// O caminho que a URL da tag sempre tem, e so ele.
const String segmentoDaTag = 't';

/// O hospedeiro de producao, e a raiz dos subdominios aceitos.
const String hospedeiroDoBichu = 'bichu.app';

/// Quantos simbolos tem um codigo de tag.
const int simbolosDoCodigoDeTag = 16;

/// Os 32 simbolos do Crockford Base32 **mais** `I`, `L` e `O`, que o servidor
/// substitui por `1`, `1` e `0`. `U` e o unico alfanumerico de fora: ele nao
/// tem substituicao em Crockford e nunca aparece num codigo emitido.
final RegExp _aceitosNoCodigo = RegExp('[0-9A-TV-Z]');

/// Extrai o codigo da tag de um QR lido, ou **nulo quando o QR nao e do
/// Bichu**.
String? codigoDeTagDoQr(String conteudo, {required Uri apiBaseUrl}) {
  final bruto = conteudo.trim();
  if (bruto.isEmpty) return null;

  final endereco = _comoUri(bruto);
  if (endereco == null) return null;
  if (!_hospedeiroEDoBichu(endereco.host, apiBaseUrl: apiBaseUrl)) return null;

  final trechos = endereco.pathSegments
      .where((trecho) => trecho.isNotEmpty)
      .toList(growable: false);
  if (trechos.length != 2) return null;
  if (trechos.first.toLowerCase() != segmentoDaTag) return null;

  final codigo = Uri.decodeComponent(trechos[1]);
  return temFormaDeCodigoDeTag(codigo) ? codigo : null;
}

/// Se [texto] tem a **forma** de um codigo de tag: 16 simbolos do alfabeto
/// tolerante, com ou sem separador, em qualquer caixa.
bool temFormaDeCodigoDeTag(String texto) {
  var simbolos = 0;
  for (final caractere in texto.toUpperCase().split('')) {
    if (caractere == '-' || caractere == ' ' || caractere == '.') continue;
    if (!_aceitosNoCodigo.hasMatch(caractere)) return false;
    simbolos += 1;
  }
  return simbolos == simbolosDoCodigoDeTag;
}

Uri? _comoUri(String bruto) {
  final tentativa = Uri.tryParse(bruto);
  if (tentativa != null && tentativa.hasScheme && tentativa.host.isNotEmpty) {
    return tentativa;
  }
  final comEsquema = Uri.tryParse('https://$bruto');
  if (comEsquema == null || comEsquema.host.isEmpty) return null;
  return comEsquema;
}

bool _hospedeiroEDoBichu(String host, {required Uri apiBaseUrl}) {
  final alvo = host.toLowerCase();
  if (alvo == hospedeiroDoBichu) return true;
  if (alvo.endsWith('.$hospedeiroDoBichu')) return true;
  final daApi = apiBaseUrl.host.toLowerCase();
  return daApi.isNotEmpty && alvo == daApi;
}
