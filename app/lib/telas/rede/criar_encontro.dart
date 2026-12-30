import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../api/api_client.dart';
import '../../formulario/bloco_de_cep.dart';
import '../../api/estados_brasileiros.dart';
import '../../api/falhas.dart';
import '../../api/mensagens_de_erro.dart';
import '../../api/modelos_pet.dart' show Porte;
import '../../api/modelos_rede.dart'
    show
        EstruturaDoLocal,
        IdadeDosCaes,
        ItemParaLevar,
        PrecoDoEncontro,
        TipoDeEntrada,
        UnidadeDoPreco;
import '../../api/envio_de_foto.dart';
import '../../api/problem.dart';
import '../../api/rede_api.dart';
import '../../dispositivo/camera_e_galeria.dart';
import '../../escopo.dart';
import '../../formato/cep.dart';
import '../../formato/dinheiro.dart';
import '../../roteamento/rotas.dart';
import '../../theme/bichu_colors.dart';
import '../../theme/bichu_tokens.g.dart';
import '../../widgets/barra_de_acao_fixa.dart';
import '../../widgets/bichu_field.dart';
import '../../widgets/botao_primario.dart';
import '../../widgets/cabecalho_ilustrado.dart';
import '../../widgets/faixa_de_aviso.dart';
import '../../widgets/faixa_de_imagens.dart';
import '../../widgets/recorte_de_imagem.dart';
import '../../widgets/seletor_de_lista.dart';
import '../../widgets/saida_da_tela.dart';

/// **Criar um encontro da `Rede`** (`createNetworkEvent`, ADR-0025 emenda 3).
class TelaCriarEncontro extends StatefulWidget {
  const TelaCriarEncontro({super.key, this.agora = DateTime.now});

  /// O relogio, injetavel para o teste de widget.
  final DateTime Function() agora;

  static const String titulo = 'Criar um evento';

  static const String avisoDePublicacao =
      'O evento entra na agenda na hora, visível para todos.';

  static const String rotuloDeMarcar = 'Criar evento';

  /// OS TRES CAMPOS QUE O PAINEL TINHA E O APP NAO (Trello, 18/12/2026: *"nao
  /// aparece todos os campos que nem no backoffice"*). Os rotulos sao os do
  /// painel (`FormularioDoEncontro.tsx`), e os padroes sao os do contrato:
  /// todos os portes, vacinacao exigida, nada a levar.
  ///
  /// **E OS QUE FALTAVAM, desde 30/12/2026** (cliente: *"inclua os campos"*):
  /// entrada gratuita ou paga, link do ingresso, Instagram, idade dos
  /// cachorros, area cercada e estrutura do local. Rotulos do painel, padroes
  /// do contrato: gratuito, qualquer idade, sem area cercada, nada marcado.
  static const String tituloDeQuemPodeIr = 'Para quais cachorros';
  static const String rotuloDosPortes = 'Portes aceitos';
  static const String ajudaDosPortes =
      'Marque pelo menos um. Todos marcados quer dizer todos os portes.';
  static const String rotuloDaVacinacao = 'Vacinação em dia exigida';
  static const String ajudaDaVacinacao =
      'Ligado, a página do evento mostra que os cachorros precisam estar com '
      'a vacinação em dia.';
  static const String rotuloDoQueLevar = 'O que levar';
  static const String ajudaDoQueLevar = 'Opcional. Marque o que quiser lembrar.';

  static const String rotuloDaIdade = 'Idade dos cachorros';

  static const String tituloDaEntrada = 'Entrada';
  static const String ajudaDaEntrada =
      'O Bichu não cobra nem recebe: a página do evento só mostra o valor.';
  static const String rotuloDoValor = 'Valor em reais';
  static const String exemploDoValor = '25,00';
  static const String rotuloDaUnidade = 'Cobrado';

  /// A previa do selo, como a pagina do evento o escreve
  /// (`PrecoDoEncontro.rotulo`).
  static String previaDoValor(String selo) => 'Na página do evento: $selo';

  static const String tituloDosLinks = 'Links';
  static const String ajudaDosLinks =
      'Aparecem para todos na página do evento. Os dois começam com https://.';
  static const String rotuloDoIngresso = 'Link do ingresso ou inscrição';
  static const String ajudaDoIngresso =
      'Onde as pessoas se inscrevem ou compram o ingresso.';
  static const String rotuloDoInstagram = 'Instagram para dúvidas';
  static const String ajudaDoInstagram =
      'Endereço completo do perfil. Por exemplo: '
      'https://www.instagram.com/bichu.app';

  static const String tituloDoLocal = 'Acessibilidade e estrutura';
  static const String rotuloDaAreaCercada =
      'O local tem área cercada para cachorros soltos';
  static const String ajudaDaAreaCercada =
      'Ligado, a página do evento diz que na área cercada o cachorro pode '
      'ficar solto. Desligado, diz para manter na guia o tempo todo.';
  static const String rotuloDaEstrutura = 'O que o local tem';
  static const String ajudaDaEstrutura =
      'Opcional. Marque só o que existe no local.';

  /// A chave da linha da vacinacao, para o toque nos testes.
  static const Key chaveDaVacinacao = ValueKey<String>('criar-evento/vacinacao');

  /// A chave da linha da area cercada, para o toque nos testes.
  static const Key chaveDaAreaCercada =
      ValueKey<String>('criar-evento/area-cercada');

  /// **A frase mora em `MensagensDeErro`, e esta constante aponta para ela.** O
  /// bloqueio que esta tela sabe de antemao e a recusa do servidor (`409
  /// contact-channel-unverified`, a rede de seguranca de quem confirmou o
  /// e-mail noutro aparelho) sao a MESMA regra, e diziam a mesma coisa em duas
  /// redacoes -- que e o jeito de elas divergirem na primeira correcao.
  static const String semEmailConfirmado =
      MensagensDeErro.canalNaoVerificadoParaCriarEncontro;

  static const String rotuloDeConfirmarEmail = 'Confirmar meu e-mail';

  static const String entreParaMarcar = 'Entre para criar um evento.';

  /// O titulo da secao das imagens.
  ///
  /// **Plural, e o rotulo mudou com o campo** (pedido do cliente, 29/10/2026:
  /// *"nas indicacoes de estabelecimento e eventos so esta sendo possivel
  /// enviar uma imagem no app, devemos deixar enviar ate 4 imagens"*). Deixar
  /// `Foto do evento` no singular com quatro quadros na tela seria o rotulo
  /// desmentindo o campo.
  static const String tituloDaCapa = 'Fotos do evento';

