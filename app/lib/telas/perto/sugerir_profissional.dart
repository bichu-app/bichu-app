import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../api/api_client.dart';
import '../../formulario/bloco_de_cep.dart';
import '../../api/envio_de_foto.dart';
import '../../dispositivo/camera_e_galeria.dart';
import '../../api/estados_brasileiros.dart';
import '../../formato/cep.dart';
import '../../formato/telefone.dart';
import '../../api/diretorio_api.dart';
import '../../api/falhas.dart';
import '../../api/mensagens_de_erro.dart';
import '../../api/modelos_diretorio.dart';
import '../../api/problem.dart';
import '../../escopo.dart';
import '../../roteamento/rotas.dart';
import '../../theme/bichu_colors.dart';
import '../../theme/sistema_visual.dart';
import '../../theme/bichu_tokens.g.dart';
import '../../widgets/barra_de_acao_fixa.dart';
import '../../widgets/bichu_field.dart';
import '../../widgets/botao_primario.dart';
import '../../widgets/cabecalho_ilustrado.dart';
import '../../widgets/faixa_de_aviso.dart';
import '../../widgets/faixa_de_imagens.dart';
import '../../widgets/previa_da_foto.dart';
import '../../widgets/recorte_de_imagem.dart';
import '../../widgets/seletor_de_lista.dart';
import '../../widgets/saida_da_tela.dart';

/// **Indicar um profissional ou estabelecimento para o `Perto`**
/// (`suggestDirectoryEntry`).
class TelaSugerirProfissional extends StatefulWidget {
  const TelaSugerirProfissional({super.key});

  /// **Profissional OU estabelecimento** (Trello do cliente, 18/12/2026:
  /// *"aqui nao deveria ser profissional ou estabelecimento?"*). E o mesmo par
  /// do campo `O que é esse lugar` (`TipoDeEntidade.profissional`).
  ///
  /// `BarraDeConta` tem 64 dp: a frase inteira nao cabe numa linha a 360 dp, e
  /// por isso esta tela pede o titulo em ATE DUAS linhas
  /// (`BarraDeConta.linhasDoTitulo`), em vez de cortar com reticencias.
  static const String titulo = 'Indicar profissional ou estabelecimento';

  /// **O aviso que separa esta tela da de criar encontro.** Antes dos campos,
  /// porque e a decisao que a pessoa precisa entender ao comecar a escrever.
  ///
  /// A segunda frase (*"O estabelecimento é avisado e decide se quer
  /// aparecer"*) SAIU a pedido do cliente (Trello, 18/12/2026). A primeira
  /// continua porque continua verdadeira: a indicacao entra como pendente e so
  /// aparece no `Perto` depois da conferencia (ver [recebido]).
  static const String avisoDeRevisao = 'A gente confere antes de publicar.';

  static const String rotuloDeIndicar = 'Enviar indicação';

  static const String entreParaIndicar = 'Entre para indicar.';

  /// **O bloqueio que esta tela passou a saber ANTES do formulario.**
  static const String semEmailConfirmado =
      MensagensDeErro.canalNaoVerificadoParaIndicar;

  static const String rotuloDeConfirmarEmail = 'Confirmar meu e-mail';

  static const String recebido =
      'Indicação recebida. Ela vai para conferência: nada aparece na Rede até '
      'alguém olhar.';

  /// O rotulo do campo de TIPO DE ENTIDADE (pedido do cliente, 29/10/2026).
  static const String rotuloDoTipoDeEntidade = 'O que é esse lugar';

  /// **A ajuda EXISTE porque os dois eixos se confundem**, e e a mesma frase
  /// que o painel ja diz em `e-tipo-entidade-ajuda`.
  static const String ajudaDoTipoDeEntidade =
      'Uma ONG também escolhe abaixo o que ela faz: aqui você diz o que o '
      'lugar é.';

  /// O rotulo do campo de ATIVIDADE, que era literal na arvore do `build`.
  static const String rotuloDaAtividade = 'O que eles fazem';

  /// **A ajuda diz que a escolha e MULTIPLA** (cliente, 30/12/2026: um lugar
  /// pode ter mais de uma atividade, como veterinario e banho e tosa). Sem ela,
  /// uma fila de chips se le como escolha unica.
  static const String ajudaDaAtividade = 'Pode marcar mais de uma.';

  static const String tituloDoLogotipo = 'Logotipo';

  /// **Uma linha de apoio, e o "Opcional" esta nela.** O cliente reprovou texto
  /// excessivo em tela, e o campo precisa dizer que a ausencia e aceitavel: a
  /// maioria de quem indica a clinica do bairro nao tem o arquivo da logo dela.
  static const String ajudaDoLogotipo =
      'A marca do lugar, se você tiver. Opcional.';

  static const String tirarAFoto = 'Tirar foto';

  static const String escolherDaGaleria = 'Escolher da galeria';

  static const String oLogotipoEscolhido = 'O logotipo que você escolheu';

  static const String logotipoSemSinal =
      'O logotipo não subiu: sem conexão agora. Escolha a imagem de novo '
      'quando tiver internet.';

  static const String logotipoRecusado =
      'O logotipo não foi aceito. Escolha outra imagem.';

  /// ## AS FOTOS DO ESTABELECIMENTO -- O SEGUNDO CAMPO, E NAO O MESMO
  ///
  /// Pedido do cliente de 30/10/2026: *"na pagina de indicacao de
  /// profissional/estabelecimento, so tem o campo para subir a foto do
  /// logotipo da empresa, mas nao as fotos do estabelecimento que fica no topo
  /// da pagina"*; e de 29/10/2026: *"devemos deixar enviar ate 4 imagens"*.
  ///
  /// **O logotipo NAO conta entre as quatro**, e isso e do contrato: quem
  /// indica a clinica do bairro pode mandar a logo dela E quatro fotos do
  /// lugar. Obrigar a logo a ocupar uma das quatro faria quem tem logo poder
  /// mandar so tres fotos.
  static const String tituloDasFotos = 'Fotos do estabelecimento';

