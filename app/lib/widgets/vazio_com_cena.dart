/// BANCADA DE PREVIA, SISTEMA H (17/12/2026). NAO E ENTREGA.
///
/// O estado vazio do sistema H: um cartao branco com a cena do parque no
/// alto, o titulo em terra e a acao que a tela ja tinha. Nenhum texto novo e
/// nenhuma acao nova: tudo o que ele mostra vem de quem chama.
library;

import 'package:flutter/material.dart';

import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';
import '../theme/sistema_h.dart';

/// A cena do vazio: copia sem reencodar de
/// `web/src/assets/prontas/ilustracao-parque-rodape-1200.webp` (1200 por 438,
/// com canal alfa: o ceu e transparente, o chao e opaco).
const String cenaDoParque = 'assets/ilustracoes/cena-do-parque.webp';

class VazioComCena extends StatelessWidget {
  const VazioComCena({
    required this.titulo,
    super.key,
    this.explicacao,
    this.acao,
  });

  final String titulo;
  final String? explicacao;
  final Widget? acao;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    const app = BichuCoresDoApp.claro;
    final textos = Theme.of(context).textTheme;

    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(BichuRaio.lg),
        boxShadow: BichuSombra.sm,
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(BichuRaio.lg),
        child: ColoredBox(
          color: cores.surface,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              // DECORATIVA (criterio 1.1.1): nao diz nada que o titulo nao
              // diga.
              ColoredBox(
                color: app.marfim,
                child: Padding(
                  padding: const EdgeInsets.only(top: BichuEspaco.e4),
                  child: AspectRatio(
                    aspectRatio: 1200 / 438,
                    child: Image.asset(
                      cenaDoParque,
                      fit: BoxFit.cover,
                      excludeFromSemantics: true,
                      filterQuality: FilterQuality.medium,
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(BichuEspaco.e6),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      titulo,
                      style: textos.titleLarge?.copyWith(
                        color: SistemaH.estrutura,
                      ),
                    ),
                    if (explicacao != null) ...<Widget>[
                      const SizedBox(height: BichuEspaco.e2),
                      Text(
                        explicacao!,
                        style: textos.bodyLarge?.copyWith(
                          color: cores.textSecondary,
                        ),
                      ),
                    ],
                    if (acao != null) ...<Widget>[
                      const SizedBox(height: BichuEspaco.e6),
                      acao!,
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
