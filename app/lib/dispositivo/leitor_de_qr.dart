/// A fronteira entre o app e a leitura de QR pela camera do aparelho.
library;

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

/// Um simbolo lido pela camera, **ainda cru**.
@immutable
class LeituraDeQr {
  const LeituraDeQr(this.conteudo);

  /// O texto que o simbolo carrega.
  final String conteudo;

  @override
  bool operator ==(Object other) =>
      other is LeituraDeQr && other.conteudo == conteudo;

  @override
  int get hashCode => conteudo.hashCode;

  @override
  String toString() => 'LeituraDeQr($conteudo)';
}

/// A superficie que mostra os quadros da camera ao vivo.
class SuperficieDeLeituraAoVivo extends StatelessWidget {
  const SuperficieDeLeituraAoVivo({
    required this.embarcado,
    required this.child,
    super.key,
  });

  /// Se ha leitura de verdade acontecendo atras deste widget.
  final bool embarcado;

  final Widget child;

  @override
  Widget build(BuildContext context) => child;
}

/// A leitura de QR pela camera.
abstract class LeitorDeQr {
  /// Se **este build** consegue ler QR pela camera.
  bool get embarcado;

  /// O visor ao vivo, ja embrulhado em [SuperficieDeLeituraAoVivo].
  ///
  /// [ativo] diz se a camera deve estar LIGADA. Falso para a camera e a
  /// analise de quadros SEM desmontar o visor, e e o que a tela pede enquanto
  /// outra rota a cobre; verdadeiro de novo, a camera volta. A tela so declara
  /// a intencao: quem liga, desliga e descarta e a porta.
  Widget visor({
    required ValueChanged<LeituraDeQr> aoLer,
    required bool ativo,
  });
}

/// A camera do visor, do jeito que [VisorAoVivo] a enxerga: uma imagem, e tres
/// ordens.
///
/// Existe para a regra de QUANDO ligar e desligar poder ser exercitada em
/// teste. O plugin nao roda em teste de widget, e sem esta costura a regra
/// inteira -- rota coberta, app em segundo plano, saida da tela -- so se
/// conferiria em aparelho.
abstract class CameraDoVisor {
  /// A imagem ao vivo. E chamada a cada reconstrucao, e a camera por tras e
  /// sempre a mesma.
  Widget imagem({required ValueChanged<LeituraDeQr> aoLer});

  /// Liga a camera e a analise. Ja ligada, nao faz nada.
  Future<void> ligar();

  /// Desliga a camera e a analise, podendo ser ligada de novo.
  Future<void> desligar();

  /// Solta tudo. Depois disto a camera nao serve mais.
  Future<void> descartar();
}

/// O visor ao vivo com dono: cria a camera UMA vez, guarda no proprio estado,
/// e a mantem ligada so enquanto ha alguem olhando.
///
/// ## O defeito que esta peca veio fechar (12/12/2026)
///
/// O visor criava um controlador novo DENTRO do `build`, a cada reconstrucao,
/// e ninguem o parava nem o descartava. Como o controlador vinha de fora, o
/// plugin tambem nao registrava o proprio observador de ciclo de vida. O
/// resultado: camera e analise de codigo rodando embaixo da ficha do pet que o
/// leitor acabara de abrir, e com o app em segundo plano.
///
/// ## A regra, inteira
///
/// A camera roda quando as DUAS coisas valem, e so entao:
///
///  - [ativo]: a tela diz que o visor esta a vista (nenhuma rota por cima);
///  - o app esta na frente (`AppLifecycleState.resumed`).
///
/// Qualquer uma caindo, a camera para. As duas de volta, ela liga. Ao sair da
/// arvore, para e e descartada.
///
/// ## Por que as ordens vao em fila
///
/// Ligar a camera leva tempo, e o plugin recusa uma segunda ordem enquanto a
/// primeira anda: `stop()` durante a partida nao faz nada (a camera terminaria
/// ligada) e `start()` durante a partida lanca. A fila executa uma ordem por
/// vez e so decide o que fazer QUANDO chega a vez -- entao cobrir e descobrir a
/// tela depressa nao deixa a camera no estado errado, e nem manda ordem a toa.
class VisorAoVivo extends StatefulWidget {
  const VisorAoVivo({
    required this.aoLer,
    required this.ativo,
    required this.criarCamera,
    super.key,
  });

