import 'package:flutter/material.dart';

import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';
import '../theme/sistema_visual.dart';
import 'barra_do_teclado.dart';
import 'formas_da_marca.dart';

/// A barra de acao fixa do rodape (design system 11.8).
class BarraDeAcaoFixa extends StatelessWidget {
  const BarraDeAcaoFixa({required this.acoes, super.key});

  /// Da principal para a ultima.
  final List<Widget> acoes;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;

    return ValueListenableBuilder<double>(
      valueListenable: BarraDoTeclado.alturaEmUso,
      builder: (context, faixaDoTeclado, filho) {
        final double teclado = MediaQuery.viewInsetsOf(context).bottom;
        final double reserva = teclado > 0 ? faixaDoTeclado : 0;
        return Padding(
          padding: EdgeInsets.only(bottom: teclado + reserva),
          child: filho,
        );
      },
      child: Container(
        // A barra veste a cor da pagina, com a linha fina em cima.
        decoration: BoxDecoration(
          color: SistemaVisual.de(context).pagina,
          border: Border(
            top: BorderSide(color: cores.outline, width: BichuBorda.hairline),
          ),
        ),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.all(BichuEspaco.e4),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                for (var i = 0; i < acoes.length; i++) ...<Widget>[
                  if (i > 0) const SizedBox(height: BichuEspaco.e3),
                  acoes[i],
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// O passo do assistente de cadastro, dito em texto e nao so em barra.
class IndicadorDePasso extends StatelessWidget {
  const IndicadorDePasso({
    required this.passo,
    required this.total,
    required this.titulo,
    super.key,
  });

  final int passo;
  final int total;
  final String titulo;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;

    // `Passo 1 de 3` continua TEXTO, em cima do titulo da etapa. O
    // sublinhado manteiga da marca embaixo do titulo fica fora da semantica
    // e nunca em cima de texto.
    final visual = SistemaVisual.de(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          child: Text(
            'Passo $passo de $total',
            style: textos.labelMedium?.copyWith(color: cores.textSecondary),
          ),
        ),
        const SizedBox(height: BichuEspaco.e1),
        Semantics(
          header: true,
          child: Text(
            titulo,
            style: textos.headlineSmall?.copyWith(color: visual.estrutura),
          ),
        ),
        SublinhadoDaMarca(
          cor: visual.manteiga,
          largura: BichuEspaco.e16 * 2,
        ),
      ],
    );
  }
}