  /// A unica linha de apoio da secao. **A ordem ("a primeira e a capa") e dita
  /// pela propria faixa**, com as imagens na tela -- dizer aqui tambem seria a
  /// segunda redacao da mesma regra.
  static const String ajudaDaCapa =
      'Até 4 fotos. A primeira aparece no cartão do evento. Opcional.';

  static const String tirarAFoto = 'Tirar foto';

  static const String escolherDaGaleria = 'Escolher da galeria';

  static const String capaProntaParaSalvar =
      'Foto enviada. Toque em criar evento para publicar com ela.';

  static const String capaSemSinal =
      'A foto não subiu: sem conexão agora. Escolha a foto de novo quando '
      'tiver internet.';

  static const String capaRecusada =
      'A foto não foi aceita. Escolha outra foto.';

  static const String cameraNosAjustes =
      'A câmera está bloqueada nos ajustes do sistema.';

  static const String abrirAjustes = 'Abrir os ajustes';

  static const String rotuloDoCep = 'CEP';

  /// **Diz o que o campo faz e que ele NAO vai junto.** Sem esta segunda metade
  /// o campo pareceria endereco do evento, que e exatamente o que o ADR-0027
  /// item 13 nao quer nesta tela.
  static const String ajudaDoCep =
      'Preenche bairro, cidade e estado. Você pode mudar depois. O CEP não '
      'é publicado.';

  /// Os tres desfechos da busca.
  /// O terceiro desfecho da busca de CEP; os outros dois sao iguais nas seis
  /// telas e vivem em `TextosDaBuscaDeCep`, no bloco compartilhado.
  static const String buscaIndisponivel =
      'A busca de CEP está fora do ar. Preencha abaixo.';

  /// O rotulo do campo de estado, que deixou de ser `UF` digitada.
  static const String rotuloDoEstado = 'Estado';

  /// O que o seletor mostra enquanto nada foi escolhido.
  static const String escolherOEstado = 'Escolher na lista';

  @override
  State<TelaCriarEncontro> createState() => _TelaCriarEncontroState();
}

enum _Fase { preenchendo, enviando }

enum _Impedimento {
  semConta(TelaCriarEncontro.entreParaMarcar),
  semEmailConfirmado(TelaCriarEncontro.semEmailConfirmado),
  semTitulo('Dê um nome ao evento.'),
  semResumo('Diga em uma linha o que vai acontecer.'),
  semLugar('Diga o nome do lugar.'),
  semBairro('Diga o bairro.'),
  semCidade('Diga a cidade.'),
  semUf('Escolha o estado.'),
  semData('Escolha o dia e a hora.'),
  dataNoPassado('O evento precisa ser no futuro.'),
  fimAntesDoComeco('O fim não pode ser antes do começo.'),
  semValor('Diga o valor da entrada, por exemplo 25,00.'),
  ingressoSemHttps('O link do ingresso precisa começar com https://.'),
  instagramSemHttps('O Instagram precisa ser o endereço completo, com https://.'),
  capaSubindo('Espere a foto terminar de subir.');

  const _Impedimento(this.texto);

  final String texto;
}

class _TelaCriarEncontroState extends State<TelaCriarEncontro> {
  final TextEditingController _titulo = TextEditingController();
  final TextEditingController _resumo = TextEditingController();
  final TextEditingController _lugar = TextEditingController();

  final TextEditingController _bairro = TextEditingController();
  final TextEditingController _cidade = TextEditingController();
  final TextEditingController _observacoes = TextEditingController();
  final TextEditingController _valor = TextEditingController();
  final TextEditingController _ingresso = TextEditingController();
  final TextEditingController _instagram = TextEditingController();

  String? _uf;

  late final BlocoDeCep _cepBloco = BlocoDeCep(
    atualizar: setState,
    montado: () => mounted,
    destino: DestinoDoCep(
      bairro: _bairro,
      chaveDoBairro: 'place.neighborhood',
      cidade: _cidade,
      chaveDaCidade: 'place.city',
      chaveDoEstado: 'place.state',
      estadoEscolhido: () => _uf,
      aoEscolherEstado: (sigla) => _uf = sigla,
      aoPreencher: _esquecerOErroDoCampo,
    ),
  );

  static const TextosDaBuscaDeCep _textosDaBusca = TextosDaBuscaDeCep(
    indisponivel: TelaCriarEncontro.buscaIndisponivel,
  );

  DateTime? _comeca;
  DateTime? _termina;

  final List<_ImagemDoEncontro> _imagens = <_ImagemDoEncontro>[];

  /// Os portes aceitos: todos por padrao, como no contrato. Nunca fica vazio
  /// (`minItems: 1`): o ultimo marcado nao desmarca.
  final Set<Porte> _portes = <Porte>{...Porte.values};

  /// `vaccination_required`, `default: true` no contrato.
  bool _vacinacaoExigida = true;

  /// `bring_items`, na ordem da lista do contrato.
  final Set<ItemParaLevar> _oQueLevar = <ItemParaLevar>{};

  /// `admission.kind`: gratuito, como o padrao do contrato.
  TipoDeEntrada _entrada = TipoDeEntrada.gratuito;

  /// `admission.price.unit`. `per_dog` e legado e nao e oferecido, como no
  /// painel (`UNIDADES_OFERECIDAS`).
  UnidadeDoPreco _unidade = UnidadeDoPreco.porPet;

  /// `dog_age`, `default: any` no contrato.
  IdadeDosCaes _idade = IdadeDosCaes.qualquer;

  /// `fenced_off_leash_area`, `default: false` no contrato.
  bool _areaCercada = false;

  /// `amenities`, na ordem da lista do contrato.
  final Set<EstruturaDoLocal> _estrutura = <EstruturaDoLocal>{};

  bool _enviandoACapa = false;

  FotoLocal? _imagemSubindo;

  EstadoDaPermissao _permissaoDaCamera = EstadoDaPermissao.negada;

  _Fase _fase = _Fase.preenchendo;
  MensagemDeErro? _erro;

  Map<String, String> _errosDeCampo = const <String, String>{};

  static const List<String> _ordemDosCampos = <String>[
    'title',
    'summary',
    'place.place_name',
    'place.neighborhood',
    'place.city',
    'place.state',
    'starts_at',
    'ends_at',
    'admission.price',
    'ticket_url',
    'instagram_url',
    'notes',
  ];

  final Map<String, GlobalKey> _ancoras = <String, GlobalKey>{
    for (final String chave in _ordemDosCampos) chave: GlobalKey(),
  };

  final ScrollController _rolagem = ScrollController();

  final Map<String, FocusNode> _focos = <String, FocusNode>{
    for (final String chave in <String>[
      'title',
      'summary',
      'place.place_name',
      'place.neighborhood',
      'place.city',
      'admission.price',
      'ticket_url',
      'instagram_url',
      'notes',
    ])
      chave: FocusNode(),
  };

