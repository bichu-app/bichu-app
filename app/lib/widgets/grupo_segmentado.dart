import 'package:flutter/material.dart';

import '../theme/bichu_colors.dart';
import '../theme/sistema_h.dart';
import '../theme/bichu_tokens.g.dart';
import '../theme/direcao_de_previa.dart';
import '../theme/estilo_da_bancada.dart';
import 'glifo_de_especie.dart';

/// Uma opcao do grupo segmentado: o valor que vai ao servidor e o rotulo que a
/// pessoa le.
class OpcaoSegmentada<T> {
  const OpcaoSegmentada({
    required this.valor,
    required this.rotulo,
    this.glifo,
    this.tom,
  });

  final T valor;
  final String rotulo;

  /// BANCADA DE PREVIA (17/12/2026): o desenho da opcao. So as direcoes A, B e
  /// C o pintam; o tema de hoje ignora o campo.
  final BichoDoGlifo? glifo;

  /// BANCADA DE PREVIA: o preenchimento de marca atras do [glifo].
  final TomDeMarca? tom;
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
                // H CARMIM: com erro, o rotulo sai do carmim (paragrafo
                // 6.4.1, item 3 do guia). Ver `SistemaH.carmimNaEstrutura`.
                color: temErro && SistemaH.carmimNaEstrutura
                    ? cores.error
                    : BancadaDePrevia.comEstilo
                    ? EstiloDaBancada.de(context).rotulo
                    : BancadaDePrevia.ligada
                        ? TintasDaDirecao.de(context).rotulo
                        : cores.textPrimary,
              ),
            ),
            const SizedBox(height: BichuEspaco.e2),
          ],
          if (BancadaDePrevia.ligada &&
              opcoes.every((opcao) => opcao.glifo != null))
            // BANCADA DE PREVIA: as opcoes com desenho viram ladrilhos lado a
            // lado, de largura igual. Mesma ordem, mesmo rotulo, mesma
            // semantica de grupo exclusivo; o alvo de cada um cresce.
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                for (var i = 0; i < opcoes.length; i++) ...<Widget>[
                  if (i > 0) const SizedBox(width: BichuAlvoDeToque.gapMin),
                  Expanded(
                    child: _Ladrilho<T>(
                      opcao: opcoes[i],
                      selecionado: opcoes[i].valor == selecionado,
                      aoTocar: () => aoSelecionar(opcoes[i].valor),
                    ),
                  ),
                ],
              ],
            )
          else if (BancadaDePrevia.comEstilo && opcoes.length <= 3)
            // RODADA 3: ate tres opcoes ficam lado a lado, com largura igual,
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
  });

  final OpcaoSegmentada<T> opcao;
  final bool selecionado;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;

    if (BancadaDePrevia.comEstilo) {
      // RODADA 3: ladrilho so com texto. O escolhido e PREENCHIDO, engrossa a
      // borda de `hairline` para `medium` e ganha a marca de conferido
      // montada no canto: o estado nunca depende so de cor.
      //
      // O selo fica A CAVALO no canto, e nao dentro do ladrilho: dentro ele
      // encostava no rotulo ("Cachorro" ocupa quase a largura toda).
      //
      // 56 dp de altura, a mesma do campo, para a coluna ter um ritmo so. O
      // alvo de toque cresce de 48 para 56; nao diminui.
      final estilo = EstiloDaBancada.de(context);
      final tinta =
          selecionado ? estilo.tintaDoLadrilhoEscolhido : estilo.rotulo;
      final raio = BorderRadius.circular(EstiloDaBancada.raioDoCampo);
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
            constraints: const BoxConstraints(
              minHeight: BichuAlvoDeToque.min + BichuEspaco.e2,
            ),
            decoration: BoxDecoration(
              color: selecionado ? estilo.ladrilhoEscolhido : estilo.ladrilho,
              borderRadius: raio,
              border: Border.all(
                color: estilo.bordaDoCampo,
                width: selecionado ? BichuBorda.medium : BichuBorda.hairline,
              ),
            ),
            child: Stack(
              alignment: Alignment.center,
              clipBehavior: Clip.none,
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: BichuEspaco.e2,
                    vertical: BichuEspaco.e4,
                  ),
                  child: _RotuloComConferido(
                    rotulo: opcao.rotulo,
                    conferido: selecionado && SistemaH.ligado,
                    estilo: textos.labelLarge?.copyWith(color: tinta),
                  ),
                ),
                // O selo a cavalo no canto e das direcoes I e J. No sistema H
                // o conferido e UM so no app: o traco na frente do rotulo.
                if (selecionado && !SistemaH.ligado)
                  Positioned(
                    top: -BichuEspaco.e2,
                    right: -BichuEspaco.e2,
                    child: Container(
                      width: BichuEspaco.e6,
                      height: BichuEspaco.e6,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: estilo.selo,
                        shape: BoxShape.circle,
                        // O aro na cor do cartao solta o selo do ladrilho e
                        // do vizinho.
                        border: Border.all(
                          color: estilo.cartao,
                          width: BichuBorda.medium,
                        ),
                      ),
                      child: Icon(
                        Icons.check_rounded,
                        size: BichuEspaco.e4,
                        color: estilo.tintaDoSelo,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      );
    }

    return Semantics(
      inMutuallyExclusiveGroup: true,
      selected: selecionado,
      button: true,
      label: opcao.rotulo,
      excludeSemantics: true,
      onTap: aoTocar,
      child: InkWell(
        onTap: aoTocar,
        borderRadius: BorderRadius.circular(BichuRaio.md),
        focusColor: cores.focusRing,
        child: Container(
          constraints: const BoxConstraints(
            minWidth: 80,
            minHeight: BichuAlvoDeToque.min,
          ),
          padding: const EdgeInsets.symmetric(horizontal: BichuEspaco.e4),
          alignment: Alignment.center,
          // SISTEMA H (bancada): com mais de tres opcoes o grupo quebra em
          // linhas, e o escolhido segue o idioma unico: preenchido em terra,
          // tinta clara.
          decoration: BoxDecoration(
            color: selecionado
                ? (SistemaH.ligado ? cores.primary : cores.primaryContainer)
                : cores.surface,
            borderRadius: BorderRadius.circular(BichuRaio.md),
            border: Border.all(
              color: selecionado ? cores.primary : cores.outlineControl,
              width: selecionado ? BichuBorda.medium : BichuBorda.hairline,
            ),
          ),
          child: _RotuloComConferido(
            rotulo: opcao.rotulo,
            conferido: selecionado && SistemaH.ligado,
            estilo: textos.labelLarge?.copyWith(
              color: selecionado
                  ? (SistemaH.ligado
                      ? cores.onPrimary
                      : cores.onPrimaryContainer)
                  : cores.textPrimary,
            ),
          ),
        ),
      ),
    );
  }
}