  /// **Uma linha, com o "Opcional" dentro dela.** O cliente reprovou texto
  /// excessivo em tela; a ordem ("a primeira e a capa") e dita pela propria
  /// faixa, com as imagens na tela.
  static const String ajudaDasFotos =
      'Até 4 fotos do lugar, como ele é por dentro. Opcional.';

  /// **Rotulos PROPRIOS, e nao os mesmos do logotipo.** Os dois campos convivem
  /// no mesmo formulario: dois botoes `Tirar foto` na mesma tela sao
  /// indistinguiveis para quem usa leitor de tela -- e para quem escreve o caso
  /// de teste.
  static const String tirarAFotoDoLugar = 'Tirar foto do lugar';

  static const String escolherAFotoDoLugar = 'Escolher foto do lugar';

  static const String fotoSemSinal =
      'A foto não subiu: sem conexão agora. Escolha a imagem de novo quando '
      'tiver internet.';

  static const String fotoRecusada =
      'A foto não foi aceita. Escolha outra imagem.';

  /// O motivo do bloqueio enquanto os bytes de uma foto estao no ar.
  static const String esperarAFoto = 'Espere a foto terminar de subir.';

  static const String cameraNosAjustes =
      'A câmera está bloqueada nos ajustes do sistema.';

  static const String abrirAjustes = 'Abrir os ajustes';

  /// O motivo do bloqueio enquanto os bytes do logotipo estao no ar.
  static const String esperarOLogotipo =
      'Espere o logotipo terminar de subir.';

  static const String rotuloDoCep = 'CEP';

  /// O rotulo do campo de estado, que deixou de ser `UF` digitada.
  static const String rotuloDoEstado = 'Estado';

  /// O que o seletor mostra enquanto nada foi escolhido.
  static const String escolherOEstado = 'Escolher na lista';

  /// **Diz que o CEP e guardado, e para quem.** A pessoa esta informando o
  /// endereco de um terceiro: esconder que o valor fica salvo seria o tipo de
  /// omissao que a faixa de revisao desta tela existe para nao fazer.
  static const String ajudaDoCep =
      'Preenche bairro, cidade e estado. Você pode mudar depois. Fica salvo '
      'só para quem confere, e não aparece na Rede.';

  /// Os tres desfechos da busca.
  /// O terceiro desfecho da busca de CEP; os outros dois sao iguais nas seis
  /// telas e vivem em `TextosDaBuscaDeCep`, no bloco compartilhado.
  static const String buscaIndisponivel =
      'Não deu para buscar o CEP agora. Preencha abaixo.';

  @override
  State<TelaSugerirProfissional> createState() =>
      _TelaSugerirProfissionalState();
}

enum _Fase { preenchendo, enviando, recebida }

enum _Impedimento {
  semConta(TelaSugerirProfissional.entreParaIndicar),
  semEmailConfirmado(TelaSugerirProfissional.semEmailConfirmado),
  semNome('Diga o nome do lugar ou da pessoa.'),
  semAtividade('Escolha o que eles fazem.'),
  semCidade('Diga a cidade.'),
  semUf('Escolha o estado.'),
  semTipoDeContato('Escolha como entrar em contato.'),
  semContato('Preencha o contato público.'),
  telefoneIncompleto('Digite DDD e número.'),
  logotipoSubindo(TelaSugerirProfissional.esperarOLogotipo),
  fotoDoLugarSubindo(TelaSugerirProfissional.esperarAFoto);

  const _Impedimento(this.texto);

  final String texto;
}

class _TelaSugerirProfissionalState extends State<TelaSugerirProfissional> {
  final TextEditingController _nome = TextEditingController();
  final TextEditingController _bairro = TextEditingController();
  final TextEditingController _cidade = TextEditingController();
  final TextEditingController _contato = TextEditingController();
  final TextEditingController _recado = TextEditingController();

  String? _uf;

  /// As atividades marcadas, **na ordem em que a pessoa as marcou** (cliente,
  /// 30/12/2026). A ordem importa por uma razao so: a primeira e o `kind` que a
  /// entrada aprovada publica, e e ela que o APK antigo le.
  final List<AtividadeDoDiretorio> _atividades = <AtividadeDoDiretorio>[];

  TipoDeEntidade _tipoDeEntidade = TipoDeEntidade.profissional;

  TipoDeContatoPublico? _tipoDeContato;

  late final BlocoDeCep _cepBloco = BlocoDeCep(
    atualizar: setState,
    montado: () => mounted,
    destino: DestinoDoCep(
      bairro: _bairro,
      chaveDoBairro: 'neighborhood',
      cidade: _cidade,
      chaveDaCidade: 'city',
      chaveDoEstado: 'state',
      estadoEscolhido: () => _uf,
      aoEscolherEstado: (sigla) => _uf = sigla,
      aoPreencher: _esquecerOErroDoCampo,
    ),
  );

  static const TextosDaBuscaDeCep _textosDaBusca = TextosDaBuscaDeCep(
    indisponivel: TelaSugerirProfissional.buscaIndisponivel,
  );

  FotoLocal? _logotipoEscolhido;

  String? _uploadDoLogotipo;

  bool _enviandoOLogotipo = false;

  final List<_FotoDoLugar> _fotosDoLugar = <_FotoDoLugar>[];

  bool _enviandoFotoDoLugar = false;

