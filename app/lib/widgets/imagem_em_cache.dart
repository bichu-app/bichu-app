import 'dart:async';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:http/http.dart' as http;

import '../api/cache_de_imagens.dart';

/// O QUE BUSCA OS BYTES PELA REDE quando o cache nao tem.
typedef BuscadorDeBytes = Future<Uint8List?> Function(String url);

/// **UM CLIENTE HTTP PARA TODAS AS IMAGENS, E COM PRAZO** (12/12/2026).
///
/// Ate esta data cada imagem saia por `http.get` de nivel superior, que cria
/// um cliente, faz a requisicao e o fecha: um aperto de mao TCP e TLS novo por
/// miniatura, todas do mesmo servidor, e nenhuma com prazo. Conexao parada
/// deixava a moldura esperando para sempre.
///
/// O cliente daqui vive enquanto o buscador vive, e e ele que guarda as
/// conexoes abertas entre uma imagem e a seguinte. A forma e a do `ApiClient`:
/// cliente injetavel, [tempoLimite] no construtor e o mesmo teto de 20
/// segundos, contado ate o ultimo byte do corpo.
///
/// **Falha de rede e prazo estourado devolvem nulo**, como o status diferente
/// de 200 ja devolvia. Nulo e o desfecho que [ImagemEmCache] trata por
/// inteiro: tira a entrada do cache em memoria e deixa a proxima pintura
/// tentar de novo. Uma excecao solta so teria esse tratamento enquanto o
/// provedor estivesse embrulhado num `ResizeImage`.
class BuscadorDeImagensPelaRede {
  BuscadorDeImagensPelaRede({
    http.Client? cliente,
    this.tempoLimite = const Duration(seconds: 20),
  }) : _cliente = cliente ?? http.Client();

  final http.Client _cliente;

  final Duration tempoLimite;

  /// Os bytes de [url], ou **nulo** quando eles nao chegam, seja qual for o
  /// motivo.
  Future<Uint8List?> buscar(String url) async {
    final uri = Uri.tryParse(url);
    if (uri == null || uri.host.isEmpty) return null;
    try {
      final resposta = await _cliente.get(uri).timeout(tempoLimite);
      if (resposta.statusCode != 200) return null;
      if (resposta.bodyBytes.isEmpty) return null;
      return resposta.bodyBytes;
    } on TimeoutException {
      return null;
    } on SocketException {
      return null;
    } on TlsException {
      return null;
    } on http.ClientException {
      return null;
    }
  }
}

/// O buscador de producao: **um so para o processo**, criado no primeiro uso.
/// Mora aqui, e nao num campo do widget, porque o padrao de um construtor
/// `const` tem de ser uma funcao de nivel superior.
final BuscadorDeImagensPelaRede _buscadorDoAplicativo = BuscadorDeImagensPelaRede();

Future<Uint8List?> _buscarPelaRede(String url) => _buscadorDoAplicativo.buscar(url);

/// **O CACHE DE IMAGEM NO ESCOPO DA ARVORE.**
class CacheDeImagensDoAplicativo extends InheritedWidget {
  const CacheDeImagensDoAplicativo({
    required this.cache,
    required super.child,
    this.buscador = _buscarPelaRede,
    super.key,
  });

  final CacheDeImagensNoAparelho cache;

  /// Como os bytes chegam na primeira vez.
  final BuscadorDeBytes buscador;

  /// O cache do escopo, ou **nulo quando nao ha**.
  static CacheDeImagensDoAplicativo? talvezDe(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<CacheDeImagensDoAplicativo>();

  @override
  bool updateShouldNotify(CacheDeImagensDoAplicativo anterior) =>
      cache != anterior.cache || buscador != anterior.buscador;
}

/// **UM `ImageProvider` QUE LE O DISCO ANTES DA REDE.**
@immutable
class ImagemEmCache extends ImageProvider<ImagemEmCache> {
  const ImagemEmCache({
    required this.url,
    required this.chave,
    required this.cache,
    required this.buscador,
  });

  /// De onde buscar quando o disco nao tem.
  final String url;

  final ChaveDeImagem chave;
  final CacheDeImagensNoAparelho cache;
  final BuscadorDeBytes buscador;

  @override
  Future<ImagemEmCache> obtainKey(ImageConfiguration configuration) =>
      SynchronousFuture<ImagemEmCache>(this);

  @override
  ImageStreamCompleter loadImage(ImagemEmCache key, ImageDecoderCallback decode) {
    return MultiFrameImageStreamCompleter(
      codec: key._carregar(decode),
      scale: 1,
      debugLabel: key.chave.toString(),
      informationCollector: () => <DiagnosticsNode>[
        DiagnosticsProperty<ImageProvider<Object>>('Provedor', key),
        DiagnosticsProperty<String>('Chave', key.chave.caminhoRelativo),
      ],
    );
  }

  Future<ui.Codec> _carregar(ImageDecoderCallback decode) async {
    final doDisco = await cache.ler(chave);
    if (doDisco != null) {
      return decode(await ui.ImmutableBuffer.fromUint8List(doDisco));
    }
    final bytes = await buscador(url);
    if (bytes == null) {
      scheduleMicrotask(() => PaintingBinding.instance.imageCache.evict(this));
      throw ImagemNaoChegou(url);
    }
    unawaited(cache.gravar(chave, bytes));
    return decode(await ui.ImmutableBuffer.fromUint8List(bytes));
  }

  @override
  bool operator ==(Object other) =>
      other is ImagemEmCache && other.chave == chave && other.cache == cache;

  @override
  int get hashCode => Object.hash(chave, cache);

  @override
  String toString() => 'ImagemEmCache(${chave.caminhoRelativo})';
}

/// A falha de rede com a URL dentro, para o `errorBuilder` e para o log.
class ImagemNaoChegou implements Exception {
  const ImagemNaoChegou(this.url);

  final String url;

  @override
  String toString() => 'ImagemNaoChegou: os bytes de $url nao chegaram.';
}
