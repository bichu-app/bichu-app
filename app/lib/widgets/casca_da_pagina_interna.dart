import 'package:flutter/material.dart';

import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';
import '../theme/estilo_da_bancada.dart';
import '../theme/sistema_h.dart';

/// A CASCA DAS PAGINAS INTERNAS: capa, `Voltar` flutuante e a barra que volta
/// com a rolagem.
class CascaDaPaginaInterna extends StatefulWidget {
  const CascaDaPaginaInterna({
    required this.nome,
    required this.prefixoAnunciado,
    required this.aoVoltar,
    required this.filhos,
    super.key,
    this.temCapa = true,
    this.proporcaoDaCapa = 16 / 9,
    this.recuo = const EdgeInsets.only(bottom: BichuEspaco.e8),
  });

  /// O nome da coisa que a pagina mostra: o titulo do evento, o nome do local.
  final String nome;

  /// A palavra que diz QUE TIPO de pagina e esta, no anuncio da rota:
  /// `'Evento'`, `'Local'`.
  final String prefixoAnunciado;

  final VoidCallback aoVoltar;

  /// O conteudo da pagina, do jeito que ela monta.
  final List<Widget> filhos;

  /// Ha uma capa de borda a borda no topo?
  final bool temCapa;

  /// A proporcao da capa, que e o que decide ONDE a barra entra.
  final double proporcaoDaCapa;

  /// O recuo do `ListView`. O evento usa so o rodape; o local usa vertical.
  final EdgeInsetsGeometry recuo;

  @override
  State<CascaDaPaginaInterna> createState() => _CascaDaPaginaInternaState();
}

class _CascaDaPaginaInternaState extends State<CascaDaPaginaInterna> {
  final ScrollController _rolagem = ScrollController();
  bool _rolou = false;

  @override
  void initState() {
    super.initState();
    _rolagem.addListener(_aoRolar);
  }

  @override
  void dispose() {
    _rolagem.dispose();
    super.dispose();
  }

  bool get _barraVisivel => !widget.temCapa || _rolou;

  /// SISTEMA H (bancada, acabamento de 17/12): a pagina com capa nasce com a
  /// barra TERRA da casca, e a capa comeca LOGO ABAIXO dela, de borda a
  /// borda, como a cena das telas de formulario. A barra nao cobre a capa: a
  /// lista desce a altura da barra. Em repouso a barra so tem o `Voltar`; o
  /// nome entra nela com a rolagem, no mesmo ponto de hoje.
  bool get _barraDesdeORepouso => SistemaH.ligado && widget.temCapa;

  void _aoRolar() {
    final largura = MediaQuery.sizeOf(context).width;
    final limite =
        largura / widget.proporcaoDaCapa - BichuAlvoDeToque.min;
    final rolou = _rolagem.hasClients && _rolagem.offset > limite;
    if (rolou != _rolou) setState(() => _rolou = rolou);
  }

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    // SISTEMA H (bancada): a barra que volta com a rolagem e TERRA, como toda
    // barra de topo do sistema, e nao a superficie cinza de hoje.
    final estilo = SistemaH.ligado ? EstiloDaBancada.de(context) : null;

