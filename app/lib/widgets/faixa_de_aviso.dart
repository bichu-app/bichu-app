import 'package:flutter/material.dart';

import '../analytics/na_tela.dart';
import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';

/// Os dois pesos de mensagem que a tela pode mostrar.
enum PesoDaFaixa {
  /// Exige acao de quem esta lendo.
  erro,

  /// Informa sem exigir acao.
  informativo,
}

/// A faixa de mensagem acima da acao.
///
/// **Medicao (GA4):** quando uma faixa de peso [PesoDaFaixa.erro] com texto
/// aparece, registra `app_erro {contexto, mensagem_curta}` -- UMA vez por
/// mensagem, nunca por rebuild. E o widget central de erro do app (usado em
/// dezenas de telas), entao nenhuma tela precisou ser tocada. Faixa
/// [PesoDaFaixa.informativo] NAO e erro e nao mede. Sem [Escopo] (teste
/// isolado) o registro e no-op.
class FaixaDeAviso extends StatefulWidget {
  const FaixaDeAviso({
    required this.texto,
    super.key,
    this.peso = PesoDaFaixa.erro,
    this.rotuloDaAcao,
    this.aoTocarNaAcao,
  });

  /// A frase que a pessoa le.
  final String texto;
  final PesoDaFaixa peso;
  final String? rotuloDaAcao;
  final VoidCallback? aoTocarNaAcao;

  @override
  State<FaixaDeAviso> createState() => _FaixaDeAvisoState();
}

class _FaixaDeAvisoState extends State<FaixaDeAviso> {
  String? _erroRegistrado;

  void _talvezRegistrar() {
    if (widget.peso != PesoDaFaixa.erro || widget.texto.isEmpty) {
      _erroRegistrado = null;
      return;
    }
    if (widget.texto == _erroRegistrado) return;
    _erroRegistrado = widget.texto;
    final mensagem = widget.texto;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      registrarErroExibido(context, mensagem: mensagem);
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _talvezRegistrar();
  }

  @override
  void didUpdateWidget(FaixaDeAviso oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.texto != widget.texto || oldWidget.peso != widget.peso) {
      _talvezRegistrar();
    }
  }

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final erro = widget.peso == PesoDaFaixa.erro;

    final corDoTexto = erro ? cores.error : cores.textPrimary;
    final fundo = erro ? cores.errorContainer : cores.warningContainer;
    final borda = erro ? cores.error : cores.outline;

    return Semantics(
      liveRegion: true,
      container: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(BichuEspaco.e4),
        decoration: BoxDecoration(
          color: fundo,
          borderRadius: BorderRadius.circular(BichuRaio.lg),
          border: Border.all(
            color: borda,
            width: erro ? BichuBorda.medium : BichuBorda.hairline,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Icon(
                  erro ? Icons.error_outline : Icons.info_outline,
                  color: corDoTexto,
                  size: 24,
                  semanticLabel: '',
                ),
                if (widget.texto.isNotEmpty) ...<Widget>[
                  const SizedBox(width: BichuEspaco.e3),
                  Expanded(
                    child: Text(
                      widget.texto,
                      style: textos.bodyLarge?.copyWith(color: corDoTexto),
                    ),
                  ),
                ],
              ],
            ),
            if (widget.rotuloDaAcao != null &&
                widget.aoTocarNaAcao != null) ...<Widget>[
              if (widget.texto.isNotEmpty)
                const SizedBox(height: BichuEspaco.e2),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  onPressed: widget.aoTocarNaAcao,
                  child: Text(widget.rotuloDaAcao!),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
