import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:isolate';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';

/// O que a varredura devolve de cada arquivo: caminho, tamanho e o carimbo de
/// ultimo uso. O carimbo vem junto para que a ordenacao do despejo nunca
/// precise voltar ao disco.
typedef _Achado = ({String caminho, int bytes, DateTime modificado});

/// **O CACHE DE IMAGEM NO APARELHO** (BICHUS-296, cliente 26/10/2026: *"um
/// cache local no device do usuario para as imagens"*).
///
/// ## NADA DE I/O SINCRONO NA THREAD DE UI (12/12/2026)
///
/// Ate esta data cada `gravar` listava a pasta inteira e pedia o tamanho de
/// cada arquivo, tudo sincrono, e acima do teto ordenava lendo o carimbo
/// DENTRO do comparador. Com mil ou duas mil miniaturas isso era uma listagem
/// recursiva mais N consultas por imagem gravada, na thread que desenha.
///
/// O desenho de agora:
///
/// - **o total mora na memoria** ([_total]). Uma varredura por sessao, na
///   primeira gravacao, e dali em diante soma ao gravar e subtrai ao despejar.
///   Quem substitui um arquivo desconta o tamanho do que saiu;
/// - **a varredura roda em outro isolado** ([_varrer]). As chamadas sincronas
///   de [_arquivosDe] sao as unicas do arquivo e so executam la: `ler`,
///   `gravar` e o despejo nao tem nenhuma na thread de UI;
/// - **o despejo so roda acima do teto, e desce ate [marcaDeDespejo]**. Os
///   carimbos sao lidos uma vez, na varredura, antes de ordenar;
/// - **uma mutacao do disco por vez** ([_emFila]). Duas gravacoes simultaneas
///   nao fazem a conta do total sobre o mesmo valor, e nunca ha dois despejos
///   correndo juntos. `ler` nao entra na fila: a troca por `rename` e atomica.
///
/// O total supoe **uma instancia por pasta**, que e o que o `main` monta. O
/// que outra coisa gravar ou apagar na pasta por fora so entra na conta na
/// varredura seguinte, e todo despejo faz uma.
class CacheDeImagensNoAparelho {
  CacheDeImagensNoAparelho({
    required this.pasta,
    this.tetoDeBytes = tetoPadraoDeBytes,
  });

  /// Como chegar a pasta de cache.
  final Future<Directory> Function() pasta;

  /// O TETO EM BYTES, e de onde sai o numero.
  final int tetoDeBytes;

  static const int tetoPadraoDeBytes = 32 * 1024 * 1024;

  /// **ATE ONDE O DESPEJO DESCE: 80% DO TETO.**
  ///
  /// Parar no proprio teto deixaria o cache encostado nele, e cada gravacao
  /// seguinte pagaria um despejo inteiro, que e uma varredura da pasta. Com
  /// 80%, cada despejo abre uma folga de um quinto do teto (6,4 MB no teto
  /// padrao, centenas de miniaturas) antes do proximo, e o cache nunca guarda
  /// menos de quatro quintos do que o teto permite. Mais baixo jogaria fora
  /// imagem boa que a rede teria de trazer de novo; mais alto voltaria a
  /// despejar a cada punhado de gravacoes.
  int get marcaDeDespejo => tetoDeBytes * 4 ~/ 5;

  Future<Directory>? _raiz;

  /// Os bytes que o cache ocupa, ou **nulo enquanto ninguem mediu** (antes da
  /// primeira varredura, e depois de apagar uma pasta).
  int? _total;

  /// A ponta da fila das mutacoes. Nunca completa com erro.
  Future<void> _fila = Future<void>.value();

  Future<Directory> _raizDoCache() {
    return _raiz ??= pasta().then(
      (base) => Directory('${base.path}/imagens-bichu').create(recursive: true),
    );
  }

  /// Os bytes guardados, ou **nulo** quando nao ha nada para esta chave.
  ///
  /// Arquivo ausente chega aqui como `FileSystemException` da propria leitura:
  /// perguntar antes se ele existe seria uma ida a mais ao disco em todo
  /// acerto, que e o caminho que este cache existe para encurtar.
  Future<Uint8List?> ler(ChaveDeImagem chave) async {
    try {
      final arquivo = File('${(await _raizDoCache()).path}/${chave.caminhoRelativo}');
      final bytes = await arquivo.readAsBytes();
      if (bytes.isEmpty) return null;
      try {
        await arquivo.setLastModified(DateTime.now());
      } on FileSystemException {
        // Carimbo que nao avanca degrada o despejo para FIFO.
      }
      return bytes;
    } on FileSystemException {
      return null;
    }
  }

