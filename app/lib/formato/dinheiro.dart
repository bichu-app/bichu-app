/// O **unico** lugar do app que escreve dinheiro.
library;

String _comMilhar(int inteiros) {
  final digitos = inteiros.toString();
  final buffer = StringBuffer();
  for (var i = 0; i < digitos.length; i++) {
    if (i > 0 && (digitos.length - i) % 3 == 0) buffer.write('.');
    buffer.write(digitos[i]);
  }
  return buffer.toString();
}

/// Centavos para o texto do produto, com `R$`.
String reaisEmTexto(int centavos, {bool centavosRedondos = true}) {
  final negativo = centavos < 0;
  final absoluto = centavos.abs();
  final inteiros = _comMilhar(absoluto ~/ 100);
  final resto = absoluto % 100;
  final sinal = negativo ? '-' : '';
  if (resto == 0 && !centavosRedondos) return '${sinal}R\$ $inteiros';
  return '${sinal}R\$ $inteiros,${resto.toString().padLeft(2, '0')}';
}

/// Centavos para `R$ 1.249,90`, a forma da Loja: sempre dois digitos de
/// centavo.
String formatarReais(int centavos) => reaisEmTexto(centavos);

/// O teto de `AdminEventPrice.amount` no contrato, em centavos (R$ 1.000.000).
const int tetoDoValorEmCentavos = 100000000;

/// O que a pessoa digita no campo de valor, em centavos: `25`, `25,5`,
/// `25,50` e `1.250,00`. Nulo para o que nao e valor, para zero e para o que
/// passa do teto do contrato.
///
/// **A virgula e o separador de centavos**, como se escreve no Brasil; o ponto
/// so vale como separador de milhar, em grupos de tres. `25.50` e nulo, e nao
/// 2.550: adivinhar a intencao de quem digitou seria publicar um preco que a
/// pessoa nao escreveu.
int? centavosDoTexto(String texto) {
  final limpo = texto.replaceAll('R\$', '').replaceAll(' ', '').trim();
  final forma = RegExp(r'^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$');
  final casou = forma.firstMatch(limpo);
  if (casou == null) return null;
  final inteiros = int.tryParse(casou.group(1)!.replaceAll('.', ''));
  if (inteiros == null) return null;
  final fracao = casou.group(2);
  final centavos =
      fracao == null ? 0 : int.parse(fracao.length == 1 ? '${fracao}0' : fracao);
  final total = inteiros * 100 + centavos;
  if (total < 1 || total > tetoDoValorEmCentavos) return null;
  return total;
}