  String? _chave;

  bool _preencheu = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_preencheu) return;
    _preencheu = true;
    _lerAPermissaoDaCamera();
  }

  @override
  void dispose() {
    _titulo.dispose();
    _resumo.dispose();
    _lugar.dispose();
    _cepBloco.dispose();
    _bairro.dispose();
    _cidade.dispose();
    _observacoes.dispose();
    _valor.dispose();
    _ingresso.dispose();
    _instagram.dispose();
    for (final FocusNode foco in _focos.values) {
      foco.dispose();
    }
    _rolagem.dispose();
    super.dispose();
  }

  void _aoDigitar(String _) => setState(() {
        _erro = null;
        _errosDeCampo = const <String, String>{};
      });

  void _esquecerOErroDoCampo(String chave) {
    _errosDeCampo = <String, String>{..._errosDeCampo}..remove(chave);
  }

  _Impedimento? get _impedimento {
    final usuario = Escopo.of(context).sessao.usuario;
    if (usuario == null) return _Impedimento.semConta;
    if (!usuario.emailVerificado) return _Impedimento.semEmailConfirmado;
    if (_titulo.text.trim().length < 2) return _Impedimento.semTitulo;
    if (_resumo.text.trim().length < 2) return _Impedimento.semResumo;
    if (_lugar.text.trim().length < 2) return _Impedimento.semLugar;
    if (_bairro.text.trim().length < 2) return _Impedimento.semBairro;
    if (_cidade.text.trim().length < 2) return _Impedimento.semCidade;
    if (_uf == null) return _Impedimento.semUf;
    final comeca = _comeca;
    if (comeca == null) return _Impedimento.semData;
    if (!comeca.isAfter(widget.agora())) return _Impedimento.dataNoPassado;
    final termina = _termina;
    if (termina != null && !termina.isAfter(comeca)) {
      return _Impedimento.fimAntesDoComeco;
    }
    if (_entrada == TipoDeEntrada.pago && _centavos == null) {
      return _Impedimento.semValor;
    }
    // So o esquema, que e o que a pessoa ve escrito. Dominio, IP, host local
    // e o perfil do Instagram sao do servidor, que responde no proprio campo.
    if (_semHttps(_ingresso.text)) return _Impedimento.ingressoSemHttps;
    if (_semHttps(_instagram.text)) return _Impedimento.instagramSemHttps;
    if (_enviandoACapa) return _Impedimento.capaSubindo;
    return null;
  }

  int? get _centavos => centavosDoTexto(_valor.text);

  static bool _semHttps(String texto) {
    final link = texto.trim();
    return link.isNotEmpty && !link.startsWith('https://');
  }

  Future<void> _lerAPermissaoDaCamera() async {
    final estado = await Escopo.of(context).camera.estadoDaCamera();
    if (!mounted) return;
    setState(() => _permissaoDaCamera = estado);
  }

  Future<void> _tirarACapa() async {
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
    final ajustada = await _ajustarACapa(camera, foto);
    if (!mounted || ajustada == null) return;
    await _escolheuACapa(ajustada);
  }

  /// A GALERIA ABRE EM MODO DE VARIAS FOTOS (Trello, 18/12/2026: *"ele nao
  /// consegue subir mais de uma foto"*). Ate aqui ela abria em modo de UMA
  /// foto, e quem marcava varias no seletor saia com uma so. Agora ela pede o
  /// que ainda cabe ate as quatro, e cada foto passa pelo mesmo ajuste e pelo
  /// mesmo envio de antes, uma depois da outra, na ordem do seletor. A primeira
  /// do evento continua sendo a capa e cortando em 16:9.
  Future<void> _escolherACapaDaGaleria() async {
    final camera = Escopo.of(context).camera;
    final cabem = FaixaDeImagens.maximoDoContrato - _imagens.length;
    if (cabem < 1) return;
    final fotos = await camera.escolherVariasDaGaleria(limite: cabem);
    for (final foto in fotos) {
      if (!mounted) return;
      if (_imagens.length >= FaixaDeImagens.maximoDoContrato) return;
      final ajustada = await _ajustarACapa(camera, foto);
      if (!mounted) return;
      if (ajustada == null) continue;
      await _escolheuACapa(ajustada);
    }
  }

  /// Ajusta a imagem que vai entrar na posição `_imagens.length`.
  ///
  /// **A moldura sai da POSIÇÃO, e não do propósito** (cliente, 05/11/2026): a
  /// posição 0 é a capa e corta em 16:9 (`banner` 1280 x 720); as posições 1+
  /// são as fotos e vão **inteiras**, porque a `card` e a `thumb` do encontro
  /// não têm mais altura e o servidor não corta.
  ///
  /// **Limite conhecido:** reordenar depois do envio não reprocessa a imagem.
  /// Quem promove a foto 3 a capa fica com uma capa que o servidor fecha em
  /// 16:9 por `sharp.strategy.attention`, e não pelo enquadramento de ninguém.
  /// Gravar a região exigiria o schema `ImageCrop`, que SAIU do contrato em
  /// 31/10/2026 por decisão do cliente.
  Future<FotoLocal?> _ajustarACapa(CameraEGaleria camera, FotoLocal foto) {
    final eACapa = _imagens.isEmpty;
    return ajustarAFoto(
      context,
      camera: camera,
      foto: foto,
      formato: eACapa
          ? FormatoDoRecorte.capaDoEncontro
          : FormatoDoRecorte.fotoDoEncontro,
      titulo: eACapa
          ? 'Ajuste a capa do encontro'
          : 'Ajuste a foto do encontro',
    );
  }

  Future<void> _abrirOsAjustes() =>
      Escopo.of(context).camera.abrirAjustesDoSistema();

  Future<void> _escolheuACapa(FotoLocal foto) async {
    final recusa =
        recusaDeTipoDaFoto(foto.tipoDeConteudo, tiposDeFotoAceitosSemHeic);
    if (recusa != null) {
      setState(() => _erro = MensagemDeErro(texto: recusa));
      return;
    }
    if (_imagens.length >= FaixaDeImagens.maximoDoContrato) return;

    setState(() {
      _erro = null;
      _enviandoACapa = true;
      _imagemSubindo = foto;
    });

    final escopo = Escopo.of(context);
    final destino = EnvioParaConfirmarDepois(
      pedir: RedeApi(escopo.api).intencaoDeCapaDoEncontro,
    );
    final desfecho = await escopo.envioDeFoto.enviar(
      foto: foto,
      destino: destino,
    );
    if (!mounted) return;

    setState(() {
      _enviandoACapa = false;
      _imagemSubindo = null;
      switch (desfecho) {
        case DesfechoDoEnvio.enviada:
          final id = destino.uploadId;
          if (id != null && id.isNotEmpty) {
            _imagens.add(_ImagemDoEncontro(foto: foto, uploadId: id));
          } else {
            _erro = const MensagemDeErro(
              texto: TelaCriarEncontro.capaRecusada,
            );
          }
        case DesfechoDoEnvio.semSinal:
          _erro = const MensagemDeErro(
            texto: TelaCriarEncontro.capaSemSinal,
          );
        case DesfechoDoEnvio.recusada:
          _erro = const MensagemDeErro(
            texto: TelaCriarEncontro.capaRecusada,
          );
      }
    });
  }

  void _moverAImagem(int de, int para) {
    if (de < 0 || de >= _imagens.length) return;
    if (para < 0 || para >= _imagens.length) return;
    setState(() {
      final movida = _imagens.removeAt(de);
      _imagens.insert(para, movida);
    });
  }

  void _removerAImagem(int indice) {
    if (indice < 0 || indice >= _imagens.length) return;
    setState(() => _imagens.removeAt(indice));
  }

  Future<DateTime?> _escolherQuando(DateTime? atual, String ajuda) async {
    final agora = widget.agora();
    final dia = await showDatePicker(
      context: context,
      initialDate: atual ?? agora,
      firstDate: agora,
      lastDate: agora.add(const Duration(days: 365)),
      helpText: ajuda,
    );
    if (dia == null || !mounted) return null;
    final hora = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(atual ?? agora),
      helpText: ajuda,
    );
    if (hora == null || !mounted) return null;
    return DateTime(dia.year, dia.month, dia.day, hora.hour, hora.minute);
  }

  Future<void> _escolherComeco() async {
    final escolhido = await _escolherQuando(_comeca, 'Quando começa');
    if (escolhido == null) return;
    setState(() => _comeca = escolhido);
  }

  Future<void> _escolherFim() async {
    final escolhido = await _escolherQuando(_termina ?? _comeca, 'Quando termina');
    if (escolhido == null) return;
    setState(() => _termina = escolhido);
  }

  Future<void> _marcar() async {
    if (_impedimento != null) return;
    final escopo = Escopo.of(context);
    setState(() {
      _fase = _Fase.enviando;
      _erro = null;
      _errosDeCampo = const <String, String>{};
    });

    final corpo = RedeApi.corpoDeCriacao(
      titulo: _titulo.text.trim(),
      resumo: _resumo.text.trim(),
      nomeDoLugar: _lugar.text.trim(),
      bairro: _bairro.text.trim(),
      cidade: _cidade.text.trim(),
      uf: _uf!,
      comecaEm: _comeca!,
      terminaEm: _termina,
      observacoes: _observacoes.text.trim(),
      imagens: _imagens.map((i) => i.uploadId).toList(growable: false),
      portes: <String>[
        for (final p in Porte.values)
          if (_portes.contains(p)) p.valor,
      ],
      vacinacaoExigida: _vacinacaoExigida,
      oQueLevar: <String>[
        for (final i in ItemParaLevar.values)
          if (_oQueLevar.contains(i)) i.codigo,
      ],
      entrada: _entrada,
      valorEmCentavos: _entrada == TipoDeEntrada.pago ? _centavos : null,
      unidadeDoValor: _entrada == TipoDeEntrada.pago ? _unidade : null,
      linkDoIngresso: _ingresso.text.trim(),
      instagram: _instagram.text.trim(),
      idadeDosCaes: _idade.codigo,
      areaCercada: _areaCercada,
      estrutura: <String>[
        for (final e in EstruturaDoLocal.values)
          if (_estrutura.contains(e)) e.codigo,
      ],
    );
    final chave = _chave ??= ApiClient.novaChaveDeIdempotencia();

    try {
      await RedeApi(escopo.api).criar(corpo, idempotencyKey: chave);
      if (!mounted) return;
      context.go(Rotas.rede);
    } on FalhaDeConexao {
      if (!mounted) return;
      setState(() {
        _fase = _Fase.preenchendo;
        _erro = const MensagemDeErro(
          texto: 'Sem conexão agora. O evento entra na agenda assim que você '
              'tocar em criar com internet.',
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
          acaoEmCurso: AcaoEmCurso.criarEncontro,
        );
        _errosDeCampo = _camposRecusados(falha);
      });
      _levarAoPrimeiroRecusado();
    } on FalhaDeChamada catch (falha) {
      if (!mounted) return;
      setState(() {
        _fase = _Fase.preenchendo;
        _erro = MensagensDeErro.de(
          falha,
          acaoEmCurso: AcaoEmCurso.criarEncontro,
        );
      });
    } on Object catch (erro, pilha) {
      registrarFalhaInesperada(erro, pilha, onde: 'ao marcar um encontro');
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

  void _levarAoPrimeiroRecusado() {
    final String? primeiro = _ordemDosCampos
        .where(_errosDeCampo.containsKey)
        .firstOrNull;
    if (primeiro == null) return;
    _alcancar(primeiro, 0);
  }

  static const int _saltosDeAlcance = 8;

  void _alcancar(String campo, int salto) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final contexto = _ancoras[campo]?.currentContext;
      if (contexto != null) {
        Scrollable.ensureVisible(
          contexto,
          alignment: 0.5,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
        _focos[campo]?.requestFocus();
        return;
      }
      if (salto >= _saltosDeAlcance || !_rolagem.hasClients) return;
      final posicao = _rolagem.position;
      final double passo = posicao.viewportDimension * 0.8;
      final double cru = _estaAcimaDaJanela(campo)
          ? posicao.pixels - passo
          : posicao.pixels + passo;
      final double destino =
          cru.clamp(posicao.minScrollExtent, posicao.maxScrollExtent);
      if (destino == posicao.pixels) return;
      _rolagem.jumpTo(destino);
      _alcancar(campo, salto + 1);
    });
  }

  bool _estaAcimaDaJanela(String campo) {
    final int alvo = _ordemDosCampos.indexOf(campo);
    bool achouConstruido = false;
    for (final MapEntry<String, GlobalKey> ancora in _ancoras.entries) {
      if (ancora.value.currentContext == null) continue;
      achouConstruido = true;
      if (_ordemDosCampos.indexOf(ancora.key) > alvo) return true;
    }
    return !achouConstruido;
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
    // dentro do `body` o recuo do teclado ja foi consumido e
    // `viewInsets.bottom` vem zerado.
    final tecladoAberto = MediaQuery.viewInsetsOf(context).bottom > 0;
    final alturaDaTela = MediaQuery.sizeOf(context).height;

    return AnimatedBuilder(
      animation: escopo.sessao,
      builder: (context, _) {
        final impedimento = _impedimento;
        final enviando = _fase == _Fase.enviando;

        return Scaffold(
          appBar: const BarraDeConta(
            titulo: TelaCriarEncontro.titulo,
            saida: TipoDeSaida.voltar,
          ),
          body: SafeArea(
            top: false,
            bottom: false,
            child: ListView(
              controller: _rolagem,
              padding: const EdgeInsets.all(BichuEspaco.e4),
              addSemanticIndexes: false,
              children: <Widget>[
                FaixaDeAviso(
                  peso: PesoDaFaixa.informativo,
                  texto: TelaCriarEncontro.avisoDePublicacao,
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
                    texto: TelaCriarEncontro.entreParaMarcar,
                    rotuloDaAcao: 'Entrar',
                    aoTocarNaAcao: () => context.push(Rotas.entrar),
                  ),
                ],
                if (impedimento == _Impedimento.semEmailConfirmado) ...<Widget>[
                  const SizedBox(height: BichuEspaco.e4),
                  FaixaDeAviso(
                    texto: TelaCriarEncontro.semEmailConfirmado,
                    rotuloDaAcao: TelaCriarEncontro.rotuloDeConfirmarEmail,
                    aoTocarNaAcao: () => context.push(
                      Rotas.verifiqueSeuEmail,
                      extra: escopo.sessao.usuario?.email ?? '',
                    ),
                  ),
                ],
                // DEPOIS DAS FAIXAS, E NAO ANTES. O aviso de que o encontro
                // vai ser publico e os impedimentos (sem conta, e-mail nao
                // confirmado) sao o que decide se vale a pena preencher o
                // formulario: decoracao nao os empurra para baixo.
                //
                // ELE NAO E A CAPA DO ENCONTRO (regra 5.4): a capa e a
                // `FaixaDeImagens` logo abaixo, que tem titulo, ajuda e os
                // proprios botoes, e continua vazia quando nao ha foto.
                if (!tecladoAberto) ...<Widget>[
                  const SizedBox(height: BichuEspaco.e6),
                  CabecalhoIlustrado(
                    caminho: IlustracoesDosFormularios.criarEncontro,
                    alturaDaTela: alturaDaTela,
                  ),
                ],
                const SizedBox(height: BichuEspaco.e6),
                FaixaDeImagens(
                  key: const ValueKey<String>('encontro/capa'),
                  imagens:
                      _imagens.map((i) => i.foto).toList(growable: false),
                  subindo: _imagemSubindo,
                  enviando: _enviandoACapa,
                  permissao: _permissaoDaCamera,
                  textos: const TextosDaFaixaDeImagens(
                    titulo: TelaCriarEncontro.tituloDaCapa,
                    ajuda: TelaCriarEncontro.ajudaDaCapa,
                    tirarAFoto: TelaCriarEncontro.tirarAFoto,
                    escolherDaGaleria: TelaCriarEncontro.escolherDaGaleria,
                    cameraNosAjustes: TelaCriarEncontro.cameraNosAjustes,
                    abrirAjustes: TelaCriarEncontro.abrirAjustes,
                  ),
                  aoTirar: enviando ? null : _tirarACapa,
                  aoEscolher: enviando ? null : _escolherACapaDaGaleria,
                  aoAbrirAjustes: _abrirOsAjustes,
                  aoMover: _moverAImagem,
                  aoRemover: _removerAImagem,
                ),
                const SizedBox(height: BichuEspaco.e6),
                BichuField(
                  key: _ancoras['title'],
                  foco: _focos['title'],
                  rotulo: 'Nome do evento',
                  controlador: _titulo,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['title'],
                  limite: 120,
                  exemplo: 'Caminhada no parque',
                  capitalizacao: TextCapitalization.sentences,
                  habilitado: !enviando,
                  acaoDeTeclado: TextInputAction.next,
                ),
                const SizedBox(height: BichuEspaco.e4),
                BichuField(
                  key: _ancoras['summary'],
                  foco: _focos['summary'],
                  rotulo: 'O que vai acontecer',
                  controlador: _resumo,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['summary'],
                  limite: 200,
                  linhas: 2,
                  capitalizacao: TextCapitalization.sentences,
                  habilitado: !enviando,
                ),
                const SizedBox(height: BichuEspaco.e6),
                Semantics(
                  header: true,
                  child: Text('Onde', style: textos.titleMedium),
                ),
                const SizedBox(height: BichuEspaco.e3),
                BichuField(
                  key: _ancoras['place.place_name'],
                  foco: _focos['place.place_name'],
                  rotulo: 'Nome do lugar',
                  controlador: _lugar,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['place.place_name'],
                  limite: 80,
                  ajuda: 'Um lugar público. Sem endereço.',
                  exemplo: 'Praça da Harmonia',
                  capitalizacao: TextCapitalization.words,
                  habilitado: !enviando,
                  acaoDeTeclado: TextInputAction.next,
                ),
                const SizedBox(height: BichuEspaco.e4),
                // A CHAVE E O CONSERTO DO DEFEITO DE 29/12/2026, e ela nao
                // pode sair. Os outros campos desta lista ja tinham chave
                // (`_ancoras`), e o CEP era o unico sem: quando o teclado sobe
                // o cabecalho acima sai, o CEP muda de indice, e o `ListView`
                // o desmonta e monta outro, com `FocusNode` novo. O foco cai
                // e o teclado desce antes de o primeiro digito entrar. Caso
                // em
                // `test/telas/cabecalho_ilustrado_nos_formularios_test.dart`.
                BichuField(
                  key: const ValueKey<String>('encontro/cep'),
                  rotulo: TelaCriarEncontro.rotuloDoCep,
                  controlador: _cepBloco.cep,
                  opcional: true,
                  limite: limiteDoCep,
                  tipoDeTeclado: TextInputType.number,
                  ajuda: TelaCriarEncontro.ajudaDoCep,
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
                    key: const ValueKey<String>('encontro/busca-do-cep'),
                    bloco: _cepBloco,
                    textos: _textosDaBusca,
                    estilo: textos.bodySmall,
                  ),
                ],
                const SizedBox(height: BichuEspaco.e4),
                BichuField(
                  key: _ancoras['place.neighborhood'],
                  foco: _focos['place.neighborhood'],
                  rotulo: 'Bairro',
                  controlador: _bairro,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['place.neighborhood'],
                  limite: 60,
                  capitalizacao: TextCapitalization.words,
                  habilitado: !enviando,
                  acaoDeTeclado: TextInputAction.next,
                ),
                const SizedBox(height: BichuEspaco.e4),
                BichuField(
                  key: _ancoras['place.city'],
                  foco: _focos['place.city'],
                  rotulo: 'Cidade',
                  controlador: _cidade,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['place.city'],
                  limite: 60,
                  capitalizacao: TextCapitalization.words,
                  habilitado: !enviando,
                  acaoDeTeclado: TextInputAction.done,
                ),
                const SizedBox(height: BichuEspaco.e4),
                SeletorDeLista(
                  key: _ancoras['place.state'],
                  rotulo: TelaCriarEncontro.rotuloDoEstado,
                  estadoInicial: TelaCriarEncontro.escolherOEstado,
                  itens: estadosBrasileiros,
                  selecionado: _uf,
                  erro: _errosDeCampo['place.state'],
                  habilitado: !enviando,
                  aoSelecionar: (codigo) => setState(() {
                    _uf = codigo;
                    _erro = null;
                    _errosDeCampo = const <String, String>{};
                  }),
                ),
                const SizedBox(height: BichuEspaco.e6),
                Semantics(
                  header: true,
                  child: Text('Quando', style: textos.titleMedium),
                ),
                const SizedBox(height: BichuEspaco.e3),
                _Quando(
                  key: _ancoras['starts_at'],
                  rotulo: 'Começa',
                  valor: _comeca,
                  aoTocar: enviando ? null : _escolherComeco,
                  erro: _errosDeCampo['starts_at'],
                ),
                const SizedBox(height: BichuEspaco.e3),
                _Quando(
                  key: _ancoras['ends_at'],
                  rotulo: 'Termina',
                  valor: _termina,
                  opcional: true,
                  aoTocar: enviando ? null : _escolherFim,
                  erro: _errosDeCampo['ends_at'],
                ),
                const SizedBox(height: BichuEspaco.e6),
                _Entrada(
                  key: const ValueKey<String>('encontro/entrada'),
                  entrada: _entrada,
                  habilitado: !enviando,
                  aoTrocarAEntrada: (tipo) => setState(() {
                    _entrada = tipo;
                    _erro = null;
                    _errosDeCampo = const <String, String>{};
                  }),
                ),
                // O VALOR SO EXISTE COM `Pago`, e e filho condicional DESTA
                // lista: a chave estavel (`_ancoras`) e o que o mantem com o
                // mesmo `FocusNode` quando o cabecalho sai com o teclado
                // (defeito de 29/12/2026, ver o comentario do CEP).
                if (_entrada == TipoDeEntrada.pago) ...<Widget>[
                  const SizedBox(height: BichuEspaco.e4),
                  BichuField(
                    key: _ancoras['admission.price'],
                    foco: _focos['admission.price'],
                    rotulo: TelaCriarEncontro.rotuloDoValor,
                    controlador: _valor,
                    aoMudar: _aoDigitar,
                    erro: _errosDeCampo['admission.price'] ??
                        _errosDeCampo['admission.price.amount'],
                    limite: 12,
                    exemplo: TelaCriarEncontro.exemploDoValor,
                    tipoDeTeclado:
                        const TextInputType.numberWithOptions(decimal: true),
                    formatadores: <TextInputFormatter>[
                      FilteringTextInputFormatter.allow(RegExp(r'[0-9.,]')),
                    ],
                    correcaoAutomatica: false,
                    habilitado: !enviando,
                    acaoDeTeclado: TextInputAction.next,
                  ),
                  const SizedBox(height: BichuEspaco.e4),
                  _UnidadeDoValor(
                    key: const ValueKey<String>('encontro/unidade-do-valor'),
                    unidade: _unidade,
                    habilitado: !enviando,
                    aoTrocar: (unidade) => setState(() => _unidade = unidade),
                  ),
                  if (_centavos != null) ...<Widget>[
                    const SizedBox(height: BichuEspaco.e2),
                    Text(
                      TelaCriarEncontro.previaDoValor(
                        PrecoDoEncontro(centavos: _centavos!, unidade: _unidade)
                            .rotulo,
                      ),
                      key: const ValueKey<String>('encontro/previa-do-valor'),
                      style: textos.bodySmall
                          ?.copyWith(color: cores.textSecondary),
                    ),
                  ],
                ],
                const SizedBox(height: BichuEspaco.e6),
                Semantics(
                  header: true,
                  child: Text(
                    TelaCriarEncontro.tituloDosLinks,
                    style: textos.titleMedium,
                  ),
                ),
                const SizedBox(height: BichuEspaco.e1),
                Text(
                  TelaCriarEncontro.ajudaDosLinks,
                  style: textos.bodySmall?.copyWith(color: cores.textSecondary),
                ),
                const SizedBox(height: BichuEspaco.e3),
                BichuField(
                  key: _ancoras['ticket_url'],
                  foco: _focos['ticket_url'],
                  rotulo: TelaCriarEncontro.rotuloDoIngresso,
                  controlador: _ingresso,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['ticket_url'],
                  opcional: true,
                  limite: 500,
                  ajuda: TelaCriarEncontro.ajudaDoIngresso,
                  tipoDeTeclado: TextInputType.url,
                  correcaoAutomatica: false,
                  habilitado: !enviando,
                  acaoDeTeclado: TextInputAction.next,
                ),
                const SizedBox(height: BichuEspaco.e4),
                BichuField(
                  key: _ancoras['instagram_url'],
                  foco: _focos['instagram_url'],
                  rotulo: TelaCriarEncontro.rotuloDoInstagram,
                  controlador: _instagram,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['instagram_url'],
                  opcional: true,
                  limite: 120,
                  ajuda: TelaCriarEncontro.ajudaDoInstagram,
                  tipoDeTeclado: TextInputType.url,
                  correcaoAutomatica: false,
                  habilitado: !enviando,
                  acaoDeTeclado: TextInputAction.done,
                ),
                const SizedBox(height: BichuEspaco.e6),
                _ParaQuaisCachorros(
                  key: const ValueKey<String>('encontro/para-quais-cachorros'),
                  idade: _idade,
                  aoTrocarAIdade: (idade) => setState(() => _idade = idade),
                  portes: _portes,
                  vacinacaoExigida: _vacinacaoExigida,
                  oQueLevar: _oQueLevar,
                  habilitado: !enviando,
                  aoTrocarOPorte: (porte) => setState(() {
                    if (_portes.contains(porte)) {
                      if (_portes.length > 1) _portes.remove(porte);
                    } else {
                      _portes.add(porte);
                    }
                  }),
                  aoTrocarAVacinacao: (ligada) =>
                      setState(() => _vacinacaoExigida = ligada),
                  aoTrocarOItem: (item) => setState(() {
                    if (!_oQueLevar.remove(item)) _oQueLevar.add(item);
                  }),
                ),
                const SizedBox(height: BichuEspaco.e6),
                _OLocal(
                  key: const ValueKey<String>('encontro/o-local'),
                  areaCercada: _areaCercada,
                  estrutura: _estrutura,
                  habilitado: !enviando,
                  aoTrocarAAreaCercada: (ligada) =>
                      setState(() => _areaCercada = ligada),
                  aoTrocarAEstrutura: (item) => setState(() {
                    if (!_estrutura.remove(item)) _estrutura.add(item);
                  }),
                ),
                const SizedBox(height: BichuEspaco.e6),
                BichuField(
                  key: _ancoras['notes'],
                  foco: _focos['notes'],
                  rotulo: 'Observações',
                  controlador: _observacoes,
                  aoMudar: _aoDigitar,
                  erro: _errosDeCampo['notes'],
                  opcional: true,
                  linhas: 3,
                  limite: 500,
                  ajuda: 'Sem telefone, e-mail ou link.',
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
                rotulo: TelaCriarEncontro.rotuloDeMarcar,
                critico: true,
                carregando: enviando,
                aoTocar: impedimento == null && !enviando ? _marcar : null,
              ),
            ],
          ),
        );
      },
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
/// Portes aceitos, vacinacao exigida e o que levar, na ordem da pagina do
/// evento (`Para quais cachorros`, depois `O que levar`).
class _ParaQuaisCachorros extends StatelessWidget {
  const _ParaQuaisCachorros({
    required this.idade,
    required this.aoTrocarAIdade,
    required this.portes,
    required this.vacinacaoExigida,
    required this.oQueLevar,
    required this.habilitado,
    required this.aoTrocarOPorte,
    required this.aoTrocarAVacinacao,
    required this.aoTrocarOItem,
    super.key,
  });

  final IdadeDosCaes idade;
  final ValueChanged<IdadeDosCaes> aoTrocarAIdade;
  final Set<Porte> portes;
  final bool vacinacaoExigida;
  final Set<ItemParaLevar> oQueLevar;
  final bool habilitado;
  final ValueChanged<Porte> aoTrocarOPorte;
  final ValueChanged<bool> aoTrocarAVacinacao;
  final ValueChanged<ItemParaLevar> aoTrocarOItem;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final ajuda = textos.bodySmall?.copyWith(color: cores.textSecondary);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(
            TelaCriarEncontro.tituloDeQuemPodeIr,
            style: textos.titleMedium,
          ),
        ),
        const SizedBox(height: BichuEspaco.e3),
        Text(TelaCriarEncontro.rotuloDosPortes, style: textos.labelLarge),
        const SizedBox(height: BichuEspaco.e1),
        Text(TelaCriarEncontro.ajudaDosPortes, style: ajuda),
        const SizedBox(height: BichuEspaco.e2),
        Wrap(
          spacing: BichuEspaco.e2,
          runSpacing: BichuEspaco.e2,
          children: <Widget>[
            for (final porte in Porte.values)
              FilterChip(
                label: Text(porte.rotulo),
                selected: portes.contains(porte),
                onSelected: habilitado ? (_) => aoTrocarOPorte(porte) : null,
              ),
          ],
        ),
        const SizedBox(height: BichuEspaco.e4),
        Text(TelaCriarEncontro.rotuloDaIdade, style: textos.labelLarge),
        const SizedBox(height: BichuEspaco.e2),
        // UMA escolha (`dog_age` e lista fechada de um valor so): tocar na
        // marcada nao desmarca, como no ultimo porte.
        Wrap(
          spacing: BichuEspaco.e2,
          runSpacing: BichuEspaco.e2,
          children: <Widget>[
            for (final opcao in IdadeDosCaes.values)
              FilterChip(
                label: Text(opcao.rotulo),
                selected: idade == opcao,
                onSelected: habilitado ? (_) => aoTrocarAIdade(opcao) : null,
              ),
          ],
        ),
        const SizedBox(height: BichuEspaco.e4),
        MergeSemantics(
          child: InkWell(
            key: TelaCriarEncontro.chaveDaVacinacao,
            onTap: habilitado
                ? () => aoTrocarAVacinacao(!vacinacaoExigida)
                : null,
            borderRadius: BorderRadius.circular(BichuRaio.md),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: BichuEspaco.e2),
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          TelaCriarEncontro.rotuloDaVacinacao,
                          style: textos.labelLarge,
                        ),
                        const SizedBox(height: BichuEspaco.e1),
                        Text(TelaCriarEncontro.ajudaDaVacinacao, style: ajuda),
                      ],
                    ),
                  ),
                  const SizedBox(width: BichuEspaco.e3),
                  Switch(
                    value: vacinacaoExigida,
                    onChanged: habilitado ? aoTrocarAVacinacao : null,
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: BichuEspaco.e4),
        Text(TelaCriarEncontro.rotuloDoQueLevar, style: textos.labelLarge),
        const SizedBox(height: BichuEspaco.e1),
        Text(TelaCriarEncontro.ajudaDoQueLevar, style: ajuda),
        const SizedBox(height: BichuEspaco.e2),
        Wrap(
          spacing: BichuEspaco.e2,
          runSpacing: BichuEspaco.e2,
          children: <Widget>[
            for (final item in ItemParaLevar.values)
              FilterChip(
                label: Text(item.rotulo),
                selected: oQueLevar.contains(item),
                onSelected: habilitado ? (_) => aoTrocarOItem(item) : null,
              ),
          ],
        ),
      ],
    );
  }
}

