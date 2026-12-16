import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../acessibilidade/anunciar.dart';
import '../../api/falhas.dart';
import '../../api/mensagens_de_erro.dart';
import '../../api/problem.dart';
import '../../dispositivo/camera_e_galeria.dart';
import '../../dispositivo/leitor_de_qr.dart';
import '../../escopo.dart';
import '../../roteamento/rotas.dart';
import '../../roteamento/saida_da_mensagem.dart';
import '../../theme/bichu_colors.dart';
import '../../theme/bichu_tokens.g.dart';
import '../../widgets/barra_de_acao_fixa.dart';
import '../../widgets/botao_primario.dart';
import '../../widgets/faixa_de_aviso.dart';
import '../../widgets/saida_da_tela.dart';
import '../pet/textos_do_cadastro.dart';
import 'codigo_lido_do_qr.dart';
import 'convite_lido_do_qr.dart';

/// O que a saida sobreposta ocupa, contada do topo da area segura.
const double alturaDaSaidaSobreposta =
    BichuEspaco.e2 + BichuAlvoDeToque.critico;

/// Os estados de F2.1.
enum EstadoDoLeitor {
  /// O primeiro quadro, enquanto a porta responde qual e o estado da permissao.
  consultando,

  /// Figma `87:14`. A camera esta ligada e o leitor procura um simbolo.
  procurando,

  /// Figma `87:26`. A permissao foi negada, desta vez ou de vez.
  permissaoNegada,

  /// Este build nao le QR (macOS, web, teste de widget), ou o sistema bloqueou
  /// a camera por politica.
  semLeitor,
}

/// F2.1 — O leitor do QR de **convite de conexao**, e so dele.
///
/// **16/12/2026, decisao do cliente:** *"nao tem mais qrcode e nem codigo para
/// ele digitar, o que tem e NFC para o usuario aproximar o celular da tag. Mas
/// nos eventos, um usuario pode escanear o celular do outro no perfil/pet para
/// abrir a pagina e eles se adicionarem"*.
///
/// A frase tem duas metades, e esta tela e a segunda. A primeira tirou daqui o
/// caminho de quem ACHA um pet: a plaquinha passou a ser encostada no celular,
/// o sistema operacional abre `{WEB_BASE_URL}/t/{codigo}` no navegador, e a
/// leitura por camera nao participa mais disso. Sairam o campo de digitar o
/// codigo de 16 simbolos, a mascara dele, os estados de digitacao e de nova
/// tentativa, e a resolucao de tag.
///
/// **A CAMERA FICOU, e a tela encolheu em vez de nascer de novo.** A razao e
/// medivel: o que sobra continua sendo um leitor de QR por camera (o convite de
/// `widgets/qr_do_convite.dart` e um QR), e os portoes que respondem pelo
/// comportamento de camera desta tela -- a permissao nos quatro estados, o
/// visor que nao finge camera, o `x` branco so em `procurando`, a camera que
/// PARA sob a rota sobreposta -- sao escritos contra esta classe e este
/// caminho de arquivo. Uma tela nova faria todos eles mudarem de endereco no
/// mesmo diff que muda o comportamento, e a troca esconderia justamente se
/// aqueles comportamentos continuam valendo. Renomear tambem seria duas
/// mexidas na arvore de `app/lib/telas` (uma remocao e uma criacao) onde uma
/// edicao basta.
///
/// Figma `87:14` (visor), `87:26` (permissao negada) e `87:18` (o aviso
/// efemero).
class TelaLeitorDeQr extends StatefulWidget {
  const TelaLeitorDeQr({super.key});

  /// O titulo da tela, dito em voz alta para quem chega por engano.
  static const String tituloDoLeitor = 'Ler o QR de um tutor';

  /// A frase do criterio 1, **agora desenhada**.
  static const String instrucaoDoVisor =
      'Aponte para o QR de convite do outro tutor';

  /// O titulo de [EstadoDoLeitor.semLeitor].
  static const String tituloSemLeitura =
      'Este aparelho não lê o QR pela câmera';

  /// A explicacao de [EstadoDoLeitor.semLeitor].
  static const String explicacaoSemLeitura =
      'A leitura por câmera não está disponível aqui. Para se conectar com '
      'outro tutor sem a câmera, procure a pessoa pelo nome na seção '
      'Comunidade.';