  /// Guarda [bytes] para [chave], **ou recusa**.
  Future<bool> gravar(ChaveDeImagem chave, Uint8List bytes) async {
    if (!chave.pronta) return false;
    if (bytes.isEmpty || bytes.length > tetoDeBytes) return false;
    return _emFila(() async {
      try {
        final raiz = await _raizDoCache();
        final antes = await _totalConhecido(raiz);
        final arquivo = File('${raiz.path}/${chave.caminhoRelativo}');
        await arquivo.parent.create(recursive: true);
        // O que ja esta la com este nome sai na troca: sem descontar, gravar a
        // mesma imagem duas vezes contaria em dobro.
        final substituido = await _tamanhoDe(arquivo);
        final parcial = File('${arquivo.path}.parcial');
        await parcial.writeAsBytes(bytes, flush: true);
        await parcial.rename(arquivo.path);
        final depois = antes + bytes.length - substituido;
        _total = depois;
        if (depois > tetoDeBytes) {
          await _despejar(raiz, poupar: arquivo.path);
        }
        return true;
      } on FileSystemException {
        return false;
      }
    });
  }

  /// **APAGA DO DISCO AS FOTOS DAQUELA PESSOA.** Chamado ao desfazer conexao e
  /// ao bloquear.
  Future<void> esquecerPessoa(String apelido) =>
      _apagarPasta('${ChaveDeImagem.pastaDePessoas}/${ChaveDeImagem.resumoDe(apelido)}');

  /// **APAGA DO DISCO A FOTO DE TODA PESSOA.** Esta em `limpezasAoSair`.
  Future<void> esquecerTodasAsPessoas() => _apagarPasta(ChaveDeImagem.pastaDePessoas);

  /// Quantos bytes o cache ocupa agora, **pela conta em memoria**: nao mede o
  /// disco de novo, salvo quando ninguem mediu ainda.
  Future<int> bytesEmDisco() {
    return _emFila(() async {
      try {
        return await _totalConhecido(await _raizDoCache());
      } on FileSystemException {
        return 0;
      }
    });
  }

  /// Apagar entra na MESMA fila das gravacoes, e isso e regra de privacidade
  /// antes de ser de conta: toda gravacao pedida antes de `esquecerPessoa`
  /// termina antes dele e sai junto. Fora da fila, uma gravacao em voo
  /// recriaria a pasta logo depois de ela ser apagada.
  ///
  /// O total nao e descontado aqui, e sim esquecido: medir a pasta antes de
  /// apagar poria uma varredura, e a falha dela, na frente da remocao. A
  /// proxima gravacao mede de novo.
  Future<void> _apagarPasta(String relativo) {
    return _emFila(() async {
      try {
        final dir = Directory('${(await _raizDoCache()).path}/$relativo');
        if (await dir.exists()) {
          _total = null;
          await dir.delete(recursive: true);
        }
      } on FileSystemException {
        // Pasta que nao sai nao e motivo para derrubar o logout nem o desfazer.
      }
    });
  }

  /// Poe [tarefa] atras de toda mutacao ja pedida. O erro dela vai para quem a
  /// pediu e nao trava a fila.
  Future<T> _emFila<T>(Future<T> Function() tarefa) {
    final resultado = _fila.then((_) => tarefa());
    _fila = resultado.then<void>((_) {}, onError: (Object _) {});
    return resultado;
  }

  /// So e chamado de dentro da fila, entao nunca ha duas varreduras juntas.
  Future<int> _totalConhecido(Directory raiz) async {
    return _total ??= _somaDe(await _varrer(raiz.path));
  }

  Future<int> _tamanhoDe(File arquivo) async {
    try {
      return await arquivo.length();
    } on FileSystemException {
      return 0;
    }
  }

  /// Tira o menos recentemente usado ate o total caber em [marcaDeDespejo].
  ///
  /// A varredura daqui tambem **acerta a conta**: o total passa a ser o que o
  /// disco tem, e nao o que a memoria supunha.
  ///
  /// [poupar] e o arquivo que acabou de ser gravado. Ele nunca sai, mesmo
  /// maior que a marca ou empatado no carimbo com os antigos (ha sistema de
  /// arquivos que carimba por segundo): `gravar` nao devolve verdadeiro sobre
  /// um arquivo que ele mesmo apagou. Como nenhum arquivo passa do teto, o
  /// total termina dentro dele do mesmo jeito.
  Future<void> _despejar(Directory raiz, {required String poupar}) async {
    final achados = await _varrer(raiz.path);
    var total = _somaDe(achados);
    _total = total;
    achados.sort((a, b) {
      final porUso = a.modificado.compareTo(b.modificado);
      return porUso != 0 ? porUso : a.caminho.compareTo(b.caminho);
    });
    for (final achado in achados) {
      if (total <= marcaDeDespejo) return;
      if (achado.caminho == poupar) continue;
      try {
        await File(achado.caminho).delete();
        total -= achado.bytes;
      } on PathNotFoundException {
        // Ja nao estava la: sai da conta do mesmo jeito.
        total -= achado.bytes;
      } on FileSystemException {
        // Arquivo que outra coisa esta lendo fica.
      }
      _total = total;
    }
  }

