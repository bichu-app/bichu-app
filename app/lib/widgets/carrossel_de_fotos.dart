import 'package:flutter/material.dart';

import '../api/modelos_loja.dart';
import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';

/// O carrossel de fotos de um cartao de listagem.
class CarrosselDeFotos extends StatefulWidget {
  const CarrosselDeFotos({
    required this.fotos,
    required this.titulo,
    required this.altura,
    this.largura,
    this.controlesSobreAFoto = false,
    super.key,
  });

  /// As fotos, na ordem do painel.
  final List<ImagemDoProduto> fotos;

  /// O titulo do produto, para a reserva do texto alternativo.
  final String titulo;

  /// A altura da area de foto, em dp.
  final double altura;

  /// A largura da area de foto, em dp, ou nulo para ocupar a largura toda.
  ///
  /// **Com largura, o carrossel e COMPACTO** (a foto quadrada do cartao da
  /// `Loja`, Trello do cliente, 18/12/2026): as setas continuam com alvo de 48
  /// dp, e o indicador vira o contador `1/3`, porque os pontos nao cabem entre
  /// duas setas numa coluna estreita.
  final double? largura;

  /// As setas e o contador vao SOBRE a foto, e o carrossel ocupa so a
  /// [altura] da foto (cliente, 23/12/2026, na grade de duas colunas da
  /// `Loja`: *"pode colocar as setas sobre a foto na loja"*). Desligado, as
  /// setas ficam embaixo da foto, como antes.
  ///
  /// Cada seta e um circulo de `surface` com contorno `outlineControl` e a
  /// sombra `sm`, legivel sobre foto clara e escura; o alvo continua com 48
  /// dp. A seta desabilitada (na ponta) ENGOLE o toque, para ele nao vazar
  /// para o cartao de baixo e abrir o site do parceiro.
  final bool controlesSobreAFoto;

  @override
  State<CarrosselDeFotos> createState() => _CarrosselDeFotosState();
}

class _CarrosselDeFotosState extends State<CarrosselDeFotos> {
  final PageController _quadros = PageController();
  int _atual = 0;

  @override
  void dispose() {
    _quadros.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(CarrosselDeFotos anterior) {
    super.didUpdateWidget(anterior);
    if (widget.fotos.length != anterior.fotos.length && _atual != 0) {
      _atual = 0;
      if (_quadros.hasClients) _quadros.jumpToPage(0);
    }
  }

  void _ir(int destino) {
    final limite = widget.fotos.length - 1;
    if (destino < 0 || destino > limite) return;
    _quadros.animateToPage(
      destino,
      duration: const Duration(milliseconds: 220),
      curve: Curves.easeOut,
    );
  }

  @override
  Widget build(BuildContext context) {
    final fotos = widget.fotos;
    if (fotos.isEmpty) return const SizedBox.shrink();

    if (fotos.length == 1) {
      return _Quadro(
        foto: fotos.first,
        titulo: widget.titulo,
        altura: widget.altura,
        largura: widget.largura,
      );
    }

    final quadros = PageView.builder(
      controller: _quadros,
      itemCount: fotos.length,
      onPageChanged: (indice) => setState(() => _atual = indice),
      itemBuilder: (contexto, indice) => _Quadro(
        foto: fotos[indice],
        titulo: widget.titulo,
        altura: widget.altura,
        largura: widget.largura,
      ),
    );

    if (widget.controlesSobreAFoto) {
      return SizedBox(
        height: widget.altura,
        width: widget.largura,
        child: Stack(
          children: <Widget>[
            Positioned.fill(child: quadros),
            Positioned(
              left: 0,
              top: 0,
              bottom: 0,
              child: Center(
                child: _SetaSobreAFoto(
                  icone: Icons.chevron_left,
                  rotulo: 'Foto anterior',
                  aoTocar: _atual == 0 ? null : () => _ir(_atual - 1),
                ),
              ),
            ),
            Positioned(
              right: 0,
              top: 0,
              bottom: 0,
              child: Center(
                child: _SetaSobreAFoto(
                  icone: Icons.chevron_right,
                  rotulo: 'Próxima foto',
                  aoTocar: _atual == fotos.length - 1
                      ? null
                      : () => _ir(_atual + 1),
                ),
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: BichuEspaco.e2,
              child: Center(
                child: _ContadorSobreAFoto(
                  atual: _atual,
                  total: fotos.length,
                ),
              ),
            ),
          ],
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        SizedBox(
          height: widget.altura,
          width: widget.largura,
          child: quadros,
        ),
        const SizedBox(height: BichuEspaco.e2),
        _Controles(
          compacto: widget.largura != null,
          atual: _atual,
          total: fotos.length,
          aoAnterior: _atual == 0 ? null : () => _ir(_atual - 1),
          aoProxima: _atual == fotos.length - 1 ? null : () => _ir(_atual + 1),
        ),
      ],
    );
  }
}

/// Uma foto do carrossel.
class _Quadro extends StatelessWidget {
  const _Quadro({
    required this.foto,
    required this.titulo,
    required this.altura,
    this.largura,
  });

  final ImagemDoProduto foto;
  final String titulo;
  final double altura;
  final double? largura;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(BichuRaio.md),
      child: Image.network(
        foto.url,
        height: altura,
        width: largura ?? double.infinity,
        fit: BoxFit.cover,
        semanticLabel: foto.nomeDaImagem(titulo),
        errorBuilder: (_, _, _) => const SizedBox.shrink(),
      ),
    );
  }
}

/// O indicador e a navegacao sem arrasto.
class _Controles extends StatelessWidget {
  const _Controles({
    required this.compacto,
    required this.atual,
    required this.total,
    required this.aoAnterior,
    required this.aoProxima,
  });

