/// A ESCOLHA DE CONEXAO PARA UMA CONVERSA NOVA (pedido do cliente, 18/12/2026):
/// *"tem que abrir a lista de pessoas conectadas com um campo de busca para o
/// usuario selecionar quem ele quer mandar mensagem"*.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../api/conexoes_api.dart';
import '../../api/conversas_api.dart';
import '../../api/falhas.dart';
import '../../api/mensagens_de_erro.dart';
import '../../api/modelos_conexao.dart';
import '../../api/problem.dart';
import '../../roteamento/saida_da_mensagem.dart';
import '../../theme/bichu_colors.dart';
import '../../theme/bichu_tokens.g.dart';
import '../../theme/sistema_visual.dart';
import '../../widgets/arrastar_para_atualizar.dart';
import '../../widgets/barra_de_listagem.dart';
import '../../widgets/convite_para_entrar.dart';
import '../../widgets/faixa_de_aviso.dart';
import '../../widgets/ficha_da_pessoa.dart';
import '../../widgets/saida_da_tela.dart';
import 'area_de_mensagens.dart';

/// Os textos desta tela, num lugar so.
abstract final class TextosDaNovaMensagem {
  static const String titulo = 'Nova mensagem';

  static const String buscarConexao = 'Buscar conexão';

  static const SubstantivoDaListagem substantivo = SubstantivoDaListagem(
    singular: 'conexão',
    plural: 'conexões',
  );

  static const String semConexoes = 'Você ainda não tem conexões.';

  static const String comoComecar =
      'Quem aceitar o seu pedido de conexão aparece aqui para você mandar '
      'mensagem.';

  static const String nadaParaEsteTermo = 'Nenhuma conexão com esse termo.';

  static const String naoConseguimosCarregar =
      'Não conseguimos carregar as suas conexões agora.';

  /// A linha curta de quem ainda nao escolheu apelido: a pessoa aparece, mas
  /// sem toque, porque a conversa e enderecada pelo apelido. Desde 18/12/2026 o
  /// apelido e obrigatorio e o app pede um ao abrir, entao este estado e de
  /// passagem: some quando a outra pessoa atualizar o app.
  static const String aindaSemApelido = 'Ainda sem apelido';

  /// O nome acessivel da linha que abre a conversa.
  static String rotuloDaLinha(String quem) => 'Mandar mensagem para $quem';
}

/// A lista das conexoes aceitas, com busca no topo. O toque numa pessoa abre
/// (ou reabre) a conversa com ela e troca esta tela pela da conversa.
class TelaDeNovaMensagem extends StatefulWidget {
  const TelaDeNovaMensagem({
    required this.conexoes,
    required this.conversas,
    super.key,
  });

  final ConexoesApi conexoes;
  final ConversasApi conversas;

  /// Quantas paginas de [tamanhoDaPagina] a tela le, no maximo.
  ///
  /// **A busca e feita AQUI, e nao no servidor**: `listMyConnections` nao
  /// aceita `q` (o portao de busca do contrato recusa o parametro nessa rota),
  /// e o teto de conexoes por conta e 150. Oito paginas de 20 cobrem o teto
  /// inteiro, e por isso a lista carregada E a lista toda, e a busca local nao
  /// mente sobre o alcance.
  static const int paginasNoMaximo = 8;
  static const int tamanhoDaPagina = 20;

  static const double ladoDoCirculo = 48;

  @override
  State<TelaDeNovaMensagem> createState() => _EstadoDaNovaMensagem();
}

class _EstadoDaNovaMensagem extends State<TelaDeNovaMensagem> {
  final List<PessoaConectada> _todas = <PessoaConectada>[];
  final TextEditingController _buscaControlador = TextEditingController();

  bool _carregando = true;
  String? _falhaDeCarga;
  bool _faltaConta = false;
  String? _termoAplicado;

  /// O apelido da pessoa cuja conversa esta abrindo, ou nulo.
  String? _abrindo;

  /// O aviso da ultima tentativa de abrir conversa.
  MensagemDeErro? _aviso;

  @override
  void initState() {
    super.initState();
    unawaited(_carregar());
  }

  @override
  void dispose() {
    _buscaControlador.dispose();
    super.dispose();
  }

  Future<void> _carregar() async {
    setState(() {
      _carregando = true;
      _falhaDeCarga = null;
      _faltaConta = false;
      _aviso = null;
    });
    try {
      final lidas = <PessoaConectada>[];
      for (var pagina = 1; pagina <= TelaDeNovaMensagem.paginasNoMaximo; pagina++) {
        final resposta = await widget.conexoes.listarConexoes(
          pagina: pagina,
          limite: TelaDeNovaMensagem.tamanhoDaPagina,
        );
        lidas.addAll(resposta.items);
        if (resposta.items.isEmpty || lidas.length >= resposta.total) break;
      }
      if (!mounted) return;
      setState(() {
        _todas
          ..clear()
          ..addAll(lidas);
        _carregando = false;
      });
    } on FalhaDeChamada catch (falha) {
      if (!mounted) return;
      setState(() {
        _todas.clear();
        _carregando = false;
        _faltaConta = faltaConta(falha);
        _falhaDeCarga = _faltaConta ? null : TextosDaNovaMensagem.naoConseguimosCarregar;
      });
    } on FormatException {
      if (!mounted) return;
      setState(() {
        _todas.clear();
        _carregando = false;
        _falhaDeCarga = TextosDaNovaMensagem.naoConseguimosCarregar;
      });
    }
  }

