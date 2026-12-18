import 'package:flutter/material.dart';

import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';
import '../theme/direcao_de_previa.dart';
import '../theme/estilo_da_bancada.dart';
import '../theme/sistema_h.dart';

/// Uma opcao da lista fechada.
class ItemDeLista {
  const ItemDeLista({required this.codigo, required this.rotulo});

  final String codigo;
  final String rotulo;
}

/// O campo que abre uma **lista fechada**.
class SeletorDeLista extends StatelessWidget {
  const SeletorDeLista({
    required this.rotulo,
    required this.itens,
    required this.selecionado,
    required this.aoSelecionar,
    super.key,
    this.ajuda,
    this.erro,
    this.estadoInicial = 'Escolher na lista',
    this.habilitado = true,
  });

  final String rotulo;
  final List<ItemDeLista> itens;

  /// O codigo escolhido, ou nulo quando ainda nao ha escolha.
  final String? selecionado;

  final ValueChanged<String?> aoSelecionar;

  /// O requisito, dito antes da tentativa (UX secao 13).
  final String? ajuda;

  final String? erro;

  /// O que o campo mostra enquanto nada foi escolhido.
  final String estadoInicial;

  /// Falso enquanto a lista nao carregou.
  final bool habilitado;

  ItemDeLista? get _escolhido {
    for (final item in itens) {
      if (item.codigo == selecionado) return item;
    }
    return null;
  }

  Future<void> _abrir(BuildContext context) async {
    final escolha = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (context) => _FolhaDeEscolha(
        titulo: rotulo,
        itens: itens,
        selecionado: selecionado,
      ),
    );
    if (escolha == null) return;
    aoSelecionar(escolha);
  }

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final temErro = erro != null && erro!.isNotEmpty;
    final escolhido = _escolhido;

    // BANCADA DE PREVIA (17/12/2026): nas direcoes A, B e C o seletor veste a
    // mesma forma do campo de texto (preenchimento, raio `lg`, e o estado
    // desabilitado plano, com borda decorativa). No tema de hoje cada valor
    // abaixo e exatamente o que estava escrito aqui.
    final previa = BancadaDePrevia.ligada;
    final tintas = TintasDaDirecao.de(context);
    final raio = previa ? BichuRaio.lg : BichuRaio.md;
    final Color fundo = habilitado
        ? (previa ? tintas.campo : cores.surface)
        : (previa ? tintas.campoDesabilitado : cores.disabledSurface);
    final Color borda = temErro
        ? cores.error
        : (previa && !habilitado
              ? tintas.bordaDoCampoDesabilitado
              : cores.outlineControl);

    // RODADA 3 da bancada: o seletor veste a caixa do campo da variacao, e o
    // desabilitado segue o paragrafo 11.2 do guia: `disabled-surface` no
    // fundo, `on-disabled` na borda, no texto e no icone. Nulo no app.
    final estilo =
        BancadaDePrevia.comEstilo ? EstiloDaBancada.de(context) : null;
    final BoxDecoration decoracao;
    if (estilo == null) {
      decoracao = BoxDecoration(
        color: fundo,
        borderRadius: BorderRadius.circular(raio),
        border: Border.all(
          color: borda,
          width: temErro ? BichuBorda.medium : BichuBorda.hairline,
        ),
      );
    } else {
      decoracao = BoxDecoration(
        color: habilitado ? estilo.fundoDoCampo : cores.disabledSurface,
        borderRadius: BorderRadius.circular(EstiloDaBancada.raioDoCampo),
        border: Border.all(
          color: temErro
              ? cores.error
              : (habilitado ? estilo.bordaDoCampo : cores.onDisabled),
          width: temErro ? BichuBorda.medium : BichuBorda.hairline,
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(
          rotulo,
          // H CARMIM: com erro, o rotulo sai do carmim (paragrafo 6.4.1,
          // item 3 do guia). Ver `SistemaH.carmimNaEstrutura`.
          style: textos.labelLarge?.copyWith(
            color: temErro && SistemaH.carmimNaEstrutura
                ? cores.error
                : estilo?.rotulo ??
                    (previa ? tintas.rotulo : cores.textPrimary),
          ),
        ),
        SizedBox(
          height: previa || estilo != null ? BichuEspaco.e2 : BichuEspaco.e1,
        ),
        if (ajuda != null) ...<Widget>[
          Text(
            ajuda!,
            style: textos.bodyMedium?.copyWith(color: cores.textSecondary),
          ),
          const SizedBox(height: BichuEspaco.e2),
        ],
        Semantics(
          button: true,
          enabled: habilitado,
          label: '$rotulo, ${escolhido?.rotulo ?? estadoInicial}',
          excludeSemantics: true,
          onTap: habilitado ? () => _abrir(context) : null,
          child: InkWell(
            onTap: habilitado ? () => _abrir(context) : null,
            borderRadius: BorderRadius.circular(raio),
            focusColor: cores.focusRing,
            child: Container(
              constraints: const BoxConstraints(
                minHeight: BichuAlvoDeToque.min,
              ),
              padding: EdgeInsets.symmetric(
                horizontal: BichuEspaco.e4,
                vertical: estilo != null ? BichuEspaco.e4 : BichuEspaco.e3,
              ),
              decoration: decoracao,
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: Text(
                      escolhido?.rotulo ?? estadoInicial,
                      style: textos.bodyLarge?.copyWith(
                        color: estilo != null && !habilitado
                            ? cores.onDisabled
                            : escolhido == null
                                ? cores.textMuted
                                : cores.textPrimary,
                      ),
                    ),
                  ),
                  Icon(
                    estilo != null ? Icons.expand_more_rounded : Icons.expand_more,
                    color: estilo != null && !habilitado
                        ? cores.onDisabled
                        : cores.textSecondary,
                    semanticLabel: '',
                  ),
                ],
              ),
            ),
          ),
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
    );
  }
}

class _FolhaDeEscolha extends StatelessWidget {
  const _FolhaDeEscolha({
    required this.titulo,
    required this.itens,
    required this.selecionado,
  });

  final String titulo;
  final List<ItemDeLista> itens;
  final String? selecionado;

  @override
  Widget build(BuildContext context) {
    final textos = Theme.of(context).textTheme;

    return SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * 0.7,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: BichuEspaco.e6,
                vertical: BichuEspaco.e2,
              ),
              child: Semantics(
                header: true,
                child: Text(titulo, style: textos.titleLarge),
              ),
            ),
            Flexible(
              child: ListView.builder(
                shrinkWrap: true,
                itemCount: itens.length,
                itemBuilder: (context, i) {
                  final item = itens[i];
                  return ListTile(
                    minTileHeight: BichuAlvoDeToque.min,
                    title: Text(item.rotulo),
                    selected: item.codigo == selecionado,
                    trailing: item.codigo == selecionado
                        ? const Icon(Icons.check, semanticLabel: '')
                        : null,
                    onTap: () => Navigator.of(context).pop(item.codigo),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
