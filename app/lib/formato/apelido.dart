/// O **apelido (`@`)**: a faixa, a normalizacao e as tres sugestoes.
library;

import 'package:flutter/services.dart';

/// O piso da faixa.
const int minimoDoApelido = 5;

/// O teto da faixa. Do normalizado -- que e identico ao digitado, ver o topo.
const int maximoDoApelido = 20;

/// A forma do apelido, **igual nos quatro lugares**.
class FormaDoApelido {
  const FormaDoApelido._();

  /// O MESMO regex do `CHECK`, do `pattern` do contrato e do TypeScript.
  static final RegExp regex = RegExp(r'^[a-z0-9][a-z0-9-]{3,18}[a-z0-9]$');
}

final RegExp _aceitoNoApelido = RegExp(r'[^a-z0-9-]', unicode: true);

/// O apelido normalizado: minusculo e aparado, e nada mais.
String normalizarApelido(String bruto) => bruto.trim().toLowerCase();

/// O valor que vai para a API, ou `null` quando o que foi digitado nao serve.
String? apelidoParaOContrato(String bruto) {
  final normalizado = normalizarApelido(bruto);
  return FormaDoApelido.regex.hasMatch(normalizado) ? normalizado : null;
}

/// O filtro aplicado enquanto se digita.
///
/// Ele descarta o que o apelido nao aceita, e **desde 23/12/2026 diz o que
/// descartou** (cliente: *"com o motivo real do porque nao esta aceitando"*):
/// sem isso, o ponto ou o acento sumia do campo e a pessoa nao sabia por que.
/// Quem mostra a frase e a tela, por [aoDescartar].
class FiltroDeApelido extends TextInputFormatter {
  const FiltroDeApelido({this.aoDescartar});

  /// Chamado com a frase do motivo quando algum caractere foi descartado, e
  /// com `mudouOTexto` dizendo se o campo mudou mesmo assim (se mudou, o
  /// `onChanged` do campo vem logo depois, na mesma edicao).
  final void Function(String motivo, {required bool mudouOTexto})? aoDescartar;

  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue antes,
    TextEditingValue depois,
  ) {
    final minusculo = depois.text.toLowerCase();
    final filtrado = minusculo.replaceAll(_aceitoNoApelido, '');
    final cortado = filtrado.length > maximoDoApelido
        ? filtrado.substring(0, maximoDoApelido)
        : filtrado;
    final aviso = aoDescartar;
    if (aviso != null && filtrado.length != minusculo.length) {
      final descartado = minusculo.runes
          .map(String.fromCharCode)
          .firstWhere((c) => _aceitoNoApelido.hasMatch(c), orElse: () => '');
      if (descartado.isNotEmpty) {
        aviso(
          IdentificadorDoApelido.motivoDoCaractere(descartado),
          mudouOTexto: cortado != antes.text,
        );
      }
    }
    return TextEditingValue(
      text: cortado,
      selection: TextSelection.collapsed(offset: cortado.length),
    );
  }
}

/// A regra do apelido do lado da tela, num lugar so.
class IdentificadorDoApelido {
  const IdentificadorDoApelido._();

  /// A cobranca generica da forma, que so aparece se nenhum motivo mais
  /// preciso casar. **Diz so a faixa**, sem paragrafo de apoio: o cliente
  /// mandou remover textos de apoio das telas em 18/10, e a orientacao de
  /// verdade vem das tres [sugestoes].
  static const String foraDaFaixa =
      'De $minimoDoApelido a $maximoDoApelido caracteres: letras minúsculas, números e hífen.';

  /// A cobranca do campo vazio. **Desde 18/12/2026 o apelido e obrigatorio**
  /// (cliente: "segue com a opcao a"): no cadastro e na tela que o pede a quem
  /// ja tem conta sem apelido (`TelaEscolherApelido`).
  static const String obrigatorio = 'Escolha um apelido.';

  /// A cobranca do apelido curto.
  static const String curtoDemais = 'Use no mínimo $minimoDoApelido caracteres.';

  /// A cobranca do apelido longo. O filtro ja corta em [maximoDoApelido], entao
  /// ela so aparece se o texto chegar por outro caminho.
  static const String longoDemais = 'Use no máximo $maximoDoApelido caracteres.';

  // OS MOTIVOS REAIS (cliente, 23/12/2026: "melhorar tambem a mensagem de erro
  // do apelido, com o motivo real"). Ate entao a palavra reservada, o `bichu` e
  // o apelido tomado davam a mesma frase, de proposito; o cliente reverteu essa
  // escolha. **As frases sao as mesmas de `TEXTOS_DO_APELIDO` em
  // `src/shared/apelido/apelido.ts`**: a tela mostra a do servidor quando ela
  // vem e a daqui quando confere antes de enviar.

