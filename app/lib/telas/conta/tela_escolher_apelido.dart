/// A ESCOLHA DO APELIDO DE QUEM JA TEM CONTA SEM ELE (cliente, 18/12/2026:
/// "segue com a opcao a"): o apelido passa a ser obrigatorio, e quem nao tem e
/// convidado a criar um ao abrir o app.
///
/// **Ela bloqueia, e nao se adia.** O pedido e "obrigatorio", e a conversa
/// entre conexoes e enderecada pelo apelido: adiar deixaria a pessoa usando o
/// app sem que as conexoes consigam mandar mensagem a ela. Quem a poe na frente
/// e o `redirect` de `criarRoteador` (`rotas.dart`), e nao um `if` nesta tela:
/// e la que toda navegacao passa. Duas saidas continuam abertas:
///
/// - **sair da conta**, sempre, por esta tela;
/// - **o socorro ao pet achado** (plaquinha, leitor, caso publico), que
///   funciona ate sem conta e nunca espera o apelido (`Rotas.passaSemApelido`).
///
/// **Nada de operacao nova**: grava por `PATCH /v1/me` (`updateMe`), a mesma
/// rota de `Dados pessoais`, com a mesma faixa, o mesmo filtro e as mesmas tres
/// sugestoes derivadas do que foi digitado (`formato/apelido.dart`). O apelido
/// tomado so aparece no envio, porque nao existe rota de disponibilidade.
///
/// **A sessao do aparelho pode estar velha**: quem escolheu o apelido em outro
/// aparelho chega aqui com `Usuario.apelido` nulo na sessao guardada. Por isso a
/// tela le `GET /v1/me` ao abrir: se o servidor ja tem apelido, a sessao e
/// atualizada e o roteador solta a pessoa sem pedir nada. Gravar por cima
/// TROCARIA o apelido que ela ja tem.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../acessibilidade/anunciar.dart';
import '../../api/falhas.dart';
import '../../api/mensagens_de_erro.dart';
import '../../escopo.dart';
import '../../formato/apelido.dart';
import '../../roteamento/rotas.dart';
import '../../roteamento/saida_da_mensagem.dart';
import '../../theme/bichu_tokens.g.dart';
import '../../widgets/barra_de_acao_fixa.dart';
import '../../widgets/bichu_field.dart';
import '../../widgets/botao_primario.dart';
import '../../widgets/faixa_de_aviso.dart';

/// Os textos desta tela, num lugar so.
abstract final class TextosDaEscolhaDoApelido {
  static const String titulo = 'Escolha seu apelido';

  static const String chamada =
      'Agora todo mundo no Bichu tem um apelido. É por ele que suas conexões '
      'te encontram e mandam mensagem.';

  static const String rotulo = 'Apelido';

  static const String exemplo = 'maria-silva';

  static const String continuar = 'Continuar';

  static const String sair = 'Sair da conta';

  static const String salvo = 'Apelido salvo.';
}

class TelaEscolherApelido extends StatefulWidget {
  const TelaEscolherApelido({super.key});

  @override
  State<TelaEscolherApelido> createState() => _EstadoDaEscolhaDoApelido();
}