  /// Recebe cada simbolo lido. Pode trocar entre reconstrucoes: vale sempre o
  /// mais recente.
  final ValueChanged<LeituraDeQr> aoLer;

  /// Se a camera deve estar ligada. Ver [LeitorDeQr.visor].
  final bool ativo;

  /// Cria a camera. E chamada UMA vez, na montagem.
  final CameraDoVisor Function() criarCamera;

  @override
  State<VisorAoVivo> createState() => _EstadoDoVisorAoVivo();
}

class _EstadoDoVisorAoVivo extends State<VisorAoVivo>
    with WidgetsBindingObserver {
  late final CameraDoVisor _camera;

  /// O app esta na frente. Nulo no arranque do binding conta como na frente:
  /// e o estado em que ninguem disse o contrario.
  bool _appNaFrente = true;

  /// O que a ultima ordem EXECUTADA deixou: ligada ou nao.
  bool _ligada = false;

  bool _descartado = false;

  /// A fila das ordens. Nunca carrega erro: cada ordem relata a propria falha
  /// e devolve a vez.
  Future<void> _fila = Future<void>.value();

  bool get _deveRodar => widget.ativo && _appNaFrente;

  @override
  void initState() {
    super.initState();
    _camera = widget.criarCamera();
    final estado = WidgetsBinding.instance.lifecycleState;
    _appNaFrente = estado == null || estado == AppLifecycleState.resumed;
    WidgetsBinding.instance.addObserver(this);
    _acertar();
  }

  @override
  void didUpdateWidget(VisorAoVivo antigo) {
    super.didUpdateWidget(antigo);
    if (antigo.ativo != widget.ativo) _acertar();
  }

  /// O MESMO recorte do plugin quando o controlador e dele: para em
  /// `inactive` (que antecede `hidden` e `paused`) e volta em `resumed`.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final naFrente = state == AppLifecycleState.resumed;
    if (naFrente == _appNaFrente) return;
    _appNaFrente = naFrente;
    _acertar();
  }

  /// Poe na fila uma conferencia: quando chegar a vez, a camera e levada ao
  /// estado que a regra pede NAQUELA hora.
  void _acertar() {
    _naFila(() async {
      if (_descartado) return;
      final quer = _deveRodar;
      if (quer == _ligada) return;
      if (quer) {
        await _camera.ligar();
      } else {
        await _camera.desligar();
      }
      _ligada = quer;
    });
  }

  void _naFila(Future<void> Function() ordem) {
    _fila = _fila.then((_) async {
      try {
        await ordem();
      } on Object catch (erro, pilha) {
        FlutterError.reportError(
          FlutterErrorDetails(
            exception: erro,
            stack: pilha,
            library: 'dispositivo/leitor_de_qr',
            context: ErrorDescription('ao ligar ou desligar a camera do visor'),
          ),
        );
      }
    });
  }

  void _entregar(LeituraDeQr leitura) {
    if (!mounted) return;
    widget.aoLer(leitura);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _descartado = true;
    final camera = _camera;
    // Atras do que ainda estiver na fila: uma partida em curso termina antes,
    // e so entao a camera e parada e solta. `desligar` vai sempre, mesmo com a
    // camera ja parada -- parar duas vezes nao custa, e deixar de parar custa
    // a camera acesa depois de a tela sair.
    _naFila(() async {
      try {
        await camera.desligar();
      } finally {
        await camera.descartar();
      }
    });
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _camera.imagem(aoLer: _entregar);
}

