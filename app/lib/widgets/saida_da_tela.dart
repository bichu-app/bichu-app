import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../roteamento/rotas.dart';
import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';
import '../theme/direcao_de_previa.dart';
import '../theme/estilo_da_bancada.dart';

/// O que a saida promete a quem toca nela.
enum TipoDeSaida {
  /// A tela e um **desvio**: o passo anterior existe e continua na pilha.
  voltar,

  /// A tela e um **destino**: o passo anterior foi substituido de proposito e
  /// nao existe mais.
  fechar,
}

/// O controle de saida das telas que cobrem a casca de abas.
class SaidaDaTela extends StatelessWidget {
  const SaidaDaTela({
    required this.tipo,
    super.key,
    this.escape = Rotas.pets,
    this.resultado,
    this.cor,
  });

  final TipoDeSaida tipo;

  /// A cor do glifo, quando o fundo atras dele **nao e superficie do tema**.
  final Color? cor;

  /// O valor que [BuildContext.pop] devolve a quem empilhou a tela.
  final Object? Function()? resultado;

  /// Para onde ir quando nao ha nada para desempilhar.
  final String escape;

  @override
  Widget build(BuildContext context) {
    final voltar = tipo == TipoDeSaida.voltar;
    final rotulo = voltar ? 'Voltar' : 'Fechar';

    return IconButton(
      onPressed: () {
        if (context.canPop()) {
          final valor = resultado?.call();
          if (valor == null) {
            context.pop();
          } else {
            context.pop(valor);
          }
          return;
        }
        context.go(escape);
      },
      tooltip: rotulo,
      icon: Icon(
        BancadaDePrevia.comEstilo
            ? (voltar ? Icons.arrow_back_rounded : Icons.close_rounded)
            : (voltar ? Icons.arrow_back : Icons.close),
      ),
      iconSize: 24,
      constraints: const BoxConstraints(
        minWidth: BichuAlvoDeToque.critico,
        minHeight: BichuAlvoDeToque.critico,
      ),
      padding: EdgeInsets.zero,
      color: cor ?? BichuColors.of(context).cores.textPrimary,
      focusColor: BichuColors.of(context).cores.focusRing,
      style: IconButton.styleFrom(
        minimumSize: const Size.square(BichuAlvoDeToque.critico),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.sm),
        ),
      ),
    );
  }
}

/// A barra de topo das telas de conta: titulo e saida, sempre as duas.
class BarraDeConta extends StatelessWidget implements PreferredSizeWidget {
  const BarraDeConta({
    required this.titulo,
    required this.saida,
    super.key,
    this.escape = Rotas.pets,
    this.resultado,
    this.faixa,
  });

  final String titulo;
  final TipoDeSaida saida;
  final String escape;

  /// BANCADA DE PREVIA (17/12/2026), direcoes B e C: o tom da faixa de topo.
  /// A barra veste o mesmo preenchimento do palco da ilustracao, e os dois
  /// viram um bloco so. Nulo, que e o que o app passa, pinta a barra de hoje.
  final TomDeMarca? faixa;

  /// Repassado a [SaidaDaTela.resultado].
  final Object? Function()? resultado;

  @override
  Size get preferredSize =>
      const Size.fromHeight(BichuAlvoDeToque.critico);

  @override
  Widget build(BuildContext context) {
    if (BancadaDePrevia.comEstilo) {
      // RODADA 3. A cor da barra e a do titulo ja vem do tema da variacao;
      // aqui entra so a tinta da saida.
      //
      // A primeira passada tinha a trilha de patinhas da marca no canto
      // direito. Saiu: numa barra de 64 dp cada patinha fica com 8 dp e le
      // como sujeira, que e o que o paragrafo 10.4 do guia ja avisava.
      final estilo = EstiloDaBancada.de(context);
      return AppBar(
        toolbarHeight: BichuAlvoDeToque.critico,
        leadingWidth: BichuAlvoDeToque.critico,
        leading: SaidaDaTela(
          tipo: saida,
          escape: escape,
          resultado: resultado,
          cor: estilo.tintaDaBarra,
        ),
        title: Text(titulo),
      );
    }
    final tom = faixa;
    if (tom != null) {
      final cores = BichuColors.of(context).cores;
      return AppBar(
        toolbarHeight: BichuAlvoDeToque.critico,
        leadingWidth: BichuAlvoDeToque.critico,
        backgroundColor: tom.preenchimento(cores),
        foregroundColor: tom.tinta(cores),
        leading: SaidaDaTela(
          tipo: saida,
          escape: escape,
          resultado: resultado,
          cor: tom.tinta(cores),
        ),
        title: Text(titulo),
      );
    }
    return AppBar(
      toolbarHeight: BichuAlvoDeToque.critico,
      leadingWidth: BichuAlvoDeToque.critico,
      leading: SaidaDaTela(tipo: saida, escape: escape, resultado: resultado),
      title: Text(titulo),
    );
  }
}
