import 'package:flutter/material.dart';

import '../analytics/na_tela.dart';
import '../theme/bichu_colors.dart';
import '../theme/sistema_visual.dart';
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
    // O aviso informativo e uma faixa suave (`primaryContainer`), sem linha.
    // O de erro fica no fundo suave de erro, com icone e texto na cor de
    // erro, e a acao vira o botao secundario do sistema, na largura da faixa.
    final fundo = erro ? cores.errorContainer : cores.primaryContainer;

    return Semantics(
      liveRegion: true,
      container: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(BichuEspaco.e4),
        decoration: BoxDecoration(
          color: fundo,
          borderRadius: BorderRadius.circular(BichuRaio.lg),
          border: Border.all(color: fundo, width: BichuBorda.hairline),
        ),
        // A faixa tem a altura do que diz. Sem o `min`, a faixa posta direto
        // no corpo da tela (lista que falhou) esticava o fundo de erro ate a
        // barra de baixo.
        child: Column(
          mainAxisSize: MainAxisSize.min,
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
                SizedBox(height: erro ? BichuEspaco.e3 : 0),
              if (erro)
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton(
                    onPressed: widget.aoTocarNaAcao,
                    child: Text(widget.rotuloDaAcao!),
                  ),
                )
              else
                // A acao do aviso informativo alinha com o TEXTO da faixa
                // (depois do icone de 24 e do respiro), sem o recuo proprio
                // do `TextButton`.
                Padding(
                  padding: EdgeInsets.only(
                    left: widget.texto.isEmpty
                        ? 0
                        : BichuEspaco.e6 + BichuEspaco.e3,
                  ),
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: SistemaVisual.acaoCompacta(
                      rotulo: widget.rotuloDaAcao!,
                      aoTocar: widget.aoTocarNaAcao,
                    ),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}
