import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../api/falhas.dart';
import '../api/mensagens_de_erro.dart';
import '../api/modelos_pet.dart';
import '../api/problem.dart';
import '../escopo.dart';
import '../telas/escanear/tela_do_pet_da_tag.dart';
import '../theme/bichu_tokens.g.dart';
import '../widgets/faixa_de_aviso.dart';
import '../widgets/saida_da_tela.dart';
import 'rotas.dart';

/// `/t/<codigo>` ABERTO PELO ENDERECO DA PLAQUINHA (App Links, 18/12/2026).
///
/// Ate o NFC de 16/12 quem chegava a [TelaDoPetDaTag] era o leitor de QR, que
/// resolvia o codigo ANTES de navegar e entregava a [TagResolvida] no `extra`.
/// Pelo link nao ha `extra`: o sistema entrega so o endereco. Esta peca faz a
/// resolucao que o leitor fazia (`GET /tags/{code}`, publico) e, resolvida,
/// mostra a MESMA [TelaDoPetDaTag], sem copia, nas tres formas dela (dono,
/// achador sem caso, achador com o pet perdido), inclusive para quem nao tem
/// conta.
///
/// Mora em `roteamento/` e nao em `telas/` porque nao desenha tela nova: o
/// carregamento e as falhas usam as pecas que [TelaDoPetDaTag] e
/// `TelaDoCasoPublico` ja usam (`SaidaDaTela`, `FaixaDeAviso`), e o corpo de
/// sucesso e a tela que ja existia.
///
/// **A FALHA NUNCA E CRUA.** Codigo malformado, inexistente ou de tag
/// desativada mostram o texto do contrato e a saida comum da UX 12.4,
/// `Registrar que achei um pet`; sem conexao ou servidor fora, `Tentar de
/// novo`.
class PetDaTagPeloEndereco extends StatefulWidget {
  const PetDaTagPeloEndereco({required this.codigo, super.key});

  /// O codigo da plaquinha, como veio no caminho da rota.
  final String codigo;

  @override
  State<PetDaTagPeloEndereco> createState() => _PetDaTagPeloEnderecoState();
}

class _PetDaTagPeloEnderecoState extends State<PetDaTagPeloEndereco> {
  TagResolvida? _tag;
  MensagemDeErro? _falha;
  bool _iniciou = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_iniciou) return;
    _iniciou = true;
    _carregar();
  }

  Future<void> _carregar() async {
    if (!mounted) return;
    setState(() {
      _tag = null;
      _falha = null;
    });
    try {
      final tag = await Escopo.of(context).tags.resolver(widget.codigo);
      if (!mounted) return;
      setState(() => _tag = tag);
    } on FalhaDeChamada catch (falha) {
      if (!mounted) return;
      setState(() => _falha = MensagensDeErro.de(falha));
    } on Object catch (erro, pilha) {
      registrarFalhaInesperada(erro, pilha, onde: 'ao abrir a tag pelo link');
      if (!mounted) return;
      setState(() {
        _falha = const MensagemDeErro(
          texto: MensagensDeErro.servidorFora,
          acao: MensagensDeErro.tentarDeNovo,
        );
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final tag = _tag;
    if (tag != null) return TelaDoPetDaTag(tag: tag, codigo: widget.codigo);

    final falha = _falha;
    return Scaffold(
      appBar: AppBar(leading: const SaidaDaTela(tipo: TipoDeSaida.voltar)),
      body: SafeArea(
        child: falha == null
            ? const Center(child: CircularProgressIndicator())
            : Padding(
                padding: const EdgeInsets.all(BichuEspaco.e4),
                child: _faixaDaFalha(context, falha),
              ),
      ),
    );
  }

  Widget _faixaDaFalha(BuildContext context, MensagemDeErro falha) {
    if (falha.proximaAcao == ProximaAcao.registrarAchadoAvulso) {
      return FaixaDeAviso(
        texto: falha.texto,
        rotuloDaAcao: falha.acao ?? MensagensDeErro.registrarAchado,
        aoTocarNaAcao: () => context.push(Rotas.registrarAchado),
      );
    }
    return FaixaDeAviso(
      texto: falha.texto,
      rotuloDaAcao: MensagensDeErro.tentarDeNovo,
      aoTocarNaAcao: _carregar,
    );
  }
}