/// Gratuito ou pago. O CAMPO do valor mora na lista da tela, e nao aqui: ele
/// tem a ancora e o `FocusNode` do formulario, para o alcance do erro e para o
/// teclado nao derrubar o foco. A unidade vem DEPOIS do valor, na ordem do
/// painel (`Valor em reais`, depois `Cobrado`).
class _Entrada extends StatelessWidget {
  const _Entrada({
    required this.entrada,
    required this.habilitado,
    required this.aoTrocarAEntrada,
    super.key,
  });

  final TipoDeEntrada entrada;
  final bool habilitado;
  final ValueChanged<TipoDeEntrada> aoTrocarAEntrada;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final ajuda = textos.bodySmall?.copyWith(color: cores.textSecondary);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(
            TelaCriarEncontro.tituloDaEntrada,
            style: textos.titleMedium,
          ),
        ),
        const SizedBox(height: BichuEspaco.e1),
        Text(TelaCriarEncontro.ajudaDaEntrada, style: ajuda),
        const SizedBox(height: BichuEspaco.e2),
        Wrap(
          spacing: BichuEspaco.e2,
          runSpacing: BichuEspaco.e2,
          children: <Widget>[
            for (final tipo in TipoDeEntrada.values)
              FilterChip(
                label: Text(tipo.rotulo),
                selected: entrada == tipo,
                onSelected: habilitado ? (_) => aoTrocarAEntrada(tipo) : null,
              ),
          ],
        ),
      ],
    );
  }
}

