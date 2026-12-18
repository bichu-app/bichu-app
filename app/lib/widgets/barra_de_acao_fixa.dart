import 'package:flutter/material.dart';

import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';
import '../theme/direcao_de_previa.dart';
import '../theme/estilo_da_bancada.dart';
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
        decoration: BancadaDePrevia.comEstilo
            ? _decoracaoDaBancada(context)
            : BoxDecoration(
          // BANCADA DE PREVIA (17/12/2026): a barra segue o fundo da pagina,
          // que so deixa de ser `surface` na direcao C.
          color: BancadaDePrevia.ligada
              ? TintasDaDirecao.de(context).pagina
              : cores.surface,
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

  /// RODADA 3 da bancada: a barra veste a cor da pagina da variacao, e so
  /// leva a linha de cima onde a variacao pede.
  BoxDecoration _decoracaoDaBancada(BuildContext context) {
    final estilo = EstiloDaBancada.de(context);
    final divisor = estilo.divisorDaBarraDeAcao;
    return BoxDecoration(
      color: estilo.barraDeAcao,
      border: divisor == null
          ? null
          : Border(
              top: BorderSide(color: divisor, width: BichuBorda.hairline),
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

    if (BancadaDePrevia.comEstilo) return _daBancada(context, textos);
    if (BancadaDePrevia.ligada) return _daPrevia(context, cores, textos);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          child: Text(
            'Passo $passo de $total',
            style: textos.labelMedium?.copyWith(color: cores.primary),
          ),
        ),
        const SizedBox(height: BichuEspaco.e2),
        Semantics(
          header: true,
          child: Text(titulo, style: textos.headlineSmall),
        ),
      ],
    );
  }

  /// BANCADA DE PREVIA (17/12/2026), direcoes A, B e C.
  ///
  /// `Passo 1 de 3` CONTINUA TEXTO, com as mesmas palavras: o que muda e que
  /// ele ganha uma pastilha. Nas direcoes com palco entra ao lado uma regua de
  /// segmentos, que e decoracao e fica fora da arvore de semantica: quem diz o
  /// passo e o texto.
  /// RODADA 3 da bancada. `Passo 1 de 3` continua TEXTO, em cima do titulo
  /// da etapa. Os dois ornamentos da marca (sublinhado embaixo do titulo,
  /// brilho ao lado) ficam fora da semantica e nunca em cima de texto.
  Widget _daBancada(BuildContext context, TextTheme textos) {
    final estilo = EstiloDaBancada.de(context);
    final sublinhado = estilo.sublinhado;
    final brilho = estilo.brilho;

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Semantics(
                child: Text(
                  'Passo $passo de $total',
                  style: textos.labelMedium?.copyWith(color: estilo.passo),
                ),
              ),
              const SizedBox(height: BichuEspaco.e1),
              Semantics(
                header: true,
                child: Text(
                  titulo,
                  style: textos.headlineSmall?.copyWith(color: estilo.titulo),
                ),
              ),
              if (sublinhado != null)
                SublinhadoDaMarca(
                  cor: sublinhado,
                  largura: BichuEspaco.e16 * 2,
                ),
            ],
          ),
        ),
        if (brilho != null) ...<Widget>[
          const SizedBox(width: BichuEspaco.e4),
          BrilhoDaMarca(cor: brilho, tamanho: BichuEspaco.e12),
        ],
      ],
    );
  }

  Widget _daPrevia(BuildContext context, BichuCores cores, TextTheme textos) {
    final tintas = TintasDaDirecao.de(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Row(
          children: <Widget>[
            Container(
              padding: const EdgeInsets.symmetric(
                horizontal: BichuEspaco.e3,
                vertical: BichuEspaco.e1,
              ),
              decoration: BoxDecoration(
                color: cores.primaryContainer,
                borderRadius: BorderRadius.circular(BichuRaio.full),
              ),
              child: Semantics(
                child: Text(
                  'Passo $passo de $total',
                  style: textos.labelMedium?.copyWith(
                    color: cores.onPrimaryContainer,
                  ),
                ),
              ),
            ),
            if (BancadaDePrevia.comPalco) ...<Widget>[
              const Spacer(),
              ExcludeSemantics(
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    for (var i = 1; i <= total; i++) ...<Widget>[
                      if (i > 1) const SizedBox(width: BichuEspaco.e1),
                      Container(
                        width: BichuEspaco.e8,
                        height: BichuEspaco.e2,
                        decoration: BoxDecoration(
                          color: i <= passo
                              ? cores.primary
                              : cores.outlineControl,
                          borderRadius: BorderRadius.circular(BichuRaio.full),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ],
        ),
        const SizedBox(height: BichuEspaco.e3),
        Semantics(
          header: true,
          child: Text(
            titulo,
            style: textos.headlineSmall?.copyWith(color: tintas.titulo),
          ),
        ),
      ],
    );
  }
}