class _EstadoDaEscolhaDoApelido extends State<TelaEscolherApelido> {
  final TextEditingController _apelido = TextEditingController();
  String? _erro;
  MensagemDeErro? _faixa;
  bool _salvando = false;
  bool _saindo = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(_conferirNoServidor());
    });
  }

  @override
  void dispose() {
    _apelido.dispose();
    super.dispose();
  }

  /// A sessao guardada pode nao saber do apelido escolhido em outro aparelho.
  /// Falha aqui nao bloqueia nada: a tela continua pedindo, e o envio decide.
  Future<void> _conferirNoServidor() async {
    final escopo = Escopo.of(context);
    try {
      final dados = await escopo.me.meusDados();
      if (!mounted) return;
      final apelido = dados.apelido;
      if (apelido != null && apelido.isNotEmpty) {
        await escopo.sessao.atualizarUsuario(dados.usuario);
      }
    } on Object {
      // Sem rede ou sem resposta: segue pedindo o apelido.
    }
  }

  Future<void> _continuar() async {
    final digitado = _apelido.text;
    if (IdentificadorDoApelido.vazio(digitado)) {
      setState(() => _erro = IdentificadorDoApelido.obrigatorio);
      return;
    }
    final recusa = IdentificadorDoApelido.recusa(digitado);
    if (recusa != null) {
      setState(() => _erro = IdentificadorDoApelido.comSugestoes(recusa, digitado));
      return;
    }

    setState(() {
      _erro = null;
      _faixa = null;
      _salvando = true;
    });
    final escopo = Escopo.of(context);
    try {
      final dados = await escopo.me.atualizar(apelido: apelidoParaOContrato(digitado));
      if (!mounted) return;
      anunciar(context, TextosDaEscolhaDoApelido.salvo);
      // A sessao com o apelido e o que solta o roteador: o `redirect` le
      // `Usuario.apelido` e tira a pessoa daqui para onde ela ia.
      await escopo.sessao.atualizarUsuario(dados.usuario);
    } on FalhaDaApi catch (falha) {
      if (!mounted) return;
      final doCampo = falha.problem.campo('handle');
      if (doCampo != null) {
        setState(
          () => _erro = IdentificadorDoApelido.doServidor(
            doCampo.codigo,
            doCampo.mensagem,
            digitado,
          ),
        );
      } else {
        setState(() => _faixa = MensagensDeErro.de(falha));
      }
    } on FalhaDeConexao {
      if (!mounted) return;
      setState(
        () => _faixa = const MensagemDeErro(texto: MensagensDeErro.semConexaoImpossivel),
      );
    } on FalhaDeChamada catch (falha) {
      if (!mounted) return;
      setState(() => _faixa = MensagensDeErro.de(falha));
    } on Object catch (erro, pilha) {
      registrarFalhaInesperada(erro, pilha, onde: 'ao escolher o apelido');
      if (!mounted) return;
      setState(
        () => _faixa = const MensagemDeErro(texto: MensagensDeErro.servidorFora),
      );
    } finally {
      if (mounted) setState(() => _salvando = false);
    }
  }

  /// `true` entre o filtro avisar o descarte e o `onChanged` da MESMA edicao,
  /// para o `onChanged` nao apagar o aviso que acabou de aparecer.
  bool _avisoDoFiltroNestaEdicao = false;

  /// O filtro descartou um caractere: a tela diz qual e por que (cliente,
  /// 23/12/2026: o motivo real de nao aceitar).
  void _avisarDescarte(String motivo, {required bool mudouOTexto}) {
    _avisoDoFiltroNestaEdicao = mudouOTexto;
    setState(() => _erro = motivo);
  }

  Future<void> _sair() async {
    setState(() => _saindo = true);
    final escopo = Escopo.of(context);
    escopo.cacheDeMeusPets.limpar();
    await escopo.sessao.sair();
    if (!mounted) return;
    context.go(Rotas.entrar);
  }

  @override
  Widget build(BuildContext context) {
    final textos = Theme.of(context).textTheme;
    final ocupado = _salvando || _saindo;

    return PopScope(
      canPop: false,
      child: Scaffold(
        appBar: AppBar(
          toolbarHeight: BichuAlvoDeToque.critico,
          automaticallyImplyLeading: false,
          title: const Text(TextosDaEscolhaDoApelido.titulo),
        ),
        bottomNavigationBar: BarraDeAcaoFixa(
          acoes: <Widget>[
            BotaoPrimario(
              rotulo: TextosDaEscolhaDoApelido.continuar,
              carregando: _salvando,
              aoTocar: ocupado ? null : _continuar,
            ),
            BotaoSecundario(
              rotulo: TextosDaEscolhaDoApelido.sair,
              carregando: _saindo,
              aoTocar: ocupado ? null : _sair,
            ),
          ],
        ),
        body: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(BichuEspaco.e4),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Text(TextosDaEscolhaDoApelido.chamada, style: textos.bodyLarge),
                const SizedBox(height: BichuEspaco.e6),
                BichuField(
                  rotulo: TextosDaEscolhaDoApelido.rotulo,
                  controlador: _apelido,
                  erro: _erro,
                  limite: maximoDoApelido,
                  exemplo: TextosDaEscolhaDoApelido.exemplo,
                  formatadores: <TextInputFormatter>[
                    FiltroDeApelido(aoDescartar: _avisarDescarte),
                  ],
                  correcaoAutomatica: false,
                  capitalizacao: TextCapitalization.none,
                  acaoDeTeclado: TextInputAction.done,
                  aoEnviar: (_) => unawaited(_continuar()),
                  aoMudar: (_) {
                    if (_avisoDoFiltroNestaEdicao) {
                      _avisoDoFiltroNestaEdicao = false;
                      return;
                    }
                    if (_erro != null) setState(() => _erro = null);
                  },
                ),
                if (_faixa != null) ...<Widget>[
                  const SizedBox(height: BichuEspaco.e6),
                  FaixaDeAviso(
                    texto: _faixa!.texto,
                    rotuloDaAcao: _faixa!.acao,
                    aoTocarNaAcao: saidaDaMensagem(context, _faixa!),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