    final corpo = SafeArea(
        child: Semantics(
          scopesRoute: true,
          namesRoute: true,
          explicitChildNodes: true,
          label: '${widget.prefixoAnunciado}: ${widget.nome}',
          child: Stack(
            children: <Widget>[
              ListView(
                controller: _rolagem,
                padding: _barraDesdeORepouso
                    ? const EdgeInsets.only(top: BichuAlvoDeToque.critico)
                        .add(widget.recuo)
                    : widget.recuo,
                children: widget.filhos,
              ),
              if (_barraVisivel || _barraDesdeORepouso)
                Positioned(
                  left: 0,
                  right: 0,
                  top: 0,
                  child: Material(
                    color: estilo?.barraDeTopo ?? cores.surface,
                    elevation: 0,
                    child: Container(
                      height: BichuAlvoDeToque.critico,
                      decoration: estilo != null
                          ? BoxDecoration(
                              boxShadow: _barraVisivel ? BichuSombra.sm : null,
                            )
                          : BoxDecoration(
                        border: Border(
                          bottom: BorderSide(
                            color: cores.outline,
                            width: BichuBorda.hairline,
                          ),
                        ),
                        boxShadow:
                            Theme.of(context).brightness == Brightness.dark
                                ? null
                                : BichuSombra.sm,
                      ),
                      child: Row(
                        children: <Widget>[
                          if (estilo != null)
                            IconTheme.merge(
                              data: IconThemeData(color: estilo.tintaDaBarra),
                              child: BotaoVoltarNaBarra(
                                aoTocar: widget.aoVoltar,
                              ),
                            )
                          else
                          BotaoVoltarNaBarra(aoTocar: widget.aoVoltar),
                          if (_barraVisivel)
                          Expanded(
                            child: Text(
                              widget.nome,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: estilo != null
                                  ? textos.titleMedium?.copyWith(
                                      color: estilo.tintaDaBarra,
                                    )
                                  : textos.titleMedium,
                            ),
                          ),
                          const SizedBox(width: BichuEspaco.e4),
                        ],
                      ),
                    ),
                  ),
                )
              else
                Positioned(
                  left: BichuEspaco.e2,
                  top: BichuEspaco.e2,
                  child: BotaoVoltarSobreMidia(aoTocar: widget.aoVoltar),
                ),
            ],
          ),
        ),
      );

    // SISTEMA H (bancada): a faixa da barra de status do aparelho e TERRA
    // desde o repouso, com a barra visivel ou com o veu sobre a capa. A casca
    // desenha a propria barra dentro da area segura, entao a faixa de cima e
    // pintada aqui. A arvore e a mesma nos dois estados da barra, para a
    // rolagem nao perder a posicao.
    if (estilo != null) {
      return Scaffold(
        body: Stack(
          children: <Widget>[
            Positioned(
              left: 0,
              right: 0,
              top: 0,
              height: MediaQuery.paddingOf(context).top,
              child: ColoredBox(color: estilo.barraDeTopo),
            ),
            corpo,
          ],
        ),
      );
    }
    return Scaffold(body: corpo);
  }
}

/// `Voltar` sobre superficie de tema: a barra de topo normal e a casca de carga
/// e de falha das paginas internas.
class BotaoVoltarNaBarra extends StatelessWidget {
  const BotaoVoltarNaBarra({required this.aoTocar, super.key});

  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      onPressed: aoTocar,
      tooltip: 'Voltar',
      icon: Icon(
        SistemaH.ligado ? Icons.arrow_back_rounded : Icons.arrow_back,
      ),
      constraints: const BoxConstraints(
        minWidth: BichuAlvoDeToque.critico,
        minHeight: BichuAlvoDeToque.critico,
      ),
      // SISTEMA H (bancada): este botao so vive em barra de topo, e a barra
      // e terra; a seta vai na tinta que a barra da aos icones dela.
      color: SistemaH.ligado
          ? IconTheme.of(context).color
          : BichuColors.of(context).cores.textPrimary,
    );
  }
}

/// `Botao sobre midia`: 48 dp, fundo `surface`, sombra propria, para o
/// contraste nao depender da foto (24.12.1 e 24.12.6).
class BotaoVoltarSobreMidia extends StatelessWidget {
  const BotaoVoltarSobreMidia({required this.aoTocar, super.key});

  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final escuro = Theme.of(context).brightness == Brightness.dark;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: cores.surface,
        shape: BoxShape.circle,
        boxShadow: escuro ? null : BichuSombra.md,
        border: escuro
            ? Border.all(color: cores.outline, width: BichuBorda.hairline)
            : null,
      ),
      child: IconButton(
        onPressed: aoTocar,
        tooltip: 'Voltar',
        icon: Icon(
          SistemaH.ligado ? Icons.arrow_back_rounded : Icons.arrow_back,
        ),
        constraints: const BoxConstraints(
          minWidth: BichuAlvoDeToque.min,
          minHeight: BichuAlvoDeToque.min,
        ),
        color: SistemaH.ligado ? cores.primary : cores.textPrimary,
      ),
    );
  }
}
