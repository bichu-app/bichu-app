import 'dart:async';

import 'package:flutter/material.dart';

import '../../dispositivo/atualizacao_pela_loja.dart';
import 'textos_da_atualizacao.dart';

/// A ATUALIZACAO FLEXIVEL (pedido do cliente de 18/12/2026): o app baixa a
/// versao nova enquanto e usado e, quando termina, pede para reiniciar.
///
/// Vive no estado do aplicativo, e nao num widget, porque o lugar em que o
/// vigia e montado muda de posicao na arvore (o aviso brando do portao de
/// versao some com `Agora nao`) e o download nao pode recomecar por isso.
///
/// So existe efeito no Android instalado pela Play: em qualquer outro caso a
/// porta responde [SituacaoNaLoja.nada] e nada acontece.
class AtualizacaoEmSegundoPlano {
  /// Sem [loja], a porta em uso (`AtualizacaoPelaLoja.atual`).
  AtualizacaoEmSegundoPlano({this.loja});

  final AtualizacaoPelaLoja? loja;

  AtualizacaoPelaLoja get _porta => loja ?? AtualizacaoPelaLoja.atual;

  /// Vira `true` quando ha versao baixada esperando o reinicio.
  final ValueNotifier<bool> pronta = ValueNotifier<bool>(false);

  bool _abriu = false;
  bool _baixando = false;

  /// Na abertura, UMA vez por processo, depois que o portao de versao decidiu
  /// que nao e caso de bloqueio (`PortaoDeVersao.aoDecidir`): consulta a Play
  /// e, havendo versao nova com o modo flexivel permitido, comeca o download
  /// sem bloquear nada.
  Future<void> aoAbrir() async {
    if (_abriu) return;
    _abriu = true;
    final situacao = await _porta.consultar();
    if (situacao.jaBaixada) {
      pronta.value = true;
      return;
    }
    if (!situacao.flexivelPermitida) return;
    _baixando = true;
    final baixou = await _porta.baixarEmSegundoPlano();
    _baixando = false;
    if (baixou) pronta.value = true;
  }

  /// Ao voltar do segundo plano: so OLHA se um download terminou (por
  /// exemplo, depois que o sistema encerrou o processo no meio dele). Nao
  /// comeca download novo, para nao perguntar de novo a cada volta, e nao
  /// consulta enquanto ha download em curso: quem diz que ele terminou e o
  /// proprio [aoAbrir].
  Future<void> aoVoltar() async {
    if (!_abriu || _baixando || pronta.value) return;
    final situacao = await _porta.consultar();
    if (situacao.jaBaixada) pronta.value = true;
  }

  /// Conclui a instalacao. A Play reinicia o app.
  void reiniciar() => unawaited(_porta.instalarOBaixado());
}

/// Mostra o aviso de reiniciar quando o download termina, e olha de novo ao
/// voltar do segundo plano. Quem COMECA o download e [AtualizacaoEmSegundoPlano.aoAbrir].
///
/// O aviso e uma snackbar no padrao do app (o tema pinta), com a acao
/// [TextosDaAtualizacao.reiniciar]. Com acao ela nao some sozinha, e e isso
/// que se quer: a versao nova so entra quando alguem toca.
class VigiaDaAtualizacaoPelaLoja extends StatefulWidget {
  const VigiaDaAtualizacaoPelaLoja({
    required this.controle,
    required this.child,
    super.key,
  });

  final AtualizacaoEmSegundoPlano controle;
  final Widget child;

  @override
  State<VigiaDaAtualizacaoPelaLoja> createState() =>
      _VigiaDaAtualizacaoPelaLojaState();
}

class _VigiaDaAtualizacaoPelaLojaState extends State<VigiaDaAtualizacaoPelaLoja>
    with WidgetsBindingObserver {
  ScaffoldFeatureController<SnackBar, SnackBarClosedReason>? _aviso;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    widget.controle.pronta.addListener(_aoFicarPronta);
  }

  @override
  void dispose() {
    widget.controle.pronta.removeListener(_aoFicarPronta);
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) return;
    if (widget.controle.pronta.value) {
      _avisar();
    } else {
      unawaited(widget.controle.aoVoltar());
    }
  }

  void _aoFicarPronta() {
    if (widget.controle.pronta.value) _avisar();
  }

  void _avisar() {
    if (!mounted || _aviso != null) return;
    final mensageiro = ScaffoldMessenger.maybeOf(context);
    if (mensageiro == null) return;
    final aviso = mensageiro.showSnackBar(
      SnackBar(
        content: const Text(TextosDaAtualizacao.versaoNovaBaixada),
        action: SnackBarAction(
          label: TextosDaAtualizacao.reiniciar,
          onPressed: widget.controle.reiniciar,
        ),
      ),
    );
    _aviso = aviso;
    unawaited(aviso.closed.then((_) {
      if (identical(_aviso, aviso)) _aviso = null;
    }));
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
