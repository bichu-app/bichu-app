/// A ENTRADA UNICA DE CONEXOES: `Conexões` · `Pendentes` · `Bloqueados`.
library;

import 'dart:async';

import 'package:flutter/material.dart';

import '../../api/conexoes_api.dart';
import '../../api/falhas.dart';
import '../../api/seguranca_api.dart';
import '../../theme/sistema_visual.dart';
import '../../theme/bichu_tokens.g.dart';
import '../seguranca/tela_de_bloqueados.dart';
import 'tela_minhas_conexoes.dart';
import 'tela_pedidos_de_conexao.dart';

/// As tres abas, na ordem em que o cliente as pediu.
enum AbaDeConexoes {
  conexoes('Conexões'),
  pendentes('Pendentes'),
  bloqueados('Bloqueados');

  const AbaDeConexoes(this.rotulo);

  /// O que a aba diz. **`Bloqueados` e nao `Usuários bloqueados`**: a palavra
  /// que a pessoa procura e `bloqueados`, e a barra tem tres rotulos para
  /// acomodar.
  final String rotulo;
}

class TelaDeConexoes extends StatefulWidget {
  const TelaDeConexoes({
    required this.conexoes,
    required this.seguranca,
    super.key,
    this.abaInicial = AbaDeConexoes.conexoes,
  });

  final ConexoesApi conexoes;
  final SegurancaApi seguranca;

  /// Em qual aba a tela POUSA.
  final AbaDeConexoes abaInicial;

  @override
  State<TelaDeConexoes> createState() => _EstadoDeConexoes();
}

class _EstadoDeConexoes extends State<TelaDeConexoes>
    with SingleTickerProviderStateMixin {
  late final TabController _abas = TabController(
    length: AbaDeConexoes.values.length,
    initialIndex: widget.abaInicial.index,
    vsync: this,
  );

  int? _recebidos;

  @override
  void initState() {
    super.initState();
    unawaited(_lerOResumo());
  }

  @override
  void dispose() {
    _abas.dispose();
    super.dispose();
  }

  Future<void> _lerOResumo() async {
    try {
      final resumo = await widget.conexoes.resumo();
      if (!mounted) return;
      setState(() => _recebidos = resumo.requestsReceivedCount);
    } on Object catch (erro) {
      if (!mounted) return;
      if (erro is! FalhaDeChamada) {
        // **SILENCIO DELIBERADO, e nao esquecimento** -- o mesmo arranjo de `FiacaoDoPasskey.reconciliarComAConta`, e pela mesma razao.
      }
      setState(() => _recebidos = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final visual = SistemaVisual.de(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text(TelaDeMinhasConexoes.titulo),
        // As abas moram DENTRO da barra carmim. A cor padrao do M3 e o
        // `primary`, o mesmo carmim da barra: rotulo invisivel. Aqui o rotulo
        // e o marfim da barra (7,70:1 no claro, 9,30:1 no escuro) e a aba
        // escolhida e marcada pelo traco manteiga, que nunca e texto.
        bottom: TabBar(
          controller: _abas,
          isScrollable: true,
          tabAlignment: TabAlignment.start,
          labelColor: visual.sobreBarra,
          unselectedLabelColor: visual.sobreBarra,
          indicatorColor: visual.manteiga,
          dividerHeight: 0,
          tabs: <Widget>[
            for (final aba in AbaDeConexoes.values)
              Tab(
                height: BichuAlvoDeToque.min,
                child: aba == AbaDeConexoes.pendentes
                    ? _RotuloComContador(
                        rotulo: aba.rotulo,
                        contador: _recebidos,
                      )
                    : Text(aba.rotulo),
              ),
          ],
        ),
      ),
      body: SafeArea(
        top: false,
        child: TabBarView(
          controller: _abas,
          children: <Widget>[
            TelaDeMinhasConexoes(conexoes: widget.conexoes),
            TelaDePedidosDeConexao(
              conexoes: widget.conexoes,
              aoMudarOsPedidos: () => unawaited(_lerOResumo()),
            ),
            TelaDeBloqueados(seguranca: widget.seguranca),
          ],
        ),
      ),
    );
  }
}

/// O rotulo de uma aba com a pastilha do numero ao lado.
class _RotuloComContador extends StatelessWidget {
  const _RotuloComContador({required this.rotulo, required this.contador});

  final String rotulo;
  final int? contador;

  @override
  Widget build(BuildContext context) {
    final quantos = contador;
    if (quantos == null || quantos <= 0) return Text(rotulo);

    final textos = Theme.of(context).textTheme;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text(rotulo),
        const SizedBox(width: BichuEspaco.e2),
        Semantics(
          label: TelaDePedidosDeConexao.quantosEsperam(quantos),
          excludeSemantics: true,
          child: Container(
            constraints: const BoxConstraints(minWidth: 20),
            height: 20,
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(horizontal: BichuEspaco.e1),
            decoration: BoxDecoration(
              // O contador mora na barra carmim: e o do sino, manteiga com a
              // tinta escura. Carmim sobre carmim nao se veria.
              color: SistemaVisual.de(context).manteiga,
              borderRadius: BorderRadius.circular(BichuRaio.full),
            ),
            child: Text(
              '$quantos',
              style: textos.labelSmall?.copyWith(
                color: SistemaVisual.de(context).sobreManteiga,
              ),
            ),
          ),
        ),
      ],
    );
  }
}
