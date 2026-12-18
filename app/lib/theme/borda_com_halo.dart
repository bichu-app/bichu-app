import 'package:flutter/material.dart';

import 'bichu_tokens.g.dart';

/// BANCADA DE PREVIA, RODADA 3 (17/12/2026). NAO E ENTREGA.
///
/// A borda do campo EM FOCO das direcoes H, I e J: a borda de 2 dp do
/// paragrafo 11.2 do guia, mais um anel de `focus-width` (3 dp) POR FORA
/// dela, que e o anel do paragrafo 11.0. O cliente pediu "foco bem marcado",
/// e com a borda de repouso em terra a troca para o carmim sozinha era pouca.
///
/// O anel e pintado fora da caixa do campo. Ele nao muda a medida do campo
/// nem empurra o que esta em volta.
class BordaComHalo extends OutlineInputBorder {
  const BordaComHalo({
    required this.halo,
    super.borderSide,
    super.borderRadius,
  });

  final Color halo;

  @override
  BordaComHalo copyWith({
    BorderSide? borderSide,
    BorderRadius? borderRadius,
    double? gapPadding,
  }) {
    return BordaComHalo(
      halo: halo,
      borderSide: borderSide ?? this.borderSide,
      borderRadius: borderRadius ?? this.borderRadius,
    );
  }

  // O `InputDecorator` anima de uma borda para a outra por `lerp`, e o da
  // classe mae devolve um `OutlineInputBorder` puro, sem o anel, mesmo no fim
  // da animacao. Aqui a troca e seca na metade do caminho.
  @override
  ShapeBorder? lerpFrom(ShapeBorder? a, double t) => t < 0.5 ? a : this;

  @override
  ShapeBorder? lerpTo(ShapeBorder? b, double t) => t < 0.5 ? this : b;

  @override
  void paint(
    Canvas canvas,
    Rect rect, {
    double? gapStart,
    double gapExtent = 0.0,
    double gapPercentage = 0.0,
    TextDirection? textDirection,
  }) {
    const largura = BichuBorda.focusWidth;
    canvas.drawRRect(
      borderRadius.resolve(textDirection).toRRect(rect).inflate(largura / 2),
      Paint()
        ..color = halo
        ..style = PaintingStyle.stroke
        ..strokeWidth = largura
        ..isAntiAlias = true,
    );
    super.paint(
      canvas,
      rect,
      gapStart: gapStart,
      gapExtent: gapExtent,
      gapPercentage: gapPercentage,
      textDirection: textDirection,
    );
  }

  @override
  bool operator ==(Object other) {
    return other is BordaComHalo &&
        other.halo == halo &&
        other.borderSide == borderSide &&
        other.borderRadius == borderRadius;
  }

  @override
  int get hashCode => Object.hash(halo, borderSide, borderRadius);
}