  void _aplicarBusca(String? termo) {
    if (termo == _termoAplicado) return;
    setState(() => _termoAplicado = termo);
  }

  List<PessoaConectada> get _visiveis {
    final termo = _termoAplicado;
    if (termo == null || termo.trim().isEmpty) return _todas;
    final procurado = dobrarParaBusca(termo);
    return _todas.where((p) {
      final nome = dobrarParaBusca(p.displayName ?? '');
      final apelido = dobrarParaBusca(p.handle ?? '');
      final semArroba = procurado.startsWith('@') ? procurado.substring(1) : procurado;
      return nome.contains(procurado) || apelido.contains(semArroba);
    }).toList();
  }

  Future<void> _abrir(String apelido) async {
    if (_abrindo != null) return;
    setState(() {
      _abrindo = apelido;
      _aviso = null;
    });
    try {
      final conversa = await widget.conversas.abrirComConexao(apelido);
      if (!mounted) return;
      setState(() => _abrindo = null);
      // TROCA, e nao empilha: voltar da conversa leva a lista de mensagens, e
      // nao de novo a esta escolha.
      context.pushReplacement(RotasDeMensagens.conversaDe(conversa.id));
    } on FalhaDeChamada catch (falha) {
      if (!mounted) return;
      setState(() {
        _abrindo = null;
        _aviso = avisoDeAberturaDeConversa(falha);
      });
    } on FormatException {
      if (!mounted) return;
      setState(() {
        _abrindo = null;
        _aviso = const MensagemDeErro(texto: TextosDasMensagens.naoAbriuAConversa);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: const SaidaDaTela(
          tipo: TipoDeSaida.voltar,
          escape: RotasDeMensagens.area,
        ),
        title: const Text(TextosDaNovaMensagem.titulo),
      ),
      body: SafeArea(
        child: ArrastarParaAtualizar(
          aoAtualizar: _carregar,
          child: _corpo(),
        ),
      ),
    );
  }

  Widget _corpo() {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;

    if (_carregando) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_faltaConta) {
      return ListView(
        padding: const EdgeInsets.all(BichuEspaco.e4),
        children: const <Widget>[
          ConviteParaEntrar(secao: SecaoComConta.mensagens),
        ],
      );
    }

    final falha = _falhaDeCarga;
    if (falha != null) {
      return ListView(
        padding: const EdgeInsets.all(BichuEspaco.e4),
        children: <Widget>[
          FaixaDeAviso(
            texto: falha,
            rotuloDaAcao: MensagensDeErro.tentarDeNovo,
            aoTocarNaAcao: _carregar,
          ),
        ],
      );
    }

    if (_todas.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(BichuEspaco.e4),
        children: <Widget>[
          const SizedBox(height: BichuEspaco.e6),
          Text(
            TextosDaNovaMensagem.semConexoes,
            textAlign: TextAlign.center,
            style: textos.titleMedium?.copyWith(color: cores.textPrimary),
          ),
          const SizedBox(height: BichuEspaco.e2),
          Text(
            TextosDaNovaMensagem.comoComecar,
            textAlign: TextAlign.center,
            style: textos.bodyMedium?.copyWith(color: cores.textSecondary),
          ),
        ],
      );
    }

    final visiveis = _visiveis;
    final busca = ControleDeBusca(
      controlador: _buscaControlador,
      // `servidor` e nao `paginaCarregada`: a tela le TODAS as conexoes (ver
      // `paginasNoMaximo`), e a frase de alcance local diria que a busca olha
      // so uma pagina, o que aqui seria falso.
      alcance: AlcanceDaBusca.servidor,
      rotulo: TextosDaNovaMensagem.buscarConexao,
      termoAplicado: _termoAplicado,
      aoAplicar: _aplicarBusca,
    );
    final aviso = _aviso;