  /// Espaco, ponto e sublinhado: o separador do apelido e o hifen.
  static const String semEspaco =
      'Apelido não aceita espaço. Para separar palavras, use hífen.';
  static const String semPonto =
      'Apelido não aceita ponto. Para separar palavras, use hífen.';
  static const String semSublinhado =
      'Apelido não aceita sublinhado (_). Para separar palavras, use hífen.';

  /// O `@` e do produto, nao do apelido.
  static const String semArroba = 'Não precisa do @: escreva só o apelido.';

  /// Acento e cedilha.
  static const String semAcento = 'Sem acento nem ç: use letras de a a z.';

  /// Qualquer outro simbolo.
  static String semSimbolo(String caractere) =>
      'Apelido não aceita “$caractere”. Use letras de a a z, números e hífen.';

  /// Hifen no comeco ou no fim.
  static const String hifenNaPonta = 'O hífen não pode ficar no começo nem no fim.';

  /// Contem `bichu`, escrito assim.
  static const String contemBichu =
      'Apelidos com “bichu” são reservados à equipe do Bichu.';

  /// Contem `bichu` escrito de outro jeito (`b1chu`, `bi-chu`).
  static String contemBichuEscritoDiferente(String trecho) =>
      'Apelidos com “bichu”, mesmo escrito como “$trecho”, são reservados à equipe do Bichu.';

  /// E uma palavra reservada.
  static String reservada(String palavra) =>
      '“$palavra” é uma palavra reservada do Bichu. Escolha outro apelido.';

  /// E parecido com uma palavra reservada (`5uporte`).
  static String parecidaComReservada(String palavra) =>
      'Parecido demais com “$palavra”, uma palavra reservada do Bichu. Escolha outro apelido.';

  /// A frase de quando o servidor recusa sem frase. Nao acontece com o
  /// servidor de hoje, que sempre manda `message`; e a rede de seguranca.
  static const String indisponivel = 'Esse apelido não pôde ser aceito. Tente outro.';

  /// Os codigos do servidor que admitem as tres sugestoes. `too_soon` (a
  /// carencia de 60 dias) fica de fora: sugerir outro apelido nao resolve.
  static const Set<String> codigosComSugestao = <String>{
    'taken',
    'similar',
    'reserved',
    'contains_bichu',
    'format',
    'too_short',
    'too_long',
  };

  static const String _acentuadas = 'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ';

  /// A frase de um caractere que o apelido nao aceita.
  static String motivoDoCaractere(String caractere) {
    if (caractere.trim().isEmpty) return semEspaco;
    if (caractere == '.') return semPonto;
    if (caractere == '_') return semSublinhado;
    if (caractere == '@') return semArroba;
    if (_acentuadas.contains(caractere.toLowerCase())) return semAcento;
    return semSimbolo(caractere);
  }

  static const Map<String, String> _parecidos = <String, String>{
    '0': 'o',
    '1': 'l',
    'i': 'l',
    '5': 's',
    '3': 'e',
  };

  /// As palavras reservadas do plano 4-C.6, **lidas do plano e nao
  /// reinventadas**.
  static const List<String> reservadas = <String>[
    'public', 'media', 'static', 'assets', 'health', 'cartaz', 'login',
    'entrar', 'conta', 'perfil', 'perto', 'achado', 'perdido', 'plaquinha',
    'evento', 'eventos', 'diretorio', 'busca', 'termos', 'privacidade',
    'sobre',
    'bichu', 'oficial', 'equipe', 'suporte', 'atendimento', 'ajuda',
    'moderacao', 'moderador', 'seguranca', 'admin', 'administrador',
    'sistema', 'contato', 'noreply', 'no-reply',
    'verificado', 'validado', 'premium', 'premio', 'recompensa', 'sorteio',
    'ganhador', 'pagamento', 'cobranca',
    'false', 'teste', 'usuario', 'anonimo', 'deleted', 'excluido',
    'undefined',
  ];

  static const String _contidaProibida = 'bichu';

  /// O esqueleto de um apelido: sem hifen e com os parecidos colapsados.
  static String esqueleto(String bruto) {
    final semHifen = normalizarApelido(bruto).replaceAll('-', '');
    final saida = StringBuffer();
    for (final caractere in semHifen.split('')) {
      saida.write(_parecidos[caractere] ?? caractere);
    }
    return saida.toString();
  }

