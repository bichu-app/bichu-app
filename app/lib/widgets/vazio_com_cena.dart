/// BANCADA DE PREVIA, SISTEMA H (17/12/2026). NAO E ENTREGA.
///
/// O estado vazio do visual do app: um cartao branco com a cena do parque no
/// alto, o titulo em carmim e a acao que a tela ja tinha. Nenhum texto novo e
/// nenhuma acao nova: tudo o que ele mostra vem de quem chama.
library;

import 'package:flutter/material.dart';

import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';
import '../theme/sistema_visual.dart';

/// A cena do vazio: copia sem reencodar de
/// `web/src/assets/prontas/ilustracao-parque-rodape-1200.webp` (1200 por 438,
/// com canal alfa: o ceu e transparente, o chao e opaco).
const String cenaDoParque = 'assets/ilustracoes/cena-do-parque.webp';

/// A proporcao do arquivo da cena, 1200 por 438: o recorte de sempre, com a
/// cena inteira.
const double proporcaoDaCenaInteira = 1200 / 438;

/// A cena RECORTADA MAIS BAIXA do vazio por cidade (cliente, 18/12/2026, a
/// opcao 1): a mesma ilustracao, sem distorcer, so com menos altura. O
/// recorte come o alto das arvores e guarda o chao, o banco, o cachorro e o
/// gato. Existe para que, ja na abertura da tela, o botao `Ver de todas as
/// cidades` fique inteiro acima do botao flutuante da `Rede`, com folga, em
/// 390 x 844 e em 360 x 780. Os outros vazios seguem com a cena inteira.
const double proporcaoDaCenaBaixa = 1200 / 270;

class VazioComCena extends StatelessWidget {
  const VazioComCena({
    required this.titulo,
    super.key,
    this.explicacao,
    this.acao,
    this.comCena = true,
    this.proporcaoDaCena = proporcaoDaCenaInteira,
  });

  final String titulo;
  final String? explicacao;
  final Widget? acao;

  /// A largura sobre a altura do recorte da cena. Abaixo da proporcao do
  /// arquivo, a cena e cortada por cima (`BoxFit.cover` alinhado ao pe), nunca
  /// esticada.
  final double proporcaoDaCena;

  /// Falso quando outro vazio com cena vem logo abaixo na mesma tela: duas
  /// cenas iguais empilhadas repetem a imagem e empurram o conteudo. O cartao
  /// fica, so sem a cena.
  final bool comCena;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final visual = SistemaVisual.de(context);
    final textos = Theme.of(context).textTheme;

    return DecoratedBox(
      // A sombra fica por tras do cartao; a linha do escuro, por cima, para a
      // cena recortada nao a cobrir.
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(BichuRaio.lg),
        boxShadow: visual.sombraDeCartaoOuNada,
        border: visual.bordaDeCartao,
      ),
      position: visual.escuro
          ? DecorationPosition.foreground
          : DecorationPosition.background,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(BichuRaio.lg),
        child: ColoredBox(
          color: cores.surface,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              // DECORATIVA (criterio 1.1.1): nao diz nada que o titulo nao
              // diga.
              if (comCena)
                ColoredBox(
                  color: visual.fundoDaCena,
                  child: Padding(
                    padding: const EdgeInsets.only(top: BichuEspaco.e4),
                    child: AspectRatio(
                      aspectRatio: proporcaoDaCena,
                      child: Image.asset(
                        cenaDoParque,
                        fit: BoxFit.cover,
                        alignment: Alignment.bottomCenter,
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
                        color: visual.estrutura,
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
