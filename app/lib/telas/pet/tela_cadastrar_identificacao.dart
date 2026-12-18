import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../roteamento/rotas.dart';
import '../../theme/bichu_tokens.g.dart';
import '../../widgets/barra_de_acao_fixa.dart';
import '../../widgets/botao_primario.dart';
import '../../widgets/cabecalho_ilustrado.dart';
import '../../widgets/painel_da_previa.dart';
import '../../widgets/saida_da_tela.dart';
import 'campos_do_pet.dart';
import 'rascunho_de_pet.dart';
import 'textos_do_cadastro.dart';

/// F1.3 — Cadastrar pet: identificacao.
class TelaCadastrarIdentificacao extends StatefulWidget {
  const TelaCadastrarIdentificacao({super.key, this.rascunhoExistente});

  /// Nulo quando a tela e o comeco do assistente, e nao nulo quando se volta a
  /// ela pelo `Voltar` de F1.4: o que foi digitado continua no lugar.
  final RascunhoDePet? rascunhoExistente;

  @override
  State<TelaCadastrarIdentificacao> createState() =>
      _TelaCadastrarIdentificacaoState();
}

class _TelaCadastrarIdentificacaoState
    extends State<TelaCadastrarIdentificacao> {
  late final RascunhoDePet _rascunho =
      widget.rascunhoExistente ?? RascunhoDePet();

  final GlobalKey<CamposDeIdentificacaoState> _campos =
      GlobalKey<CamposDeIdentificacaoState>();

  void _continuar() {
    if (_campos.currentState?.validar() != true) return;

    context.push(Rotas.cadastrarPetFoto, extra: _rascunho);
  }

  @override
  Widget build(BuildContext context) {
    // AS DUAS LEITURAS FICAM AQUI, ACIMA DO `Scaffold`, e nao dentro do
    // `body`: o `Scaffold` consome o recuo do teclado antes de entregar o
    // corpo, e la dentro `viewInsets.bottom` vem ZERADO. O cabecalho de
    // `widgets/cabecalho_ilustrado.dart` tem a medida inteira.
    final tecladoAberto = MediaQuery.viewInsetsOf(context).bottom > 0;
    final alturaDaTela = MediaQuery.sizeOf(context).height;

    return Scaffold(
      appBar: BarraDeConta(
        titulo: 'Cadastrar pet',
        saida: TipoDeSaida.voltar,
        // BANCADA DE PREVIA (17/12/2026): nulo fora das direcoes B e C.
        faixa: PalcoDaPrevia.faixaDe(IlustracoesDosFormularios.cadastroDePet),
      ),
      bottomNavigationBar: BarraDeAcaoFixa(
        acoes: <Widget>[
          BotaoPrimario(
            rotulo: TextosDoCadastro.continuar,
            critico: true,
            aoTocar: _continuar,
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(BichuEspaco.e4),
          children: <Widget>[
            // O CABECALHO ENTRA ACIMA DO PASSO, E NAO NO LUGAR DELE.
            // `IndicadorDePasso` diz `Passo 1 de 3` em texto, e ha portao
            // cobrando esse texto em `test/telas/cadastrar_identificacao_test
            // .dart`. A imagem e decoracao; o passo e informacao.
            if (!tecladoAberto) ...<Widget>[
              CabecalhoIlustrado(
                caminho: IlustracoesDosFormularios.cadastroDePet,
                alturaDaTela: alturaDaTela,
              ),
              const SizedBox(height: BichuEspaco.e6),
            ],
            const IndicadorDePasso(
              passo: 1,
              total: 3,
              titulo: TextosDoCadastro.tituloIdentificacao,
            ),
            const SizedBox(height: BichuEspaco.e6),
            // BANCADA DE PREVIA (17/12/2026): so desenha painel nas direcoes
            // B e C. No tema de hoje e uma `Column` de um filho.
            PainelDaPrevia(
              children: <Widget>[
                CamposDeIdentificacao(key: _campos, rascunho: _rascunho),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