  /// Coluna estreita: contador curto (`1/3`) no lugar dos pontos.
  final bool compacto;
  final int atual;
  final int total;
  final VoidCallback? aoAnterior;
  final VoidCallback? aoProxima;

  static const int _maximoDePontos = 5;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final contador = '${atual + 1} de $total';

    if (compacto) {
      return Row(
        children: <Widget>[
          _Seta(
            icone: Icons.chevron_left,
            rotulo: 'Foto anterior',
            aoTocar: aoAnterior,
          ),
          Expanded(
            child: Semantics(
              label: 'Foto $contador',
              container: true,
              excludeSemantics: true,
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  '${atual + 1}/$total',
                  style: textos.labelMedium?.copyWith(
                    color: cores.textSecondary,
                  ),
                ),
              ),
            ),
          ),
          _Seta(
            icone: Icons.chevron_right,
            rotulo: 'Próxima foto',
            aoTocar: aoProxima,
          ),
        ],
      );
    }

    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: <Widget>[
        _Seta(
          icone: Icons.chevron_left,
          rotulo: 'Foto anterior',
          aoTocar: aoAnterior,
        ),
        Semantics(
          label: 'Foto $contador',
          container: true,
          excludeSemantics: true,
          child: total <= _maximoDePontos
              ? Row(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    for (var i = 0; i < total; i++)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 3),
                        child: Container(
                          width: 8,
                          height: 8,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: i == atual ? cores.primary : cores.surface,
                            border: Border.all(
                              color: i == atual ? cores.primary : cores.outline,
                              width: BichuBorda.hairline,
                            ),
                          ),
                        ),
                      ),
                  ],
                )
              : Text(
                  contador,
                  style: textos.labelMedium?.copyWith(
                    color: cores.textSecondary,
                  ),
                ),
        ),
        _Seta(
          icone: Icons.chevron_right,
          rotulo: 'Próxima foto',
          aoTocar: aoProxima,
        ),
      ],
    );
  }
}

/// Uma seta do carrossel. Alvo de 48 dp (`BichuAlvoDeToque.min`), com nome.
class _Seta extends StatelessWidget {
  const _Seta({
    required this.icone,
    required this.rotulo,
    required this.aoTocar,
  });

  final IconData icone;
  final String rotulo;

  /// Nulo na ponta da lista: o botao fica **desabilitado e visivel**, e nao
  /// escondido.
  final VoidCallback? aoTocar;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    return IconButton(
      onPressed: aoTocar,
      tooltip: rotulo,
      icon: Icon(icone),
      iconSize: 24,
      constraints: const BoxConstraints(
        minWidth: BichuAlvoDeToque.min,
        minHeight: BichuAlvoDeToque.min,
      ),
      padding: EdgeInsets.zero,
      color: cores.textPrimary,
      disabledColor: cores.onDisabled,
      focusColor: cores.focusRing,
      style: IconButton.styleFrom(
        minimumSize: const Size.square(BichuAlvoDeToque.min),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.sm),
        ),
      ),
    );
  }
}

/// O contador `1/3` sobre a foto: pilula de `surface` com contorno
/// `outlineControl`.
class _ContadorSobreAFoto extends StatelessWidget {
  const _ContadorSobreAFoto({required this.atual, required this.total});

  final int atual;
  final int total;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    return Semantics(
      label: 'Foto ${atual + 1} de $total',
      container: true,
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.symmetric(
          horizontal: BichuEspaco.e2,
          vertical: BichuEspaco.e0,
        ),
        decoration: BoxDecoration(
          color: cores.surface,
          borderRadius: BorderRadius.circular(BichuRaio.full),
          border: Border.all(
            color: cores.outlineControl,
            width: BichuBorda.hairline,
          ),
          boxShadow: BichuSombra.sm,
        ),
        child: Text(
          '${atual + 1}/$total',
          style: textos.labelMedium?.copyWith(color: cores.textPrimary),
        ),
      ),
    );
  }
}

/// Uma seta SOBRE a foto: circulo de 32 dp de `surface` dentro de um alvo de
/// 48 dp. Desabilitada, continua visivel e ENGOLE o toque.
class _SetaSobreAFoto extends StatelessWidget {
  const _SetaSobreAFoto({
    required this.icone,
    required this.rotulo,
    required this.aoTocar,
  });

  final IconData icone;
  final String rotulo;
  final VoidCallback? aoTocar;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final ativa = aoTocar != null;
    return Semantics(
      button: true,
      enabled: ativa,
      label: rotulo,
      excludeSemantics: true,
      onTap: aoTocar,
      child: Tooltip(
        message: rotulo,
        excludeFromSemantics: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          // Desabilitada, o toque e consumido aqui e nao chega ao cartao.
          onTap: aoTocar ?? () {},
          excludeFromSemantics: true,
          child: SizedBox.square(
            dimension: BichuAlvoDeToque.min,
            child: Center(
              child: Container(
                width: BichuEspaco.e8,
                height: BichuEspaco.e8,
                decoration: BoxDecoration(
                  color: cores.surface,
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: cores.outlineControl,
                    width: BichuBorda.hairline,
                  ),
                  boxShadow: BichuSombra.sm,
                ),
                child: Icon(
                  icone,
                  size: 24,
                  color: ativa ? cores.textPrimary : cores.onDisabled,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