/// A que o valor se refere (`admission.price.unit`), uma escolha.
class _UnidadeDoValor extends StatelessWidget {
  const _UnidadeDoValor({
    required this.unidade,
    required this.habilitado,
    required this.aoTrocar,
    super.key,
  });

  final UnidadeDoPreco unidade;
  final bool habilitado;
  final ValueChanged<UnidadeDoPreco> aoTrocar;

  /// As unidades que o painel oferece: `per_dog` e legado.
  static const List<UnidadeDoPreco> oferecidas = <UnidadeDoPreco>[
    UnidadeDoPreco.porPet,
    UnidadeDoPreco.porPessoa,
    UnidadeDoPreco.porDupla,
    UnidadeDoPreco.porDuasPessoas,
  ];

  @override
  Widget build(BuildContext context) {
    final textos = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(TelaCriarEncontro.rotuloDaUnidade, style: textos.labelLarge),
        const SizedBox(height: BichuEspaco.e2),
        Wrap(
          spacing: BichuEspaco.e2,
          runSpacing: BichuEspaco.e2,
          children: <Widget>[
            for (final opcao in oferecidas)
              FilterChip(
                label: Text(opcao.rotulo),
                selected: unidade == opcao,
                onSelected: habilitado ? (_) => aoTrocar(opcao) : null,
              ),
          ],
        ),
      ],
    );
  }
}

