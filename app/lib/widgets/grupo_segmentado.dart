import 'package:flutter/material.dart';

import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';

/// Uma opcao do grupo segmentado: o valor que vai ao servidor e o rotulo que a
/// pessoa le.
class OpcaoSegmentada<T> {
  const OpcaoSegmentada({required this.valor, required this.rotulo});

  final T valor;
  final String rotulo;
}

/// O grupo segmentado do sistema (design system 11.17): `SegmentedButton` do M3
/// com altura 48 e raio `md` em vez de capsula.
class GrupoSegmentado<T> extends StatelessWidget {
  const GrupoSegmentado({
    required this.rotulo,
    required this.opcoes,
    required this.selecionado,
    required this.aoSelecionar,
    super.key,
    this.erro,
    this.rotuloVisivel = true,
  });

  final String rotulo;

  /// Desenha o [rotulo] como `Text` acima dos segmentos.
  final bool rotuloVisivel;
  final List<OpcaoSegmentada<T>> opcoes;
  final T? selecionado;
  final ValueChanged<T> aoSelecionar;
  final String? erro;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final temErro = erro != null && erro!.isNotEmpty;

    return Semantics(
      container: true,
      label: rotulo,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (rotuloVisivel) ...<Widget>[
            Text(
              rotulo,
              style: textos.labelLarge?.copyWith(
                // O rotulo e carmim, como o do campo. Com erro ele vai para a
                // cor de erro: nada em `primary` dentro do componente em erro
                // (paragrafo 6.4.1, item 3 do guia).
                color: temErro ? cores.error : cores.primary,
              ),
            ),
            const SizedBox(height: BichuEspaco.e2),
          ],
          if (opcoes.length <= 3)
            // Ate tres opcoes ficam lado a lado, com largura igual,
            // so com texto. E o maximo de tres segmentos do paragrafo 11.17
            // do guia.
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                for (var i = 0; i < opcoes.length; i++) ...<Widget>[
                  if (i > 0) const SizedBox(width: BichuAlvoDeToque.gapMin),
                  Expanded(
                    child: _Segmento<T>(
                      opcao: opcoes[i],
                      selecionado: opcoes[i].valor == selecionado,
                      aoTocar: () => aoSelecionar(opcoes[i].valor),
                      largo: true,
                    ),
                  ),
                ],
              ],
            )
          else
            Wrap(
              spacing: BichuAlvoDeToque.gapMin,
              runSpacing: BichuAlvoDeToque.gapMin,
              children: <Widget>[
                for (final opcao in opcoes)
                  _Segmento<T>(
                    opcao: opcao,
                    selecionado: opcao.valor == selecionado,
                    aoTocar: () => aoSelecionar(opcao.valor),
                    largo: false,
                  ),
              ],
            ),
          if (temErro) ...<Widget>[
            const SizedBox(height: BichuEspaco.e2),
            Semantics(
              liveRegion: true,
              child: Text(
                erro!,
                style: textos.bodyMedium?.copyWith(color: cores.error),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _Segmento<T> extends StatelessWidget {
  const _Segmento({
    required this.opcao,
    required this.selecionado,
    required this.aoTocar,
    required this.largo,
  });

  final OpcaoSegmentada<T> opcao;
  final bool selecionado;
  final VoidCallback aoTocar;

  /// Verdadeiro quando o grupo tem ate tres opcoes, lado a lado.
  final bool largo;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;

    // Ate tres opcoes ficam lado a lado (o [largo]), na altura de 56 dp do
    // campo, para a coluna ter um ritmo so: o alvo de toque cresce de 48 para
    // 56, nunca diminui. Com mais de tres o grupo quebra em linhas, cada
    // segmento na largura do rotulo e no alvo de 48.
    //
    // O escolhido e PREENCHIDO de carmim, engrossa a borda de `hairline` para
    // `medium` e ganha o conferido em linha na frente do rotulo: o estado
    // nunca depende so de cor (criterio 1.4.1).
    final raio = BorderRadius.circular(BichuRaio.md);
    final tinta = selecionado
        ? cores.onPrimary
        : (largo ? cores.primary : cores.textPrimary);
    return Semantics(
      inMutuallyExclusiveGroup: true,
      selected: selecionado,
      button: true,
      label: opcao.rotulo,
      excludeSemantics: true,
      onTap: aoTocar,
      child: InkWell(
        onTap: aoTocar,
        borderRadius: raio,
        focusColor: cores.focusRing,
        child: Container(
          constraints: largo
              ? const BoxConstraints(
                  minHeight: BichuAlvoDeToque.min + BichuEspaco.e2,
                )
              : const BoxConstraints(
                  minWidth: 80,
                  minHeight: BichuAlvoDeToque.min,
                ),
          padding: largo
              ? const EdgeInsets.symmetric(
                  horizontal: BichuEspaco.e2,
                  vertical: BichuEspaco.e4,
                )
              : const EdgeInsets.symmetric(horizontal: BichuEspaco.e4),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: selecionado ? cores.primary : cores.surface,
            borderRadius: raio,
            border: Border.all(
              color: cores.outlineControl,
              width: selecionado ? BichuBorda.medium : BichuBorda.hairline,
            ),
          ),
          child: _RotuloComConferido(
            rotulo: opcao.rotulo,
            conferido: selecionado,
            estilo: textos.labelLarge?.copyWith(color: tinta),
          ),
        ),
      ),
    );
  }
}

/// O rotulo do segmento, com o conferido na frente quando ele e o escolhido: o traco arredondado na tinta do rotulo, o mesmo desenho do
/// chip e da opcao. Sem conferido devolve o `Text` de sempre.
class _RotuloComConferido extends StatelessWidget {
  const _RotuloComConferido({
    required this.rotulo,
    required this.conferido,
    required this.estilo,
  });

  final String rotulo;
  final bool conferido;
  final TextStyle? estilo;

  @override
  Widget build(BuildContext context) {
    final texto = Text(rotulo, textAlign: TextAlign.center, style: estilo);
    if (!conferido) return texto;
    return Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: <Widget>[
        Icon(Icons.check_rounded, size: BichuEspaco.e4, color: estilo?.color),
        const SizedBox(width: BichuEspaco.e1),
        Flexible(child: texto),
      ],
    );
  }
}
