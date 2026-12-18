import 'package:flutter/material.dart';

import '../theme/bichu_tokens.g.dart';
import '../theme/sistema_visual.dart';

/// O cartao que agrupa os campos de um formulario (visual de 17/12/2026).
///
/// Papel com raio 16, recuo de 16, separado da pagina pela sombra `sm` no
/// claro e pela linha de 1 dp no escuro ([SistemaVisual.cartaoDe]).
///
/// Ele agrupa, e NAO nomeia: nenhum titulo de secao entra, porque texto novo
/// na tela e decisao de conteudo. Os filhos sao os mesmos, na mesma ordem e
/// esticados do mesmo jeito que na `Column` que ele substitui; a ordem de foco
/// nao muda.
class PainelDeCampos extends StatelessWidget {
  const PainelDeCampos({required this.children, super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(BichuEspaco.e4),
      decoration: SistemaVisual.de(context).cartaoDe(
        BoxDecoration(borderRadius: BorderRadius.circular(BichuRaio.lg)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    );
  }
}