/// A area cercada e a estrutura do local, na ordem da secao `Acessibilidade e
/// estrutura` da pagina do evento, que junta as duas.
class _OLocal extends StatelessWidget {
  const _OLocal({
    required this.areaCercada,
    required this.estrutura,
    required this.habilitado,
    required this.aoTrocarAAreaCercada,
    required this.aoTrocarAEstrutura,
    super.key,
  });

  final bool areaCercada;
  final Set<EstruturaDoLocal> estrutura;
  final bool habilitado;
  final ValueChanged<bool> aoTrocarAAreaCercada;
  final ValueChanged<EstruturaDoLocal> aoTrocarAEstrutura;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final ajuda = textos.bodySmall?.copyWith(color: cores.textSecondary);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(
            TelaCriarEncontro.tituloDoLocal,
            style: textos.titleMedium,
          ),
        ),
        const SizedBox(height: BichuEspaco.e3),
        MergeSemantics(
          child: InkWell(
            key: TelaCriarEncontro.chaveDaAreaCercada,
            onTap: habilitado ? () => aoTrocarAAreaCercada(!areaCercada) : null,
            borderRadius: BorderRadius.circular(BichuRaio.md),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: BichuEspaco.e2),
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          TelaCriarEncontro.rotuloDaAreaCercada,
                          style: textos.labelLarge,
                        ),
                        const SizedBox(height: BichuEspaco.e1),
                        Text(TelaCriarEncontro.ajudaDaAreaCercada, style: ajuda),
                      ],
                    ),
                  ),
                  const SizedBox(width: BichuEspaco.e3),
                  Switch(
                    value: areaCercada,
                    onChanged: habilitado ? aoTrocarAAreaCercada : null,
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: BichuEspaco.e4),
        Text(TelaCriarEncontro.rotuloDaEstrutura, style: textos.labelLarge),
        const SizedBox(height: BichuEspaco.e1),
        Text(TelaCriarEncontro.ajudaDaEstrutura, style: ajuda),
        const SizedBox(height: BichuEspaco.e2),
        Wrap(
          spacing: BichuEspaco.e2,
          runSpacing: BichuEspaco.e2,
          children: <Widget>[
            for (final item in EstruturaDoLocal.values)
              FilterChip(
                label: Text(item.rotulo),
                selected: estrutura.contains(item),
                onSelected: habilitado ? (_) => aoTrocarAEstrutura(item) : null,
              ),
          ],
        ),
      ],
    );
  }
}