  FotoLocal? _fotoDoLugarSubindo;

  EstadoDaPermissao _permissaoDaCamera = EstadoDaPermissao.negada;

  _Fase _fase = _Fase.preenchendo;
  MensagemDeErro? _erro;
  Map<String, String> _errosDeCampo = const <String, String>{};
  String? _chave;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _lerAPermissaoDaCamera();
  }

  @override
  void dispose() {
    _nome.dispose();
    _cepBloco.dispose();
    _bairro.dispose();
    _cidade.dispose();
    _contato.dispose();
    _recado.dispose();
    super.dispose();
  }

  void _aoDigitar(String _) => setState(() {
        _erro = null;
        _errosDeCampo = const <String, String>{};
      });

  void _esquecerOErroDoCampo(String chave) {
    _errosDeCampo = <String, String>{..._errosDeCampo}..remove(chave);
  }

  Future<void> _lerAPermissaoDaCamera() async {
    final estado = await Escopo.of(context).camera.estadoDaCamera();
    if (!mounted) return;
    setState(() => _permissaoDaCamera = estado);
  }

  Future<void> _tirarOLogotipo() async {
    final camera = Escopo.of(context).camera;
    var estado = _permissaoDaCamera;
    if (estado == EstadoDaPermissao.negada) {
      estado = await camera.pedirCamera();
      if (!mounted) return;
      setState(() => _permissaoDaCamera = estado);
    }
    if (estado != EstadoDaPermissao.concedida) return;
    final foto = await camera.tirarFoto();
    if (!mounted || foto == null) return;
    final ajustado = await _ajustarOLogotipo(camera, foto);
    if (!mounted || ajustado == null) return;
    await _escolheuOLogotipo(ajustado);
  }

  Future<void> _escolherOLogotipoDaGaleria() async {
    final camera = Escopo.of(context).camera;
    final foto = await camera.escolherDaGaleria();
    if (!mounted || foto == null) return;
    final ajustado = await _ajustarOLogotipo(camera, foto);
    if (!mounted || ajustado == null) return;
    await _escolheuOLogotipo(ajustado);
  }

  Future<FotoLocal?> _ajustarOLogotipo(
    CameraEGaleria camera,
    FotoLocal foto,
  ) =>
      ajustarAFoto(
        context,
        camera: camera,
        foto: foto,
        formato: FormatoDoRecorte.logoDaIndicacao,
        titulo: 'Ajuste o logotipo',
      );

  Future<void> _abrirOsAjustes() =>
      Escopo.of(context).camera.abrirAjustesDoSistema();

  Future<void> _escolheuOLogotipo(FotoLocal foto) async {
    final recusa =
        recusaDeTipoDaFoto(foto.tipoDeConteudo, tiposDeFotoAceitosSemHeic);
    if (recusa != null) {
      setState(() {
        _logotipoEscolhido = null;
        _uploadDoLogotipo = null;
        _erro = MensagemDeErro(texto: recusa);
      });
      return;
    }

    setState(() {
      _logotipoEscolhido = foto;
      _uploadDoLogotipo = null;
      _erro = null;
      _enviandoOLogotipo = true;
    });

    final escopo = Escopo.of(context);
    final destino = EnvioParaConfirmarDepois(
      pedir: DiretorioApi(escopo.api).intencaoDeLogotipoDaIndicacao,
    );
    final desfecho = await escopo.envioDeFoto.enviar(
      foto: foto,
      destino: destino,
    );
    if (!mounted) return;

    setState(() {
      _enviandoOLogotipo = false;
      switch (desfecho) {
        case DesfechoDoEnvio.enviada:
          _uploadDoLogotipo = destino.uploadId;
        case DesfechoDoEnvio.semSinal:
          _logotipoEscolhido = null;
          _erro = const MensagemDeErro(
            texto: TelaSugerirProfissional.logotipoSemSinal,
          );
        case DesfechoDoEnvio.recusada:
          _logotipoEscolhido = null;
          _erro = const MensagemDeErro(
            texto: TelaSugerirProfissional.logotipoRecusado,
          );
      }
    });
  }


  Future<void> _tirarAFotoDoLugar() async {
    final camera = Escopo.of(context).camera;
    var estado = _permissaoDaCamera;
    if (estado == EstadoDaPermissao.negada) {
      estado = await camera.pedirCamera();
      if (!mounted) return;
      setState(() => _permissaoDaCamera = estado);
    }
    if (estado != EstadoDaPermissao.concedida) return;
    final foto = await camera.tirarFoto();
    if (!mounted || foto == null) return;
    final ajustada = await _ajustarAFotoDoLugar(camera, foto);
    if (!mounted || ajustada == null) return;
    await _escolheuAFotoDoLugar(ajustada);
  }

  Future<void> _escolherAFotoDoLugarDaGaleria() async {
    final camera = Escopo.of(context).camera;
    final foto = await camera.escolherDaGaleria();
    if (!mounted || foto == null) return;
    final ajustada = await _ajustarAFotoDoLugar(camera, foto);
    if (!mounted || ajustada == null) return;
    await _escolheuAFotoDoLugar(ajustada);
  }

  Future<FotoLocal?> _ajustarAFotoDoLugar(
    CameraEGaleria camera,
    FotoLocal foto,
  ) =>
      ajustarAFoto(
        context,
        camera: camera,
        foto: foto,
        formato: FormatoDoRecorte.fotoDaIndicacao,
        titulo: 'Ajuste a foto do lugar',
      );

  Future<void> _escolheuAFotoDoLugar(FotoLocal foto) async {
    final recusa =
        recusaDeTipoDaFoto(foto.tipoDeConteudo, tiposDeFotoAceitosSemHeic);
    if (recusa != null) {
      setState(() => _erro = MensagemDeErro(texto: recusa));
      return;
    }
    if (_fotosDoLugar.length >= FaixaDeImagens.maximoDoContrato) return;

    setState(() {
      _erro = null;
      _enviandoFotoDoLugar = true;
      _fotoDoLugarSubindo = foto;
    });

    final escopo = Escopo.of(context);
    final destino = EnvioParaConfirmarDepois(
      pedir: DiretorioApi(escopo.api).intencaoDeFotoDoEstabelecimento,
    );
    final desfecho = await escopo.envioDeFoto.enviar(
      foto: foto,
      destino: destino,
    );
    if (!mounted) return;

    setState(() {
      _enviandoFotoDoLugar = false;
      _fotoDoLugarSubindo = null;
      switch (desfecho) {
        case DesfechoDoEnvio.enviada:
          final id = destino.uploadId;
          if (id != null && id.isNotEmpty) {
            _fotosDoLugar.add(_FotoDoLugar(foto: foto, uploadId: id));
          } else {
            _erro = const MensagemDeErro(
              texto: TelaSugerirProfissional.fotoRecusada,
            );
          }
        case DesfechoDoEnvio.semSinal:
          _erro = const MensagemDeErro(
            texto: TelaSugerirProfissional.fotoSemSinal,
          );
        case DesfechoDoEnvio.recusada:
          _erro = const MensagemDeErro(
            texto: TelaSugerirProfissional.fotoRecusada,
          );
      }
    });
  }

  void _moverAFotoDoLugar(int de, int para) {
    if (de < 0 || de >= _fotosDoLugar.length) return;
    if (para < 0 || para >= _fotosDoLugar.length) return;
    setState(() {
      final movida = _fotosDoLugar.removeAt(de);
      _fotosDoLugar.insert(para, movida);
    });
  }

  void _removerAFotoDoLugar(int indice) {
    if (indice < 0 || indice >= _fotosDoLugar.length) return;
    setState(() => _fotosDoLugar.removeAt(indice));
  }

  _Impedimento? get _impedimento {
    final usuario = Escopo.of(context).sessao.usuario;
    if (usuario == null) {
      return _Impedimento.semConta;
    }
    if (!usuario.emailVerificado) return _Impedimento.semEmailConfirmado;
    if (_nome.text.trim().length < 2) return _Impedimento.semNome;
    if (_atividades.isEmpty) return _Impedimento.semAtividade;
    if (_cidade.text.trim().length < 2) return _Impedimento.semCidade;
    if (_uf == null) return _Impedimento.semUf;
    if (_tipoDeContato == null) return _Impedimento.semTipoDeContato;
    if (_contato.text.trim().length < 3) return _Impedimento.semContato;
    if (_tipoDeContato == TipoDeContatoPublico.phone &&
        telefoneEmE164(_contato.text) == null) {
      return _Impedimento.telefoneIncompleto;
    }
    if (_enviandoOLogotipo) return _Impedimento.logotipoSubindo;
    if (_enviandoFotoDoLugar) return _Impedimento.fotoDoLugarSubindo;
    return null;
  }

  Future<void> _indicar() async {
    if (_impedimento != null) return;
    final escopo = Escopo.of(context);
    setState(() {
      _fase = _Fase.enviando;
      _erro = null;
      _errosDeCampo = const <String, String>{};
    });

    final corpo = DiretorioApi.corpoDaSugestao(
      nome: _nome.text.trim(),
      atividades: List<AtividadeDoDiretorio>.unmodifiable(_atividades),
      tipoDeEntidade: _tipoDeEntidade,
      cidade: _cidade.text.trim(),
      uf: _uf!,
      tipoDeContato: _tipoDeContato!,
      contato: _tipoDeContato == TipoDeContatoPublico.phone
          ? telefoneEmE164(_contato.text)!
          : _contato.text.trim(),
      bairro: _bairro.text.trim(),
      cep: _cepBloco.cep.text.trim(),
      recado: _recado.text.trim(),
      logoUploadId: _uploadDoLogotipo,
      fotosDoEstabelecimento:
          _fotosDoLugar.map((f) => f.uploadId).toList(growable: false),
    );
    final chave = _chave ??= ApiClient.novaChaveDeIdempotencia();

    try {
      await escopo.diretorio.sugerir(corpo, idempotencyKey: chave);
      if (!mounted) return;
      setState(() => _fase = _Fase.recebida);
    } on FalhaDeConexao {
      if (!mounted) return;
      setState(() {
        _fase = _Fase.preenchendo;
        _erro = const MensagemDeErro(
          texto: 'Sem conexão agora. Toque de novo quando tiver internet.',
          acao: MensagensDeErro.tentarDeNovo,
        );
      });
    } on FalhaDaApi catch (falha) {
      if (!mounted) return;
      if (falha.tipo == ProblemTipo.naoAutenticado ||
          falha.tipo == ProblemTipo.tokenExpirado) {
        setState(() => _fase = _Fase.preenchendo);
        context.push(Rotas.entrar);
        return;
      }
      setState(() {
        _fase = _Fase.preenchendo;
        _erro = MensagensDeErro.de(
          falha,
          acaoEmCurso: AcaoEmCurso.indicarProfissional,
        );
        _errosDeCampo = _camposRecusados(falha);
      });
    } on FalhaDeChamada catch (falha) {
      if (!mounted) return;
      setState(() {
        _fase = _Fase.preenchendo;
        _erro = MensagensDeErro.de(
          falha,
          acaoEmCurso: AcaoEmCurso.indicarProfissional,
        );
      });
    } on Object catch (erro, pilha) {
      registrarFalhaInesperada(erro, pilha, onde: 'ao indicar um profissional');
      if (!mounted) return;
      setState(() {
        _fase = _Fase.preenchendo;
        _erro = const MensagemDeErro(
          texto: MensagensDeErro.servidorFora,
          acao: MensagensDeErro.tentarDeNovo,
        );
      });
    }
  }

  static Map<String, String> _camposRecusados(FalhaDaApi falha) {
    final mapa = <String, String>{};
    for (final campo in falha.problem.campos) {
      if (campo.campo.isEmpty) continue;
      mapa[campo.campo] = campo.mensagem ?? 'Confira este campo.';
    }
    return mapa;
  }

  @override
  Widget build(BuildContext context) {
    final escopo = Escopo.of(context);
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;

    // Lidas AQUI, acima do `AnimatedBuilder` e do `Scaffold` que ele monta:
    // dentro do `body` `viewInsets.bottom` vem zerado.
    final tecladoAberto = MediaQuery.viewInsetsOf(context).bottom > 0;
    final alturaDaTela = MediaQuery.sizeOf(context).height;

    return AnimatedBuilder(
      animation: escopo.sessao,
      builder: (context, _) {
        if (_fase == _Fase.recebida) return _recibo(context);

        final impedimento = _impedimento;
        final enviando = _fase == _Fase.enviando;
        final tipo = _tipoDeContato;

        return Scaffold(
          appBar: const BarraDeConta(
            titulo: TelaSugerirProfissional.titulo,
            saida: TipoDeSaida.voltar,
            linhasDoTitulo: 2,
          ),
          body: SafeArea(
            top: false,
            bottom: false,
            child: ListView(
              padding: const EdgeInsets.all(BichuEspaco.e4),
              addSemanticIndexes: false,
              children: <Widget>[
                const FaixaDeAviso(
                  peso: PesoDaFaixa.informativo,
                  texto: TelaSugerirProfissional.avisoDeRevisao,
                ),
                if (_erro != null) ...<Widget>[
                  const SizedBox(height: BichuEspaco.e4),
                  FaixaDeAviso(
                    texto: _erro!.texto,
                    rotuloDaAcao: _erro!.acao,
                    aoTocarNaAcao: _saidaDoErro(context, _erro!),
                  ),
                ],
                if (impedimento == _Impedimento.semConta) ...<Widget>[
                  const SizedBox(height: BichuEspaco.e4),
                  FaixaDeAviso(
                    texto: TelaSugerirProfissional.entreParaIndicar,
                    rotuloDaAcao: 'Entrar',
                    aoTocarNaAcao: () => context.push(Rotas.entrar),
                  ),
                ],
                if (impedimento == _Impedimento.semEmailConfirmado) ...<Widget>[
                  const SizedBox(height: BichuEspaco.e4),
                  FaixaDeAviso(
                    texto: TelaSugerirProfissional.semEmailConfirmado,
                    rotuloDaAcao:
                        TelaSugerirProfissional.rotuloDeConfirmarEmail,
                    aoTocarNaAcao: () => context.push(
                      Rotas.verifiqueSeuEmail,
                      extra: escopo.sessao.usuario?.email ?? '',
                    ),
                  ),
                ],
                // DEPOIS DAS FAIXAS, E NAO ANTES. A frase de que a indicacao
                // NAO publica (`avisoDeRevisao`) e o aviso de e-mail nao
                // confirmado continuam sendo os primeiros blocos da tela: sao
                // eles que dizem o que vai acontecer com o que se digitar, e
                // decoracao nao passa na frente disso.
                //
                // E ELE NAO APARECE NO RECIBO: `_recibo(context)` tem o
                // proprio `Scaffold` e sai antes deste `return`.
                if (!tecladoAberto) ...<Widget>[
                  const SizedBox(height: BichuEspaco.e6),
                  CabecalhoIlustrado(
                    caminho: IlustracoesDosFormularios.sugerirProfissional,
                    alturaDaTela: alturaDaTela,
                  ),
                ],
                const SizedBox(height: BichuEspaco.e6),
                // AS CHAVES DOS BLOCOS ABAIXO SAO O CONSERTO DO DEFEITO DE
                // 29/12/2026, e nenhuma pode sair. Este `ListView` casa os
                // filhos por POSICAO: quando o teclado sobe, o espacador e o
                // cabecalho saem, todo bloco abaixo muda de indice, e sem
                // chave o `ListView` desmonta o campo tocado e monta outro,
                // com `FocusNode` novo. O foco cai, o teclado desce, o
                // cabecalho volta, e nao se escreve em campo nenhum. Medido
                // campo a campo nesta tela; caso em
                // `test/telas/cabecalho_ilustrado_nos_formularios_test.dart`.
                BichuField(
                  key: const ValueKey<String>('indicar/nome-do-lugar'),
                  rotulo: 'Nome do lugar',
                  controlador: _nome,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['display_name'],
                  limite: 120,
                  exemplo: 'Clínica Veterinária Bichinho',
                  capitalizacao: TextCapitalization.words,
                  habilitado: !enviando,
                  acaoDeTeclado: TextInputAction.next,
                ),
                const SizedBox(height: BichuEspaco.e4),
                SeletorDeLista(
                  key: const ValueKey<String>('indicar/tipo-de-entidade'),
                  rotulo: TelaSugerirProfissional.rotuloDoTipoDeEntidade,
                  ajuda: TelaSugerirProfissional.ajudaDoTipoDeEntidade,
                  itens: TipoDeEntidade.values
                      .map(
                        (t) => ItemDeLista(codigo: t.codigo, rotulo: t.rotulo),
                      )
                      .toList(),
                  selecionado: _tipoDeEntidade.codigo,
                  habilitado: !enviando,
                  aoSelecionar: (codigo) => setState(() {
                    _tipoDeEntidade =
                        TipoDeEntidade.porCodigo(codigo) ?? _tipoDeEntidade;
                    _erro = null;
                  }),
                ),
                const SizedBox(height: BichuEspaco.e4),
                _SeletorDasAtividades(
                  key: const ValueKey<String>('indicar/atividade'),
                  marcadas: _atividades,
                  erro: _errosDeCampo['kinds'] ?? _errosDeCampo['kind'],
                  habilitado: !enviando,
                  aoTrocar: (atividade) => setState(() {
                    if (!_atividades.remove(atividade)) {
                      _atividades.add(atividade);
                    }
                    _erro = null;
                  }),
                ),
                const SizedBox(height: BichuEspaco.e6),
                _BlocoDoLogotipo(
                  escolhido: _logotipoEscolhido,
                  enviando: _enviandoOLogotipo,
                  permissao: _permissaoDaCamera,
                  aoTirar: enviando ? null : _tirarOLogotipo,
                  aoEscolher: enviando ? null : _escolherOLogotipoDaGaleria,
                  aoAbrirAjustes: _abrirOsAjustes,
                ),
                const SizedBox(height: BichuEspaco.e6),
                FaixaDeImagens(
                  key: const ValueKey<String>('indicar/fotos-do-lugar'),
                  imagens: _fotosDoLugar
                      .map((f) => f.foto)
                      .toList(growable: false),
                  subindo: _fotoDoLugarSubindo,
                  enviando: _enviandoFotoDoLugar,
                  permissao: _permissaoDaCamera,
                  mostrarAvisoDeAjustes: false,
                  textos: const TextosDaFaixaDeImagens(
                    titulo: TelaSugerirProfissional.tituloDasFotos,
                    ajuda: TelaSugerirProfissional.ajudaDasFotos,
                    tirarAFoto: TelaSugerirProfissional.tirarAFotoDoLugar,
                    escolherDaGaleria:
                        TelaSugerirProfissional.escolherAFotoDoLugar,
                    cameraNosAjustes:
                        TelaSugerirProfissional.cameraNosAjustes,
                    abrirAjustes: TelaSugerirProfissional.abrirAjustes,
                  ),
                  aoTirar: enviando ? null : _tirarAFotoDoLugar,
                  aoEscolher: enviando ? null : _escolherAFotoDoLugarDaGaleria,
                  aoAbrirAjustes: _abrirOsAjustes,
                  aoMover: _moverAFotoDoLugar,
                  aoRemover: _removerAFotoDoLugar,
                ),
                const SizedBox(height: BichuEspaco.e6),
                Semantics(
                  header: true,
                  child: Text('Onde atende', style: textos.titleMedium),
                ),
                const SizedBox(height: BichuEspaco.e3),
                BichuField(
                  key: const ValueKey<String>('indicar/cep'),
                  rotulo: TelaSugerirProfissional.rotuloDoCep,
                  controlador: _cepBloco.cep,
                  opcional: true,
                  limite: limiteDoCep,
                  tipoDeTeclado: TextInputType.number,
                  ajuda: TelaSugerirProfissional.ajudaDoCep,
                  formatadores: formatadoresDeCep,
                  correcaoAutomatica: false,
                  habilitado: !enviando,
                  acaoDeTeclado: TextInputAction.next,
                  aoMudar: (valor) {
                    _aoDigitar(valor);
                    _cepBloco.buscar(Escopo.of(context).buscaDeCep);
                  },
                ),
                if (_cepBloco.temDesfecho) ...<Widget>[
                  const SizedBox(height: BichuEspaco.e2),
                  LinhaDaBuscaDeCep(
                    key: const ValueKey<String>('indicar/busca-do-cep'),
                    bloco: _cepBloco,
                    textos: _textosDaBusca,
                    estilo: textos.bodySmall,
                  ),
                ],
                const SizedBox(height: BichuEspaco.e4),
                BichuField(
                  key: const ValueKey<String>('indicar/cidade'),
                  rotulo: 'Cidade',
                  controlador: _cidade,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['city'],
                  limite: 80,
                  capitalizacao: TextCapitalization.words,
                  habilitado: !enviando,
                  acaoDeTeclado: TextInputAction.next,
                ),
                const SizedBox(height: BichuEspaco.e4),
                SeletorDeLista(
                  key: const ValueKey<String>('indicar/estado'),
                  rotulo: TelaSugerirProfissional.rotuloDoEstado,
                  estadoInicial: TelaSugerirProfissional.escolherOEstado,
                  itens: estadosBrasileiros,
                  selecionado: _uf,
                  erro: _errosDeCampo['state'],
                  habilitado: !enviando,
                  aoSelecionar: (codigo) => setState(() {
                    _uf = codigo;
                    _erro = null;
                    _errosDeCampo = const <String, String>{};
                  }),
                ),
                const SizedBox(height: BichuEspaco.e4),
                BichuField(
                  key: const ValueKey<String>('indicar/bairro'),
                  rotulo: 'Bairro',
                  controlador: _bairro,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['neighborhood'],
                  opcional: true,
                  limite: 80,
                  capitalizacao: TextCapitalization.words,
                  habilitado: !enviando,
                  acaoDeTeclado: TextInputAction.next,
                ),
                const SizedBox(height: BichuEspaco.e6),
                Semantics(
                  header: true,
                  child: Text('Contato público', style: textos.titleMedium),
                ),
                const SizedBox(height: BichuEspaco.e3),
                SeletorDeLista(
                  key: const ValueKey<String>('indicar/tipo-de-contato'),
                  rotulo: 'Como entrar em contato',
                  itens: TipoDeContatoPublico.values
                      .map(
                        (t) => ItemDeLista(codigo: t.codigo, rotulo: t.rotulo),
                      )
                      .toList(),
                  selecionado: tipo?.codigo,
                  erro: _errosDeCampo['public_contact.kind'],
                  habilitado: !enviando,
                  aoSelecionar: (codigo) => setState(() {
                    final novo = TipoDeContatoPublico.porCodigo(codigo);
                    if (novo != _tipoDeContato) _contato.clear();
                    _tipoDeContato = novo;
                    _erro = null;
                    _errosDeCampo = const <String, String>{};
                  }),
                ),
                const SizedBox(height: BichuEspaco.e4),
                BichuField(
                  key: const ValueKey<String>('indicar/contato'),
                  rotulo: tipo?.rotulo ?? 'Contato',
                  controlador: _contato,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['public_contact.value'],
                  limite: tipo == TipoDeContatoPublico.phone
                      ? limiteDoTelefone
                      : 120,
                  ajuda: tipo?.exemplo ??
                      'Escolha acima como entrar em contato.',
                  tipoDeTeclado: tipo == TipoDeContatoPublico.phone
                      ? TextInputType.phone
                      : TextInputType.text,
                  formatadores: tipo == TipoDeContatoPublico.phone
                      ? const <TextInputFormatter>[MascaraDeTelefone()]
                      : null,
                  correcaoAutomatica: false,
                  habilitado: !enviando && tipo != null,
                  acaoDeTeclado: TextInputAction.done,
                ),
                const SizedBox(height: BichuEspaco.e6),
                BichuField(
                  key: const ValueKey<String>('indicar/recado'),
                  rotulo: 'Por que você indica',
                  controlador: _recado,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['note'],
                  opcional: true,
                  linhas: 3,
                  limite: 280,
                  ajuda: 'Só quem confere lê. Não aparece na Rede.',
                  capitalizacao: TextCapitalization.sentences,
                  habilitado: !enviando,
                ),
              ],
            ),
          ),
          bottomNavigationBar: BarraDeAcaoFixa(
            acoes: <Widget>[
              if (impedimento != null &&
                  impedimento != _Impedimento.semEmailConfirmado &&
                  impedimento != _Impedimento.semConta)
                _MotivoDoBloqueio(
                  texto: impedimento.texto,
                  cor: cores.textPrimary,
                ),
              BotaoPrimario(
                rotulo: TelaSugerirProfissional.rotuloDeIndicar,
                critico: true,
                carregando: enviando,
                aoTocar: impedimento == null && !enviando ? _indicar : null,
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _recibo(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;

    return Scaffold(
      appBar: const BarraDeConta(
        titulo: TelaSugerirProfissional.titulo,
        saida: TipoDeSaida.fechar,
        linhasDoTitulo: 2,
      ),
      body: SafeArea(
        top: false,
        bottom: false,
        child: ListView(
          padding: const EdgeInsets.all(BichuEspaco.e4),
          addSemanticIndexes: false,
          children: <Widget>[
            Semantics(
              header: true,
              liveRegion: true,
              child: Text(
                'Obrigado pela indicação',
                style: textos.titleLarge?.copyWith(color: cores.textPrimary),
              ),
            ),
            const SizedBox(height: BichuEspaco.e3),
            Text(
              TelaSugerirProfissional.recebido,
              style: textos.bodyLarge?.copyWith(color: cores.textSecondary),
            ),
          ],
        ),
      ),
      bottomNavigationBar: BarraDeAcaoFixa(
        acoes: <Widget>[
          BotaoPrimario(
            rotulo: 'Voltar para a Rede',
            critico: true,
            aoTocar: () => context.go(Rotas.rede),
          ),
        ],
      ),
    );
  }

  VoidCallback? _saidaDoErro(BuildContext context, MensagemDeErro mensagem) {
    if (mensagem.acao == null) return null;
    final rota = mensagem.rotaDaAcao;
    if (rota != null) return () => context.go(rota);
    if (mensagem.proximaAcao == ProximaAcao.verificarEmail) {
      final email = Escopo.of(context).sessao.usuario?.email ?? '';
      return () => context.push(Rotas.verifiqueSeuEmail, extra: email);
    }
    if (mensagem.proximaAcao == ProximaAcao.entrar) {
      return () => context.push(Rotas.entrar);
    }
    return null;
  }
}

@immutable
class _FotoDoLugar {
  const _FotoDoLugar({required this.foto, required this.uploadId});

  /// O arquivo no aparelho, para a miniatura.
  final FotoLocal foto;

  /// O que `suggestDirectoryEntry` vai confirmar.
  final String uploadId;
}

/// O motivo pelo qual o botao esta desabilitado, dito em voz alta.
class _BlocoDoLogotipo extends StatelessWidget {
  const _BlocoDoLogotipo({
    required this.escolhido,
    required this.enviando,
    required this.permissao,
    required this.aoTirar,
    required this.aoEscolher,
    required this.aoAbrirAjustes,
  });

  final FotoLocal? escolhido;

  /// Os bytes do LOGOTIPO estao subindo (nao a indicacao).
  final bool enviando;

  final EstadoDaPermissao permissao;
  final VoidCallback? aoTirar;
  final VoidCallback? aoEscolher;
  final VoidCallback aoAbrirAjustes;

  /// O lado do quadro, em dp.
  static const double ladoDoQuadro = 120;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final local = escolhido;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(
            TelaSugerirProfissional.tituloDoLogotipo,
            style: textos.titleMedium,
          ),
        ),
        const SizedBox(height: BichuEspaco.e1),
        Text(
          TelaSugerirProfissional.ajudaDoLogotipo,
          style: textos.bodySmall?.copyWith(color: cores.textSecondary),
        ),
        const SizedBox(height: BichuEspaco.e3),
        ClipRRect(
          borderRadius: BorderRadius.circular(BichuRaio.lg),
          child: SizedBox(
            height: ladoDoQuadro,
            width: ladoDoQuadro,
            child: local != null
                ? PreviaDaFoto(
                    foto: local,
                    descricao: TelaSugerirProfissional.oLogotipoEscolhido,
                    altura: ladoDoQuadro,
                  )
                : _QuadradoSemLogotipo(cores: cores, enviando: enviando),
          ),
        ),
        const SizedBox(height: BichuEspaco.e3),
        Text(
          orientacaoDeTamanhoDaImagem,
          style: textos.bodySmall?.copyWith(color: cores.textSecondary),
        ),
        const SizedBox(height: BichuEspaco.e3),
        if (permissao == EstadoDaPermissao.negadaPermanentemente) ...<Widget>[
          FaixaDeAviso(
            peso: PesoDaFaixa.informativo,
            texto: TelaSugerirProfissional.cameraNosAjustes,
            rotuloDaAcao: TelaSugerirProfissional.abrirAjustes,
            aoTocarNaAcao: aoAbrirAjustes,
          ),
          const SizedBox(height: BichuEspaco.e3),
        ],
        if (permissao != EstadoDaPermissao.indisponivel) ...<Widget>[
          BotaoSecundario(
            rotulo: TelaSugerirProfissional.tirarAFoto,
            aoTocar: enviando ? null : aoTirar,
          ),
          const SizedBox(height: BichuEspaco.e2),
        ],
        OutlinedButton(
          onPressed: enviando ? null : aoEscolher,
          style: OutlinedButton.styleFrom(
            minimumSize: const Size.fromHeight(BichuAlvoDeToque.min),
          ),
          child: const Text(TelaSugerirProfissional.escolherDaGaleria),
        ),
      ],
    );
  }
}

/// O lugar do logotipo quando nao ha logotipo.
class _QuadradoSemLogotipo extends StatelessWidget {
  const _QuadradoSemLogotipo({required this.cores, required this.enviando});

  final BichuCores cores;

  /// Os bytes estao subindo. Troca o simbolo por um indicador -- e a diferenca
  /// entre "cabe uma imagem aqui" e "a sua imagem esta subindo", dita sem uma
  /// linha de texto nova.
  final bool enviando;

  @override
  Widget build(BuildContext context) {
    return Container(
      alignment: Alignment.center,
      decoration: SistemaVisual.de(context).suaveDe(BoxDecoration(
        color: cores.surfaceSunken,
        borderRadius: BorderRadius.circular(BichuRaio.lg),
        border: Border.all(color: cores.outline, width: BichuBorda.hairline),
      )),
      child: enviando
          ? const CircularProgressIndicator()
          : Icon(
              Icons.image_outlined,
              color: cores.textSecondary,
              size: 32,
            ),
    );
  }
}

class _MotivoDoBloqueio extends StatelessWidget {
  const _MotivoDoBloqueio({required this.texto, required this.cor});

  final String texto;
  final Color cor;

  @override
  Widget build(BuildContext context) {
    final textos = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: BichuEspaco.e3),
      child: Semantics(
        liveRegion: true,
        child: Text(texto, style: textos.bodyMedium?.copyWith(color: cor)),
      ),
    );
  }
}