  /// O titulo de [EstadoDoLeitor.permissaoNegada].
  static const String tituloPermissaoNegada =
      'A câmera está desligada para o Bichu';

  /// A explicacao de [EstadoDoLeitor.permissaoNegada].
  static const String explicacaoPermissaoNegada =
      'Sem a câmera não dá para ler o QR de convite de outro tutor. Dá para '
      'chegar na mesma pessoa procurando pelo nome na seção Comunidade.';

  /// O rotulo que **abre o dialogo do sistema**, e por isso diz o que vai
  /// acontecer antes de acontecer.
  static const String ligarACamera = 'Ligar a câmera';

  /// O criterio 3: o QR lido nao e do Bichu.
  static const String naoEDoBichu =
      'Este código não é do Bichu. Tente de novo.';

  /// **O QR lido E do Bichu, e e o da plaquinha de um pet.**
  ///
  /// A triagem de `codigo_lido_do_qr.dart` ficou viva por isto: num evento,
  /// quem mira a plaquinha da coleira em vez do convite da pessoa merece saber
  /// o que fazer, e nao um "nao e do Bichu" que mente.
  static const String ePlaquinhaNaoConvite =
      'Esta é a plaquinha de um pet, e não o convite de um tutor. Para abrir a '
      'página do pet, encoste o celular na plaquinha.';

  /// Criterio 6, regiao viva: o leitor esta procurando.
  static const String procurandoCodigo = 'Procurando código';

  /// Regiao viva do QR que este leitor le: o convite de conexao.
  static const String conviteEncontrado = 'Convite encontrado';

  /// O convite nao resolve: **vencido, revogado e inexistente sao o mesmo
  /// 404**, e esta frase nao distingue os tres.
  static const String conviteNaoVale =
      'Este convite não vale mais. Peça um novo para o usuário.';

  /// O que a tela diz quando procura ha tempo demais sem achar convite.
  static const String aindaProcurando =
      'Ainda não achei o convite. Ele aparece no Bichu da outra pessoa, em '
      'Meus dados, na seção Meu QR de convite.';

  /// Quanto tempo o leitor procura antes de dizer onde o convite mora.
  static const Duration esperaAteAOfertaManual = Duration(seconds: 12);

  /// Quanto tempo o aviso do criterio 3 fica na tela.
  static const Duration duracaoDoAvisoEfemero = Duration(seconds: 4);

  @override
  State<TelaLeitorDeQr> createState() => _TelaLeitorDeQrState();
}

class _TelaLeitorDeQrState extends State<TelaLeitorDeQr> {
  EstadoDoLeitor _estado = EstadoDoLeitor.consultando;

  EstadoDaPermissao _permissao = EstadoDaPermissao.negada;

  Timer? _ofertaManual;
  Timer? _limparAviso;
  bool _resolvendo = false;

  bool _rotaSobreposta = false;

  bool _demorou = false;
  MensagemDeErro? _faixa;
  String? _avisoEfemero;

