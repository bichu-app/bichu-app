import 'package:flutter/material.dart';

import '../../theme/bichu_colors.dart';
import '../../theme/bichu_tokens.g.dart';
import '../../theme/sistema_visual.dart';
import '../../widgets/botao_primario.dart';
import '../../widgets/cabecalho_ilustrado.dart';
import '../../widgets/formas_da_marca.dart';

/// O `Perfil` SEM SESSAO: a porta de quem ainda nao entrou.
///
/// APROVADO PELO CLIENTE EM 19/12/2026, a proposta C (a "versao com a
/// tagzinha"), em resposta ao pedido do mesmo dia: *"esta com o logo simples,
/// nao esta centralizado, nao tem nenhuma imagem mais bonita ou uma forma de
/// deixar mais agradavel?"*. Os retratos aprovados estao em
/// `docs/previas/visitante-19-12/proposta-c-393x852.png` e
/// `proposta-c-360x780.png`.
///
/// A barra carmim desce e vira um PALCO, com a foto da plaquinha da marca no
/// lugar do logotipo chapado e a saudacao em marfim. A onda separa o palco da
/// pagina, e embaixo ficam uma frase sobre a conta e os dois botoes (`Entrar`
/// e `Criar conta`, os mesmos destinos de antes).
///
/// Por isso a `TelaDeAba` deste estado vem sem a onda na barra
/// (`ondaNaBarra: false`): a onda e a do fim do palco.
class PortaDoVisitante extends StatelessWidget {
  const PortaDoVisitante({
    required this.aoEntrar,
    required this.aoCriarConta,
    super.key,
  });

  final VoidCallback aoEntrar;
  final VoidCallback aoCriarConta;

  /// A frase de baixo, citada pelo teste da tela.
  static const String frase =
      'Entre ou crie a sua conta para cadastrar seus pets, pedir a '
      'plaquinha e participar dos eventos.';

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final visual = SistemaVisual.de(context);
    final textos = Theme.of(context).textTheme;
    final alturaDaTela = MediaQuery.sizeOf(context).height;
    // A plaquinha cresce com a tela, entre 120 e 180 dp de altura.
    // Em dp inteiro: altura fracionada deixa um fio claro entre o palco e a
    // onda.
    final alturaDaPlaquinha = (alturaDaTela * 0.2)
        .clamp(120.0, 180.0)
        .roundToDouble();
    return _AlturaToda(
      filhos: <Widget>[
        ColoredBox(
          color: visual.barra,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(
              BichuEspaco.e6,
              BichuEspaco.e4,
              BichuEspaco.e6,
              BichuEspaco.e6,
            ),
            child: Column(
              children: <Widget>[
                ExcludeSemantics(
                  child: Image.asset(
                    IlustracoesDosFormularios.plaquinha,
                    height: alturaDaPlaquinha,
                    fit: BoxFit.contain,
                    filterQuality: FilterQuality.medium,
                  ),
                ),
                const SizedBox(height: BichuEspaco.e6),
                Text(
                  'Que bom ter você aqui',
                  textAlign: TextAlign.center,
                  style: textos.headlineSmall?.copyWith(
                    color: visual.sobreBarra,
                  ),
                ),
                const SizedBox(height: BichuEspaco.e2),
                Text(
                  'A comunidade dos pets do seu bairro.',
                  textAlign: TextAlign.center,
                  style: textos.bodyLarge?.copyWith(color: visual.sobreBarra),
                ),
              ],
            ),
          ),
        ),
        BainhaEmOnda(
          cor: visual.barra,
          pagina: visual.pagina,
          altura: BichuEspaco.e6,
        ),
        const Spacer(),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: BichuEspaco.e6),
          child: Text(
            frase,
            textAlign: TextAlign.center,
            style: textos.bodyLarge?.copyWith(color: cores.textSecondary),
          ),
        ),
        const Spacer(),
        const SizedBox(height: BichuEspaco.e6),
        Padding(
          padding: const EdgeInsets.fromLTRB(
            BichuEspaco.e4,
            0,
            BichuEspaco.e4,
            BichuEspaco.e4,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              BotaoPrimario(rotulo: 'Entrar', aoTocar: aoEntrar),
              const SizedBox(height: BichuEspaco.e3),
              BotaoSecundario(rotulo: 'Criar conta', aoTocar: aoCriarConta),
            ],
          ),
        ),
      ],
    );
  }
}

/// Ocupa a ALTURA TODA do corpo e rola quando nao cabe (fonte grande, tela
/// baixa). E o que tira o buraco de baixo da tela antiga.
class _AlturaToda extends StatelessWidget {
  const _AlturaToda({required this.filhos});

  final List<Widget> filhos;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, limites) => SingleChildScrollView(
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: limites.maxHeight),
          child: IntrinsicHeight(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: filhos,
            ),
          ),
        ),
      ),
    );
  }
}