    return ListView(
      padding: const EdgeInsets.fromLTRB(
        BichuEspaco.e4,
        BichuEspaco.e2,
        BichuEspaco.e4,
        BichuEspaco.e4,
      ),
      children: <Widget>[
        BarraDeListagem(
          total: visiveis.length,
          busca: busca,
          substantivo: TextosDaNovaMensagem.substantivo,
        ),
        if (aviso != null) ...<Widget>[
          const SizedBox(height: BichuEspaco.e2),
          FaixaDeAviso(
            texto: aviso.texto,
            rotuloDaAcao: aviso.acao,
            aoTocarNaAcao: aviso.acao == null
                ? null
                : () => saidaDaMensagem(context, aviso)?.call(),
          ),
        ],
        const SizedBox(height: BichuEspaco.e2),
        if (visiveis.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: BichuEspaco.e4),
            child: Text(
              TextosDaNovaMensagem.nadaParaEsteTermo,
              style: textos.bodyLarge?.copyWith(color: cores.textPrimary),
            ),
          )
        else
          DecoratedBox(
            decoration: SistemaVisual.de(context).cartaoDe(
              BoxDecoration(borderRadius: BorderRadius.circular(BichuRaio.lg)),
            ),
            child: Material(
              type: MaterialType.transparency,
              child: Column(
                children: <Widget>[
                  for (var i = 0; i < visiveis.length; i++) ...<Widget>[
                    if (i > 0)
                      Divider(
                        height: BichuBorda.hairline,
                        indent: BichuEspaco.e4,
                        endIndent: BichuEspaco.e4,
                        color: cores.outline,
                      ),
                    _linha(cores, textos, visiveis[i]),
                  ],
                ],
              ),
            ),
          ),
      ],
    );
  }

  Widget _linha(BichuCores cores, TextTheme textos, PessoaConectada pessoa) {
    final nome = pessoa.nomeParaLer;
    final apelido = pessoa.handle;
    final temPorta = pessoa.temPorta && apelido != null;
    final abrindoEsta = _abrindo != null && _abrindo == apelido;

    final corpo = Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: BichuEspaco.e4,
        vertical: BichuEspaco.e3,
      ),
      child: Row(
        children: <Widget>[
          Expanded(
            child: FichaDaPessoa(
              nome: nome,
              urlDaFoto: pessoa.photoIconUrl,
              comSelo: false,
              lado: TelaDeNovaMensagem.ladoDoCirculo,
              estiloDoNome: textos.titleSmall?.copyWith(color: cores.textPrimary),
              abaixoDoNome: apelido == null
                  ? Text(
                      TextosDaNovaMensagem.aindaSemApelido,
                      style: textos.bodySmall?.copyWith(color: cores.textSecondary),
                    )
                  : temPorta && (pessoa.displayName?.trim().isNotEmpty ?? false)
                      ? Text(
                          '@$apelido',
                          style: textos.bodySmall?.copyWith(color: cores.textSecondary),
                        )
                      : null,
            ),
          ),
          if (abrindoEsta)
            const SizedBox.square(
              dimension: 20,
              child: CircularProgressIndicator(strokeWidth: 2),
            )
          else if (temPorta)
            Icon(Icons.chevron_right, color: cores.textSecondary),
        ],
      ),
    );

    // Conexao SEM apelido nao abre conversa: o servidor endereca a conversa pelo
    // apelido, e um toque que nao faz nada seria pior que nenhum toque.
    if (!temPorta) return corpo;

    return Semantics(
      button: true,
      label: TextosDaNovaMensagem.rotuloDaLinha(nome),
      excludeSemantics: true,
      child: InkWell(
        onTap: _abrindo != null ? null : () => unawaited(_abrir(apelido)),
        child: corpo,
      ),
    );
  }
}

/// O aviso de uma tentativa de abrir conversa com uma conexao que falhou, o
/// MESMO na escolha de conexao e no `Mensagem` do perfil.
///
/// `404` e uma frase so para tudo o que nao pode, porque o servidor tambem
/// responde igual; `409 contact-channel-unverified` pede para confirmar o
/// e-mail, com a saida que leva a isso.
MensagemDeErro avisoDeAberturaDeConversa(FalhaDeChamada falha) {
  if (falha is FalhaDaApi) {
    if (falha.tipo == ProblemTipo.naoEncontrado || falha.problem.status == 404) {
      return const MensagemDeErro(texto: TextosDasMensagens.naoDaParaConversar);
    }
    if (falha.tipo == ProblemTipo.canalDeContatoNaoVerificado) {
      return MensagensDeErro.de(falha, acaoEmCurso: AcaoEmCurso.mandarMensagem);
    }
  }
  final mensagem = MensagensDeErro.de(falha);
  return MensagemDeErro(texto: mensagem.texto);
}

/// Minusculas e sem acento, para a busca casar `joao` com `João`.
String dobrarParaBusca(String texto) {
  final buffer = StringBuffer();
  for (final rune in texto.toLowerCase().trim().runes) {
    final letra = String.fromCharCode(rune);
    buffer.write(_semAcento[letra] ?? letra);
  }
  return buffer.toString();
}

const Map<String, String> _semAcento = <String, String>{
  'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'å': 'a',
  'ç': 'c',
  'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e',
  'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i',
  'ñ': 'n',
  'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o',
  'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u',
  'ý': 'y', 'ÿ': 'y',
};