  static int _somaDe(List<_Achado> achados) =>
      achados.fold<int>(0, (soma, achado) => soma + achado.bytes);

  /// **A VARREDURA, FORA DA THREAD DE UI.** Metodo estatico e sem variavel
  /// local de proposito: a funcao que atravessa para o outro isolado leva
  /// consigo tudo o que enxerga, e aqui ela so enxerga uma cadeia.
  static Future<List<_Achado>> _varrer(String raiz) =>
      Isolate.run(() => _arquivosDe(raiz)).onError<IsolateSpawnException>(
        // Isolado que nao sobe vira a falha de disco que quem chama ja tolera,
        // em vez de um erro solto de uma gravacao que ninguem espera.
        (erro, _) => throw FileSystemException(erro.message, raiz),
      );

  /// **SO RODA DENTRO DE [_varrer].** Um `stat` por arquivo traz tamanho e
  /// carimbo juntos.
  static List<_Achado> _arquivosDe(String raiz) {
    final dir = Directory(raiz);
    if (!dir.existsSync()) return <_Achado>[];
    final achados = <_Achado>[];
    for (final entidade in dir.listSync(recursive: true)) {
      if (entidade is! File || entidade.path.endsWith('.parcial')) continue;
      final estado = entidade.statSync();
      // Arquivo que sumiu entre a listagem e a consulta.
      if (estado.type != FileSystemEntityType.file) continue;
      achados.add((caminho: entidade.path, bytes: estado.size, modificado: estado.modified));
    }
    return achados;
  }
}

/// **A IDENTIDADE ESTAVEL DE UMA IMAGEM**, e o escopo de privacidade dela.
class ChaveDeImagem {
  const ChaveDeImagem._({
    required this.identidade,
    required this.pronta,
    this.apelido,
  });

  /// **UMA IMAGEM PUBLICA**: foto de pet, cartaz de perdido, capa de encontro,
  /// item do catalogo da `Loja`, logo e faixa do profissional.
  static ChaveDeImagem? publica(String url, {bool pronta = true}) {
    final identidade = _caminhoDe(url);
    if (identidade == null) return null;
    return ChaveDeImagem._(identidade: identidade, pronta: pronta);
  }

  /// **A FOTO DE UMA PESSOA**, com a identidade dela na chave.
  static ChaveDeImagem? dePessoa(String url, {required String? apelido, bool pronta = true}) {
    final identidade = _caminhoDe(url);
    if (identidade == null) return null;
    final dono = apelido?.trim();
    if (dono == null || dono.isEmpty) return null;
    return ChaveDeImagem._(identidade: identidade, pronta: pronta, apelido: dono);
  }

  static String? _caminhoDe(String url) {
    if (url.isEmpty) return null;
    final uri = Uri.tryParse(url);
    if (uri == null) return null;
    final caminho = uri.path;
    if (caminho.isEmpty || caminho == '/') return null;
    return caminho;
  }

  /// A chave do objeto no armazenamento.
  final String identidade;

  /// O apelido da pessoa de quem e esta foto, ou nulo para imagem publica.
  final String? apelido;

  /// A imagem esta `ready`? Falsa impede a gravacao -- ver
  /// [CacheDeImagensNoAparelho.gravar].
  final bool pronta;

  static const String pastaDePessoas = 'pessoa';
  static const String pastaPublica = 'publica';

  /// O nome do arquivo sob a raiz do cache.
  String get caminhoRelativo {
    final dono = apelido;
    if (dono == null) {
      return '$pastaPublica/${resumoDe('$pastaPublica\n$identidade')}';
    }
    return '$pastaDePessoas/${resumoDe(dono)}/'
        '${resumoDe('$pastaDePessoas\n$dono\n$identidade')}';
  }

  /// SHA-256 em hexadecimal.
  static String resumoDe(String texto) => sha256.convert(utf8.encode(texto)).toString();

  @override
  bool operator ==(Object other) =>
      other is ChaveDeImagem &&
      other.identidade == identidade &&
      other.apelido == apelido &&
      other.pronta == pronta;

  @override
  int get hashCode => Object.hash(identidade, apelido, pronta);

  @override
  String toString() => 'ChaveDeImagem($caminhoRelativo)';
}