class _ImagemDoEncontro {
  const _ImagemDoEncontro({required this.foto, required this.uploadId});

  /// O arquivo no aparelho, para a miniatura.
  final FotoLocal foto;

  /// O que `createNetworkEvent` vai confirmar em `image_upload_ids`.
  final String uploadId;
}

/// Uma data e hora escolhida, ou o convite para escolher.
class _Quando extends StatelessWidget {
  const _Quando({
    required this.rotulo,
    required this.valor,
    required this.aoTocar,
    this.opcional = false,
    this.erro,
    super.key,
  });

  final String rotulo;
  final DateTime? valor;
  final VoidCallback? aoTocar;
  final bool opcional;
  final String? erro;

  /// `dd/mm/aaaa às HHhMM`, sem `intl`: o app nao traz o pacote, e uma
  /// dependencia nova por uma linha de texto e custo que a historia nao pede.
  static String comoTexto(DateTime quando) {
    String d(int n) => n.toString().padLeft(2, '0');
    return '${d(quando.day)}/${d(quando.month)}/${quando.year} '
        'às ${d(quando.hour)}h${d(quando.minute)}';
  }

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final escolhido = valor;
    final nome = opcional ? '$rotulo (opcional)' : rotulo;

    return Semantics(
      button: true,
      label: escolhido == null
          ? '$nome, nada escolhido'
          : '$nome, ${comoTexto(escolhido)}',
      child: InkWell(
        onTap: aoTocar,
        borderRadius: BorderRadius.circular(BichuRaio.lg),
        child: Container(
          constraints: const BoxConstraints(minHeight: BichuAlvoDeToque.min),
          padding: const EdgeInsets.all(BichuEspaco.e4),
          decoration: BoxDecoration(
            color: cores.surface,
            borderRadius: BorderRadius.circular(BichuRaio.lg),
            border: Border.all(
              color: erro == null ? cores.outlineControl : cores.error,
              width: BichuBorda.hairline,
            ),
          ),
          child: Row(
            children: <Widget>[
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    ExcludeSemantics(
                      child: Text(
                        nome,
                        style: textos.labelLarge
                            ?.copyWith(color: cores.textSecondary),
                      ),
                    ),
                    const SizedBox(height: BichuEspaco.e1),
                    ExcludeSemantics(
                      child: Text(
                        escolhido == null ? 'Escolher' : comoTexto(escolhido),
                        style: textos.bodyLarge
                            ?.copyWith(color: cores.textPrimary),
                      ),
                    ),
                    if (erro != null) ...<Widget>[
                      const SizedBox(height: BichuEspaco.e1),
                      Text(
                        erro!,
                        style:
                            textos.bodySmall?.copyWith(color: cores.error),
                      ),
                    ],
                  ],
                ),
              ),
              Icon(Icons.event_outlined, color: cores.textSecondary),
            ],
          ),
        ),
      ),
    );
  }
}

/// O motivo pelo qual o botao esta desabilitado, dito em voz alta.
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