  /// O trecho do digitado que corresponde a `alvo` no esqueleto.
  static String? _trechoNoEsqueleto(String normalizado, String alvo) {
    final origem = <int>[];
    final osso = StringBuffer();
    for (var i = 0; i < normalizado.length; i++) {
      final caractere = normalizado[i];
      if (caractere == '-') continue;
      osso.write(_parecidos[caractere] ?? caractere);
      origem.add(i);
    }
    final inicio = osso.toString().indexOf(alvo);
    if (inicio < 0) return null;
    return normalizado.substring(origem[inicio], origem[inicio + alvo.length - 1] + 1);
  }

  /// A frase da reserva em que o apelido cai, ou `null` quando nao cai.
  static String? motivoDaReserva(String bruto) {
    final normalizado = normalizarApelido(bruto);
    final trecho = _trechoNoEsqueleto(normalizado, esqueleto(_contidaProibida));
    if (trecho != null) {
      return trecho == _contidaProibida
          ? contemBichu
          : contemBichuEscritoDiferente(trecho);
    }
    if (reservadas.contains(normalizado)) return reservada(normalizado);
    final osso = esqueleto(normalizado);
    for (final palavra in reservadas) {
      if (esqueleto(palavra) == osso) return parecidaComReservada(palavra);
    }
    return null;
  }

  /// `true` quando o apelido cai numa palavra reservada.
  static bool ehReservado(String bruto) => motivoDaReserva(bruto) != null;

  /// Tres sugestoes derivadas do que a pessoa digitou.
  static List<String> sugestoes(String bruto) {
    final base = normalizarApelido(bruto)
        .replaceAll(_aceitoNoApelido, '')
        .replaceAll(RegExp(r'^-+|-+$'), '');
    final semente = base.isEmpty
        ? 'pessoa'
        : base.substring(0, base.length > maximoDoApelido - 3 ? maximoDoApelido - 3 : base.length);

    final encontradas = <String>[];
    for (final sufixo in <String>['-01', '-oi', '-10', '-20', '-30', '-40']) {
      if (encontradas.length >= 3) break;
      var candidata = '$semente$sufixo';
      if (candidata.length > maximoDoApelido) {
        candidata = candidata.substring(0, maximoDoApelido);
      }
      candidata = candidata.replaceAll(RegExp(r'-+$'), '');
      while (candidata.length < minimoDoApelido) {
        candidata = '${candidata}0';
      }
      if (FormaDoApelido.regex.hasMatch(candidata) &&
          !ehReservado(candidata) &&
          !encontradas.contains(candidata)) {
        encontradas.add(candidata);
      }
    }
    return encontradas;
  }

  /// A mensagem de recusa com o motivo real, ou `null` quando o apelido passa.
  ///
  /// Primeiro o caractere que nao cabe, depois o tamanho, depois o hifen na
  /// ponta, depois as reservas: a mesma ordem do servidor. **A regra e a de
  /// sempre** ([FormaDoApelido] e as reservadas); so a frase diz qual parte
  /// reprovou.
  static String? recusa(String? bruto) {
    final normalizado = normalizarApelido(bruto ?? '');
    if (!FormaDoApelido.regex.hasMatch(normalizado)) {
      final fora = _aceitoNoApelido.firstMatch(normalizado);
      if (fora != null) return motivoDoCaractere(fora.group(0)!);
      if (normalizado.length < minimoDoApelido) return curtoDemais;
      if (normalizado.length > maximoDoApelido) return longoDemais;
      if (normalizado.startsWith('-') || normalizado.endsWith('-')) {
        return hifenNaPonta;
      }
      return foraDaFaixa;
    }
    return motivoDaReserva(normalizado);
  }

  /// A frase do servidor para o campo `handle`, com as tres sugestoes quando
  /// o motivo admite ([codigosComSugestao]).
  static String doServidor(String? codigo, String? mensagem, String digitado) {
    final frase = mensagem ?? indisponivel;
    if (codigo != null && !codigosComSugestao.contains(codigo)) return frase;
    return comSugestoes(frase, digitado);
  }

  /// `true` quando ha apelido suficiente para o campo nao estar pendente.
  static bool completo(String? bruto) => apelidoParaOContrato(bruto ?? '') != null;

  /// A recusa seguida das tres [sugestoes] derivadas do que foi digitado, que
  /// e como o produto sugere apelido desde 18/10/2026. **Nunca a partir do
  /// nome**: o apelido "nao tem relacao com informacoes pessoais" (cliente).
  static String comSugestoes(String recusa, String digitado) {
    final saidas = sugestoes(digitado);
    if (saidas.isEmpty) return recusa;
    return '$recusa Tente ${saidas.join(', ')}.';
  }

  /// `true` quando o campo esta vazio. Ate 18/12/2026 era um estado valido no
  /// cadastro; desde entao o cadastro o recusa com [obrigatorio].
  static bool vazio(String? bruto) => normalizarApelido(bruto ?? '').isEmpty;
}