  bool _iniciou = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_iniciou) return;
    _iniciou = true;
    _consultarPermissao();
  }

  @override
  void dispose() {
    _ofertaManual?.cancel();
    _limparAviso?.cancel();
    super.dispose();
  }

  Future<void> _consultarPermissao() async {
    final escopo = Escopo.of(context);
    if (!escopo.leitorDeQr.embarcado) {
      setState(() => _estado = EstadoDoLeitor.semLeitor);
      return;
    }
    final estado = await escopo.camera.estadoDaCamera();
    if (!mounted) return;
    setState(() {
      _permissao = estado;
      _estado = _telaDaPermissao(estado);
    });
    if (_estado == EstadoDoLeitor.procurando) _comecarAProcurar();
  }

  EstadoDoLeitor _telaDaPermissao(EstadoDaPermissao permissao) {
    return switch (permissao) {
      EstadoDaPermissao.concedida => EstadoDoLeitor.procurando,
      EstadoDaPermissao.negada ||
      EstadoDaPermissao.negadaPermanentemente => EstadoDoLeitor.permissaoNegada,
      EstadoDaPermissao.indisponivel => EstadoDoLeitor.semLeitor,
    };
  }

  Future<void> _ligarACamera() async {
    final camera = Escopo.of(context).camera;
    if (_permissao != EstadoDaPermissao.negada) return;
    final novo = await camera.pedirCamera();
    if (!mounted) return;
    setState(() {
      _permissao = novo;
      _estado = _telaDaPermissao(novo);
    });
    if (_estado == EstadoDoLeitor.procurando) _comecarAProcurar();
  }

  void _comecarAProcurar() {
    _demorou = false;
    _ofertaManual?.cancel();
    _ofertaManual = Timer(TelaLeitorDeQr.esperaAteAOfertaManual, () {
      if (!mounted) return;
      setState(() => _demorou = true);
    });
  }

  void _aoLer(LeituraDeQr leitura) {
    if (_resolvendo || _rotaSobreposta) return;

    final convite = tokenDeConviteDoQr(leitura.conteudo);
    if (convite != null) {
      anunciar(context, TelaLeitorDeQr.conviteEncontrado);
      unawaited(_resolverConvite(convite));
      return;
    }

    // A TRIAGEM DA PLAQUINHA SOBREVIVEU, e so para dizer a verdade: este
    // leitor nao resolve mais codigo de tag (16/12/2026), e quem mirou a
    // coleira precisa ouvir o que fazer em vez de "nao e do Bichu".
    final daPlaquinha = codigoDeTagDoQr(
      leitura.conteudo,
      apiBaseUrl: Escopo.of(context).api.config.apiBaseUrl,
    );
    _mostrarAvisoEfemero(
      daPlaquinha == null
          ? TelaLeitorDeQr.naoEDoBichu
          : TelaLeitorDeQr.ePlaquinhaNaoConvite,
    );
  }

  Future<void> _resolverConvite(String token) async {
    setState(() {
      _resolvendo = true;
      _faixa = null;
      _avisoEfemero = null;
    });
    try {
      final perfil = await Escopo.of(context).convites.resolver(token);
      if (!mounted) return;
      setState(() {
        _resolvendo = false;
        _rotaSobreposta = true;
      });
      await _abrirSobreposta(Rotas.perfilDe(perfil.handle), extra: token);
    } on FalhaDeConexao catch (falha) {
      // **SEM TELA DE `semConexao`, e isso e deliberado.** A que existia aqui
      // desenhava o CODIGO LIDO num `SelectableText` e repetia a chamada
      // sozinha; o token de convite e credencial, e pintar credencial na tela
      // para a pessoa copiar e o que esta tela nao faz. A camera fica ligada e
      // a faixa diz o que houve.
      if (!mounted) return;
      setState(() {
        _resolvendo = false;
        _faixa = MensagensDeErro.de(falha);
      });
    } on FalhaDaApi catch (falha) {
      if (!mounted) return;
      setState(() => _resolvendo = false);
      if (falha.tipo == ProblemTipo.naoEncontrado) {
        _mostrarAvisoEfemero(TelaLeitorDeQr.conviteNaoVale);
        return;
      }
      setState(() => _faixa = MensagensDeErro.de(falha));
    } on FalhaDeChamada catch (falha) {
      if (!mounted) return;
      setState(() {
        _resolvendo = false;
        _faixa = MensagensDeErro.de(falha);
      });
    } on Object catch (erro, pilha) {
      registrarFalhaInesperada(erro, pilha, onde: 'ao resolver o convite');
      if (!mounted) return;
      setState(() {
        _resolvendo = false;
        _faixa = const MensagemDeErro(
          texto: MensagensDeErro.servidorFora,
          acao: MensagensDeErro.tentarDeNovo,
        );
      });
    }
  }

  void _mostrarAvisoEfemero(String texto) {
    if (_avisoEfemero == texto && (_limparAviso?.isActive ?? false)) return;
    setState(() => _avisoEfemero = texto);
    _limparAviso?.cancel();
    _limparAviso = Timer(TelaLeitorDeQr.duracaoDoAvisoEfemero, () {
      if (!mounted) return;
      setState(() => _avisoEfemero = null);
    });
  }

  Future<void> _abrirSobreposta(String rota, {Object? extra}) async {
    if (!_rotaSobreposta) setState(() => _rotaSobreposta = true);
    await context.push(rota, extra: extra);
    if (!mounted) return;
    setState(() => _rotaSobreposta = false);
    if (_estado == EstadoDoLeitor.procurando) _comecarAProcurar();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      bottomNavigationBar: _acoes().isEmpty
          ? null
          : BarraDeAcaoFixa(acoes: _acoes()),
      body: Stack(
        children: <Widget>[
          Positioned.fill(child: _corpo()),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(BichuEspaco.e2),
              child: Align(
                alignment: Alignment.topLeft,
                child: SaidaDaTela(
                  tipo: TipoDeSaida.fechar,
                  cor: _estado == EstadoDoLeitor.procurando
                      ? Colors.white
                      : null,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _corpo() {
    return switch (_estado) {
      EstadoDoLeitor.consultando => const SizedBox.expand(),
      EstadoDoLeitor.procurando => _Visor(
        // `ativo` acompanha `_rotaSobreposta`: com o perfil do convite por
        // cima, a porta PARA a camera e a analise; a rota fecha e ela volta. A
        // guarda de `_aoLer` continua valendo para o simbolo que ja estava a
        // caminho quando a ordem de parar saiu.
        visor: Escopo.of(context).leitorDeQr.visor(
          aoLer: _aoLer,
          ativo: !_rotaSobreposta,
        ),
        aviso: _avisoEfemero,
        demorou: _demorou,
        resolvendo: _resolvendo,
        faixa: _faixa,
      ),
      EstadoDoLeitor.permissaoNegada => _SemCamera(
        titulo: TelaLeitorDeQr.tituloPermissaoNegada,
        explicacao: TelaLeitorDeQr.explicacaoPermissaoNegada,
        faixaDosAjustes: _permissao == EstadoDaPermissao.negadaPermanentemente,
      ),
      EstadoDoLeitor.semLeitor => _SemCamera(
        titulo: TelaLeitorDeQr.tituloSemLeitura,
        explicacao: TelaLeitorDeQr.explicacaoSemLeitura,
        faixaDosAjustes: false,
        faixaDeAusencia: TextosDoCadastro.cameraNaoEmbarcada,
      ),
    };
  }

  List<Widget> _acoes() {
    if (_estado != EstadoDoLeitor.permissaoNegada) return const <Widget>[];
    if (_permissao != EstadoDaPermissao.negada) return const <Widget>[];
    return <Widget>[
      BotaoPrimario(
        rotulo: TelaLeitorDeQr.ligarACamera,
        critico: true,
        aoTocar: _ligarACamera,
      ),
    ];
  }
}

/// A largura do lado da janela de leitura, em dp.
double ladoDaJanelaDeLeitura(Size tela) {
  final proporcional = tela.shortestSide * 0.68;
  return proporcional.clamp(160.0, 280.0);
}

/// Figma `87:14`. A camera ao vivo, a moldura, e o que se diz enquanto procura.
class _Visor extends StatelessWidget {
  const _Visor({
    required this.visor,
    required this.aviso,
    required this.demorou,
    required this.resolvendo,
    required this.faixa,
  });

  /// O widget que a porta produziu, ja embrulhado em
  /// [SuperficieDeLeituraAoVivo].
  final Widget visor;

  /// O aviso efemero do criterio 3, quando ha um.
  final String? aviso;

  /// Se ja passou o tempo de procurar sem achar.
  final bool demorou;

  final bool resolvendo;

  final MensagemDeErro? faixa;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;

    return LayoutBuilder(
      builder: (context, limites) {
        final lado = ladoDaJanelaDeLeitura(
          Size(limites.maxWidth, limites.maxHeight),
        );
        final folgaLateral = (limites.maxWidth - lado) / 2;
        final folgaDeCima =
            ((limites.maxHeight - lado) / 2 - alturaDaSaidaSobreposta / 2)
                .clamp(alturaDaSaidaSobreposta, limites.maxHeight - lado);

        Widget escuridao({
          double? left,
          double? top,
          double? right,
          double? bottom,
          double? width,
          double? height,
        }) {
          return Positioned(
            left: left,
            top: top,
            right: right,
            bottom: bottom,
            width: width,
            height: height,
            child: ColoredBox(color: cores.scrim),
          );
        }

        return Stack(
          fit: StackFit.expand,
          children: <Widget>[
            visor,
            escuridao(left: 0, right: 0, top: 0, height: folgaDeCima),
            escuridao(left: 0, right: 0, top: folgaDeCima + lado, bottom: 0),
            escuridao(
              left: 0,
              width: folgaLateral,
              top: folgaDeCima,
              height: lado,
            ),
            escuridao(
              right: 0,
              width: folgaLateral,
              top: folgaDeCima,
              height: lado,
            ),
            Positioned(
              left: folgaLateral,
              top: folgaDeCima,
              width: lado,
              height: lado,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  border: Border.all(color: cores.surfaceInverse, width: 4),
                  borderRadius: BorderRadius.circular(BichuRaio.md),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(BichuBorda.hairline),
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      border: Border.all(color: cores.textOnInverse, width: 2),
                      borderRadius: BorderRadius.circular(BichuRaio.md),
                    ),
                  ),
                ),
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.all(BichuEspaco.e4),
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: cores.surfaceInverse,
                      borderRadius: BorderRadius.circular(BichuRaio.md),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(BichuEspaco.e4),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: <Widget>[
                          Text(
                            TelaLeitorDeQr.instrucaoDoVisor,
                            textAlign: TextAlign.center,
                            style: textos.titleMedium?.copyWith(
                              color: cores.textOnInverse,
                            ),
                          ),
                          if (demorou) ...<Widget>[
                            const SizedBox(height: BichuEspaco.e2),
                            Semantics(
                              liveRegion: true,
                              child: Text(
                                TelaLeitorDeQr.aindaProcurando,
                                textAlign: TextAlign.center,
                                style: textos.bodyMedium?.copyWith(
                                  color: cores.textOnInverse,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              top: 0,
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.only(
                    top: alturaDaSaidaSobreposta,
                    left: BichuEspaco.e4,
                    right: BichuEspaco.e4,
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      if (faixa != null)
                        FaixaDeAviso(
                          texto: faixa!.texto,
                          rotuloDaAcao: faixa!.acao,
                          aoTocarNaAcao: saidaDaMensagem(context, faixa!),
                        ),
                      if (aviso != null) ...<Widget>[
                        const SizedBox(height: BichuEspaco.e2),
                        FaixaDeAviso(
                          peso: PesoDaFaixa.informativo,
                          texto: aviso!,
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
            Semantics(
              liveRegion: true,
              label: resolvendo
                  ? TelaLeitorDeQr.conviteEncontrado
                  : TelaLeitorDeQr.procurandoCodigo,
              container: true,
              child: const SizedBox.shrink(),
            ),
          ],
        );
      },
    );
  }
}

/// A tela de quando a camera nao vai ler: permissao negada, ou ausencia.
class _SemCamera extends StatelessWidget {
  const _SemCamera({
    required this.titulo,
    required this.explicacao,
    required this.faixaDosAjustes,
    this.faixaDeAusencia,
  });

  final String titulo;
  final String explicacao;

  /// Se ha o que liberar nos ajustes do sistema.
  final bool faixaDosAjustes;

  /// A faixa informativa de quando **nao** ha o que liberar.
  final String? faixaDeAusencia;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;

    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(BichuEspaco.e6),
        children: <Widget>[
          const SizedBox(height: BichuEspaco.e10),
          Icon(
            Icons.group_add_outlined,
            size: 48,
            color: cores.primary,
            semanticLabel: '',
          ),
          const SizedBox(height: BichuEspaco.e6),
          Semantics(
            header: true,
            child: Text(titulo, style: textos.headlineSmall),
          ),
          const SizedBox(height: BichuEspaco.e4),
          Text(
            explicacao,
            style: textos.bodyLarge?.copyWith(color: cores.textSecondary),
          ),
          if (faixaDosAjustes) ...<Widget>[
            const SizedBox(height: BichuEspaco.e4),
            FaixaDeAviso(
              peso: PesoDaFaixa.informativo,
              texto: TextosDoCadastro.cameraNegada,
              rotuloDaAcao: TextosDoCadastro.abrirOsAjustes,
              aoTocarNaAcao: () =>
                  Escopo.of(context).camera.abrirAjustesDoSistema(),
            ),
          ],
          if (faixaDeAusencia != null) ...<Widget>[
            const SizedBox(height: BichuEspaco.e4),
            FaixaDeAviso(
              peso: PesoDaFaixa.informativo,
              texto: faixaDeAusencia!,
            ),
          ],
        ],
      ),
    );
  }
}