/// O rotulo do segmento, com o conferido do sistema H na frente quando ele e
/// o escolhido: o traco arredondado na tinta do rotulo, o mesmo desenho do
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

/// BANCADA DE PREVIA (17/12/2026): a opcao desenhada como ladrilho.
///
/// O estado selecionado nao depende so de cor (criterio 1.4.1): a borda
/// engrossa de `hairline` para `medium` e entra a marca de conferido no canto.
class _Ladrilho<T> extends StatelessWidget {
  const _Ladrilho({
    required this.opcao,
    required this.selecionado,
    required this.aoTocar,
  });

  final OpcaoSegmentada<T> opcao;
  final bool selecionado;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final tintas = TintasDaDirecao.de(context);
    final textos = Theme.of(context).textTheme;
    final tom = opcao.tom ?? TomDeMarca.verde;

    return Semantics(
      inMutuallyExclusiveGroup: true,
      selected: selecionado,
      button: true,
      label: opcao.rotulo,
      excludeSemantics: true,
      onTap: aoTocar,
      child: InkWell(
        onTap: aoTocar,
        borderRadius: BorderRadius.circular(BichuRaio.lg),
        focusColor: cores.focusRing,
        child: Container(
          constraints: const BoxConstraints(minHeight: BichuAlvoDeToque.min),
          padding: const EdgeInsets.symmetric(
            horizontal: BichuEspaco.e2,
            vertical: BichuEspaco.e3,
          ),
          decoration: BoxDecoration(
            color: selecionado ? cores.primaryContainer : tintas.campo,
            borderRadius: BorderRadius.circular(BichuRaio.lg),
            border: Border.all(
              color: selecionado ? cores.primary : tintas.bordaDoCampo,
              width: selecionado ? BichuBorda.medium : BichuBorda.hairline,
            ),
          ),
          child: Stack(
            alignment: Alignment.topCenter,
            children: <Widget>[
              Column(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Container(
                    width: BichuEspaco.e12,
                    height: BichuEspaco.e12,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: tom.preenchimento(cores),
                      shape: BoxShape.circle,
                    ),
                    child: GlifoDeEspecie(
                      bicho: opcao.glifo!,
                      cor: tom.tinta(cores),
                      tamanho: BichuEspaco.e8,
                    ),
                  ),
                  const SizedBox(height: BichuEspaco.e2),
                  Text(
                    opcao.rotulo,
                    textAlign: TextAlign.center,
                    style: textos.labelLarge?.copyWith(
                      color: selecionado
                          ? cores.onPrimaryContainer
                          : tintas.rotulo,
                    ),
                  ),
                ],
              ),
              if (selecionado)
                Positioned(
                  top: BichuEspaco.e0,
                  right: BichuEspaco.e0,
                  child: Icon(
                    Icons.check_circle,
                    size: BichuEspaco.e5,
                    color: cores.primary,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
