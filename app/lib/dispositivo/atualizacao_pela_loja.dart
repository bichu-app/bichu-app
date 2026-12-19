import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:in_app_update/in_app_update.dart';

/// O que a loja disse sobre ESTE aparelho, numa consulta.
///
/// O valor de toda ausencia e de toda falha e [SituacaoNaLoja.nada]: iOS,
/// Android instalado fora da Play (APK de homologacao, debug) e a API do Play
/// que nao respondeu caem todos aqui, e daqui nao sai aviso nenhum.
@immutable
class SituacaoNaLoja {
  const SituacaoNaLoja({
    this.haVersaoNova = false,
    this.flexivelPermitida = false,
    this.imediataPermitida = false,
    this.jaBaixada = false,
  });

  /// Nada a fazer.
  const SituacaoNaLoja.nada() : this();

  /// A Play tem um `versionCode` acima do instalado.
  final bool haVersaoNova;

  /// A Play aceita baixar em segundo plano enquanto o app e usado.
  final bool flexivelPermitida;

  /// A Play aceita a atualizacao de tela cheia.
  final bool imediataPermitida;

  /// Um download flexivel ja terminou e espera o reinicio.
  final bool jaBaixada;
}

/// A porta da atualizacao pela loja (Google Play In-App Updates).
///
/// E a UNICA peca do app que importa `in_app_update`: as telas recebem esta
/// porta, e o portao estrutural de `porta_nao_contornada_test.dart` reprova
/// tela que importe o plugin. **Nenhum metodo lanca**: a atualizacao e um
/// conforto, e a falha dela nunca pode derrubar a abertura do app.
abstract class AtualizacaoPelaLoja {
  const AtualizacaoPelaLoja();

  /// A implementacao em uso. Troca so em teste.
  static AtualizacaoPelaLoja atual = const AtualizacaoPelaPlay();

  @visibleForTesting
  static void restaurar() => atual = const AtualizacaoPelaPlay();

  /// Pergunta a Play.
  Future<SituacaoNaLoja> consultar();

  /// Comeca o download flexivel. Completa com `true` quando o pacote TERMINOU
  /// de baixar, e com `false` quando nao vai baixar (recusa, falha, sem Play).
  Future<bool> baixarEmSegundoPlano();

  /// Instala o que foi baixado. A Play reinicia o app.
  Future<void> instalarOBaixado();

  /// A atualizacao IMEDIATA, de tela cheia. Devolve `true` quando a Play
  /// ASSUMIU (a tela dela abriu, aceita ou fechada), e `false` quando nao
  /// havia como abri-la: e o `false` que manda a tela de bloqueio cair no link
  /// da loja.
  Future<bool> atualizarAgora();
}

/// A implementacao que fala com a Play.
class AtualizacaoPelaPlay extends AtualizacaoPelaLoja {
  const AtualizacaoPelaPlay();

  /// O canal do `MainActivity.kt` que diz quem instalou o app.
  static const MethodChannel _origem = MethodChannel('app.bichu/origem');

  /// O pacote da Play Store, como o Android o devolve.
  static const String _play = 'com.android.vending';

  /// So o Android instalado pela Play. A propria API do Play recusa app que
  /// ela nao instalou, mas perguntar antes poupa a ida a ela e deixa a regra
  /// escrita num lugar so.
  static Future<bool> _instaladoPelaPlay() async {
    if (defaultTargetPlatform != TargetPlatform.android) return false;
    try {
      final instalador = await _origem.invokeMethod<String>('instalador');
      return instalador == _play;
    } on Object {
      return false;
    }
  }

  @override
  Future<SituacaoNaLoja> consultar() async {
    if (!await _instaladoPelaPlay()) return const SituacaoNaLoja.nada();
    try {
      final info = await InAppUpdate.checkForUpdate();
      final haVersaoNova =
          info.updateAvailability == UpdateAvailability.updateAvailable;
      return SituacaoNaLoja(
        haVersaoNova: haVersaoNova,
        flexivelPermitida: haVersaoNova && info.flexibleUpdateAllowed,
        imediataPermitida: haVersaoNova && info.immediateUpdateAllowed,
        jaBaixada: info.installStatus == InstallStatus.downloaded,
      );
    } on Object {
      return const SituacaoNaLoja.nada();
    }
  }

  @override
  Future<bool> baixarEmSegundoPlano() async {
    try {
      final resultado = await InAppUpdate.startFlexibleUpdate();
      return resultado == AppUpdateResult.success;
    } on Object {
      return false;
    }
  }

  @override
  Future<void> instalarOBaixado() async {
    try {
      // O plugin nunca responde a esta chamada (a Play reinicia o processo
      // antes), entao ela NAO e aguardada: aguardar penduraria quem chamou.
      InAppUpdate.completeFlexibleUpdate().ignore();
    } on Object {
      // Sem Play do outro lado: nao ha o que instalar.
    }
  }

  @override
  Future<bool> atualizarAgora() async {
    final situacao = await consultar();
    if (!situacao.imediataPermitida) return false;
    try {
      final resultado = await InAppUpdate.performImmediateUpdate();
      return resultado != AppUpdateResult.inAppUpdateFailed;
    } on Object {
      return false;
    }
  }
}