/// O build que **nao le QR** -- e o duble dos alvos sem camera.
class LeitorDeQrNaoEmbarcado implements LeitorDeQr {
  const LeitorDeQrNaoEmbarcado();

  @override
  bool get embarcado => false;

  @override
  Widget visor({
    required ValueChanged<LeituraDeQr> aoLer,
    required bool ativo,
  }) {
    throw StateError(
      'REPROVA: a tela pediu o visor de um leitor que nao existe neste build. '
      'Quem chama `visor()` confere `embarcado` antes; desenhar moldura sem '
      'camera atras e exatamente o defeito que o cliente achou em aparelho '
      'fisico em 22/09/2026 (BICHUS-220).',
    );
  }
}

/// O leitor de verdade, pela camera do aparelho (BICHUS-54).
class LeitorDeQrDoAparelho implements LeitorDeQr {
  const LeitorDeQrDoAparelho();

  /// Camera ao vivo so existe onde ha aparelho.
  static bool get plataformaTemLeitor =>
      defaultTargetPlatform == TargetPlatform.android ||
      defaultTargetPlatform == TargetPlatform.iOS;

  @override
  bool get embarcado => plataformaTemLeitor;

  @override
  Widget visor({
    required ValueChanged<LeituraDeQr> aoLer,
    required bool ativo,
  }) {
    if (!embarcado) {
      return const LeitorDeQrNaoEmbarcado().visor(aoLer: aoLer, ativo: ativo);
    }
    return SuperficieDeLeituraAoVivo(
      embarcado: true,
      child: VisorAoVivo(
        aoLer: aoLer,
        ativo: ativo,
        criarCamera: _CameraDoPlugin.new,
      ),
    );
  }
}

/// A camera de verdade: um `MobileScannerController` so, do comeco ao fim.
///
/// **`autoStart: false`, e e de proposito.** Com ele ligado o widget do plugin
/// liga a camera sozinho ao montar e a desliga ao desmontar, e haveria dois
/// donos da mesma camera. E o arranjo que o README do plugin (7.4.2, secao
/// `Lifecycle changes`) manda usar para quem cuida do ciclo de vida: o
/// controlador nasce parado, e quem o criou chama `start`, `stop` e `dispose`.
class _CameraDoPlugin implements CameraDoVisor {
  final MobileScannerController _controlador = MobileScannerController(
    autoStart: false,
    formats: const <BarcodeFormat>[BarcodeFormat.qrCode],
    detectionSpeed: DetectionSpeed.normal,
  );

  @override
  Widget imagem({required ValueChanged<LeituraDeQr> aoLer}) {
    // O widget do plugin assina `onDetect` UMA vez, na montagem dele, e ignora
    // o das reconstrucoes seguintes. Por isso [aoLer] tem de ser estavel -- e
    // e: quem o passa e [VisorAoVivo], que entrega sempre ao mais recente.
    return MobileScanner(
      fit: BoxFit.cover,
      controller: _controlador,
      onDetect: (captura) {
        for (final codigo in captura.barcodes) {
          final conteudo = codigo.rawValue;
          if (conteudo == null || conteudo.isEmpty) continue;
          aoLer(LeituraDeQr(conteudo));
          return;
        }
      },
    );
  }

  /// `start` relata a falha de camera pelo proprio estado do controlador (o
  /// widget do plugin a desenha). O que ele LANCA e outra coisa: controlador
  /// descartado, ou widget que nao montou a tempo. Nenhum dos dois tem conserto
  /// aqui, e nenhum pode derrubar a tela.
  @override
  Future<void> ligar() async {
    try {
      await _controlador.start();
    } on MobileScannerException catch (erro) {
      debugPrint('A camera do leitor nao ligou: ${erro.errorCode.name}');
    }
  }

  @override
  Future<void> desligar() async {
    try {
      await _controlador.stop();
    } on MobileScannerException catch (erro) {
      debugPrint('A camera do leitor nao desligou: ${erro.errorCode.name}');
    }
  }

  @override
  Future<void> descartar() => _controlador.dispose();
}