/// O campo de ATIVIDADE, de **multipla escolha** (cliente, 30/12/2026: um lugar
/// pode ter mais de uma atividade).
///
/// **Nao e componente novo:** e a mesma fila de `FilterChip` em `Wrap` que
/// `criar_encontro.dart` ja usa para portes e para o que levar, com o
/// `chipTheme` do sistema (`sistema_visual.dart`). O rotulo e o erro vestem o
/// que `SeletorDeLista` veste nos outros campos desta tela -- carmim, e a cor de
/// erro quando o servidor recusa --, para o campo nao destoar dos vizinhos.
///
/// Os chips seguem a ordem de `AtividadeDoDiretorio.values`, e nao uma lista a
/// mao: valor novo no enum aparece aqui sem ninguem lembrar
/// (`seletor_de_atividade_a_320dp_test.dart`, parte 1).
class _SeletorDasAtividades extends StatelessWidget {
  const _SeletorDasAtividades({
    required this.marcadas,
    required this.habilitado,
    required this.aoTrocar,
    this.erro,
    super.key,
  });

  final List<AtividadeDoDiretorio> marcadas;
  final bool habilitado;
  final ValueChanged<AtividadeDoDiretorio> aoTrocar;
  final String? erro;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final temErro = erro != null && erro!.isNotEmpty;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(
          TelaSugerirProfissional.rotuloDaAtividade,
          style: textos.labelLarge?.copyWith(
            color: temErro ? cores.error : cores.primary,
          ),
        ),
        const SizedBox(height: BichuEspaco.e2),
        Text(
          TelaSugerirProfissional.ajudaDaAtividade,
          style: textos.bodyMedium?.copyWith(color: cores.textSecondary),
        ),
        const SizedBox(height: BichuEspaco.e2),
        Wrap(
          spacing: BichuEspaco.e2,
          runSpacing: BichuEspaco.e2,
          children: <Widget>[
            for (final atividade in AtividadeDoDiretorio.values)
              FilterChip(
                key: ValueKey<String>('indicar/atividade/${atividade.codigo}'),
                label: Text(atividade.rotulo),
                selected: marcadas.contains(atividade),
                onSelected: habilitado ? (_) => aoTrocar(atividade) : null,
              ),
          ],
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
