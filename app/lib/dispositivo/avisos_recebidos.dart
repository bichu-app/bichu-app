/// O que o app faz quando um push CHEGA.
library;

import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

/// O assunto de um aviso, como o servidor o nomeia em `data.tipo`.
enum TipoDeAvisoRecebido {
  /// `tagEscaneada`. Alguem escaneou a plaquinha.
  tagEscaneada('tagEscaneada'),

  /// `possivelCorrespondencia`.
  possivelCorrespondencia('possivelCorrespondencia'),

  /// `alertaDeVizinhanca`. Um pet sumiu no raio de 5 km de quem recebe.
  alertaDeVizinhanca('alertaDeVizinhanca'),

  /// `lembreteDeDesfecho`. "O pet voltou para casa?"
  lembreteDeDesfecho('lembreteDeDesfecho'),

  /// `mensagemNova` (23/12/2026). Chegou mensagem numa conversa: `data.ref` e
  /// a referencia PUBLICA da conversa (`Conversation.ref`), nunca o id.
  mensagemNova('mensagemNova'),

  /// O que este build nao conhece.
  desconhecido('');

  const TipoDeAvisoRecebido(this.valorDoServidor);

  /// A palavra exata que viaja em `data.tipo`.
  final String valorDoServidor;

  /// Traduz o que veio no fio.
  static TipoDeAvisoRecebido de(String? valor) {
    if (valor == null || valor.isEmpty) return TipoDeAvisoRecebido.desconhecido;
    for (final tipo in TipoDeAvisoRecebido.values) {
      if (tipo != TipoDeAvisoRecebido.desconhecido &&
          tipo.valorDoServidor == valor) {
        return tipo;
      }
    }
    return TipoDeAvisoRecebido.desconhecido;
  }
}

/// Um aviso que chegou, reduzido ao que o payload de fato carrega.
@immutable
class AvisoRecebido {
  const AvisoRecebido({
    required this.tipo,
    required this.referencia,
    this.titulo,
    this.corpo,
    this.porToque = false,
  });

  final TipoDeAvisoRecebido tipo;

  /// `data.ref`: o `share_token`, ou, em [TipoDeAvisoRecebido.mensagemNova], a
  /// referencia publica da conversa.
  final String referencia;

  /// O aviso chegou porque a pessoa TOCOU na notificacao do sistema (app em
  /// segundo plano ou encerrado), e nao com o app aberto. O toque ja e a
  /// decisao de abrir: o aviso de mensagem nova vai direto a conversa, sem
  /// faixa no meio.
  final bool porToque;

  /// O mesmo aviso, como se tivesse chegado pelo toque.
  AvisoRecebido comoToque() => AvisoRecebido(
        tipo: tipo,
        referencia: referencia,
        titulo: titulo,
        corpo: corpo,
        porToque: true,
      );

  /// `notification.title`, quando a mensagem o trouxe.
  final String? titulo;

  /// `notification.body`, quando a mensagem o trouxe.
  final String? corpo;

  /// Le uma mensagem do FCM. **Nunca estoura**, e isso e requisito: ela e
  /// chamada de dentro de um ouvinte de stream, onde uma excecao nao tem quem a
  /// pegue e derruba o isolate.
  static AvisoRecebido daMensagem(
    RemoteMessage mensagem, {
    bool porToque = false,
  }) {
    final dados = mensagem.data;
    final tipo = dados['tipo'];
    final ref = dados['ref'];
    return AvisoRecebido(
      tipo: TipoDeAvisoRecebido.de(tipo is String ? tipo : null),
      referencia: ref is String ? ref : '',
      titulo: mensagem.notification?.title,
      corpo: mensagem.notification?.body,
      porToque: porToque,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is AvisoRecebido &&
      other.tipo == tipo &&
      other.referencia == referencia &&
      other.titulo == titulo &&
      other.corpo == corpo &&
      other.porToque == porToque;

  @override
  int get hashCode => Object.hash(tipo, referencia, titulo, corpo, porToque);

  @override
  String toString() =>
      'AvisoRecebido(${tipo.name}, ref: ${referencia.isEmpty ? '-' : 'presente'})';
}

/// De onde as mensagens vem, nos tres estados.
abstract class MensagensDePush {
  /// Chega com o app **aberto**.
  Stream<RemoteMessage> get comOAppAberto;

  /// A pessoa **tocou** no aviso que o sistema desenhou, com o app em segundo
  /// plano.
  Stream<RemoteMessage> get aoTocarNoAviso;

  /// O aviso que **abriu o app** a partir de encerrado, se houve um.
  Future<RemoteMessage?> oAvisoQueAbriuOApp();
}

/// A implementacao de verdade.
class MensagensDePushPorFirebase implements MensagensDePush {
  const MensagensDePushPorFirebase();

  @override
  Stream<RemoteMessage> get comOAppAberto => FirebaseMessaging.onMessage;

  @override
  Stream<RemoteMessage> get aoTocarNoAviso =>
      FirebaseMessaging.onMessageOpenedApp;

  @override
  Future<RemoteMessage?> oAvisoQueAbriuOApp() =>
      FirebaseMessaging.instance.getInitialMessage();
}

/// O padrao onde nao ha canal de plataforma: teste de widget, e desktop.
class MensagensDePushNaoEmbarcadas implements MensagensDePush {
  const MensagensDePushNaoEmbarcadas();

  @override
  Stream<RemoteMessage> get comOAppAberto => const Stream<RemoteMessage>.empty();

  @override
  Stream<RemoteMessage> get aoTocarNoAviso =>
      const Stream<RemoteMessage>.empty();

  @override
  Future<RemoteMessage?> oAvisoQueAbriuOApp() async => null;
}

/// O que fazer com um aviso: mostrar dentro do app, ou levar a pessoa a algum
/// lugar.
enum DestinoDoAviso {
  /// Mostrar o aviso dentro do app, sem sair de onde a pessoa esta.
  mostrarNoApp,

  /// Levar a pessoa a tela de registrar um achado, com o caso ja vinculado.
  registrarAchado,

  /// Levar o TUTOR a **area de mensagens**, na LISTA e nao numa conversa.
  areaDeMensagens,

  /// Abrir A CONVERSA da referencia (`mensagemNova`, 23/12/2026).
  conversa,
}

/// Liga os tres estados a um lugar so, e avisa quem escuta.
class OuvinteDeAvisos extends ChangeNotifier {
  OuvinteDeAvisos({required this.mensagens});

  final MensagensDePush mensagens;

  final List<StreamSubscription<RemoteMessage>> _inscricoes =
      <StreamSubscription<RemoteMessage>>[];

  AvisoRecebido? _ultimoAviso;

  /// O aviso que ainda nao foi reconhecido por quem mostra.
  AvisoRecebido? get ultimoAviso => _ultimoAviso;

  /// Quantos avisos passaram por aqui, **por estado**.
  int recebidosComOAppAberto = 0;
  int recebidosPorToque = 0;
  int recebidosNoArranque = 0;

  /// Quantos avisos de mensagem nova chegaram com o app aberto DENTRO da
  /// propria conversa, e por isso nao viraram faixa.
  int ignoradosNaConversaEmTela = 0;

  /// Quantos avisos de mensagem nova chegaram com o app aberto FORA da
  /// conversa deles, e por isso tambem nao viraram faixa (decisao do cliente
  /// de 23/12/2026: "com o app aberto, nao deve enviar a notificacao pro
  /// usuario, pois ele consegue visualizar na tela").
  int silenciadosComOAppAberto = 0;

  final ValueNotifier<int> _mensagemNovaComOAppAberto = ValueNotifier<int>(0);

  /// Sobe a cada mensagem nova que chega com o app aberto fora da propria
  /// conversa. Sem faixa, e por aqui que o contador de nao lidas e a lista de
  /// conversas sabem que precisam reler.
  ValueListenable<int> get mensagemNovaComOAppAberto =>
      _mensagemNovaComOAppAberto;

  String? _conversaEmTela;
  VoidCallback? _aoChegarNaConversaEmTela;

  /// A tela da conversa avisa que esta aberta, pela referencia publica
  /// (`Conversation.ref`). Enquanto ela estiver aqui, o aviso de mensagem nova
  /// DESTA conversa nao vira faixa: [aoChegarMensagem] e chamado, e a tela
  /// busca a mensagem nova.
  void entrarNaConversa(String ref, VoidCallback aoChegarMensagem) {
    if (ref.isEmpty) return;
    _conversaEmTela = ref;
    _aoChegarNaConversaEmTela = aoChegarMensagem;
  }

  /// A tela da conversa saiu. So limpa se ela ainda for a registrada: a tela
  /// nova que entrou antes do `dispose` da antiga nao pode ser apagada.
  void sairDaConversa(String ref) {
    if (_conversaEmTela != ref) return;
    _conversaEmTela = null;
    _aoChegarNaConversaEmTela = null;
  }

  /// O aviso e de mensagem nova da conversa que esta aberta na tela.
  bool ehDaConversaEmTela(AvisoRecebido aviso) =>
      aviso.tipo == TipoDeAvisoRecebido.mensagemNova &&
      aviso.referencia.isNotEmpty &&
      aviso.referencia == _conversaEmTela;

  /// Diz a tela da conversa aberta que chegou mensagem nova nela.
  void avisarConversaEmTela() => _aoChegarNaConversaEmTela?.call();

  /// Liga os tres caminhos.
  Future<void> ligar() async {
    _inscricoes.add(
      mensagens.comOAppAberto.listen((mensagem) {
        recebidosComOAppAberto += 1;
        final aviso = AvisoRecebido.daMensagem(mensagem);
        if (ehDaConversaEmTela(aviso)) {
          ignoradosNaConversaEmTela += 1;
          avisarConversaEmTela();
          return;
        }
        // Mensagem nova com o app aberto NAO vira faixa, em tela nenhuma
        // (23/12/2026): o contador e a lista releem, e a pessoa ve ali.
        if (aviso.tipo == TipoDeAvisoRecebido.mensagemNova) {
          silenciadosComOAppAberto += 1;
          _mensagemNovaComOAppAberto.value += 1;
          return;
        }
        _entregar(aviso);
      }),
    );
    _inscricoes.add(
      mensagens.aoTocarNoAviso.listen((mensagem) {
        recebidosPorToque += 1;
        _entregar(AvisoRecebido.daMensagem(mensagem, porToque: true));
      }),
    );

    final RemoteMessage? queAbriu;
    try {
      queAbriu = await mensagens.oAvisoQueAbriuOApp();
    } on Object {
      return;
    }
    if (queAbriu == null) return;
    recebidosNoArranque += 1;
    _entregar(AvisoRecebido.daMensagem(queAbriu, porToque: true));
  }

  /// A faixa do aviso que chegou com o app aberto foi tocada: segue o mesmo
  /// caminho do toque na notificacao do sistema.
  void abrirPeloToque(AvisoRecebido aviso) => _entregar(aviso.comoToque());

  void _entregar(AvisoRecebido aviso) {
    _ultimoAviso = aviso;
    notifyListeners();
  }

  /// Quem mostrou o aviso chama isto.
  void reconhecer() {
    if (_ultimoAviso == null) return;
    _ultimoAviso = null;
    notifyListeners();
  }

  /// Para onde o toque leva, por tipo de aviso.
  static DestinoDoAviso destinoDe(AvisoRecebido aviso) {
    return switch (aviso.tipo) {
      TipoDeAvisoRecebido.alertaDeVizinhanca => aviso.referencia.isEmpty
          ? DestinoDoAviso.mostrarNoApp
          : DestinoDoAviso.registrarAchado,
      TipoDeAvisoRecebido.tagEscaneada => DestinoDoAviso.areaDeMensagens,
      TipoDeAvisoRecebido.mensagemNova => aviso.referencia.isEmpty
          ? DestinoDoAviso.areaDeMensagens
          : DestinoDoAviso.conversa,
      TipoDeAvisoRecebido.possivelCorrespondencia ||
      TipoDeAvisoRecebido.lembreteDeDesfecho ||
      TipoDeAvisoRecebido.desconhecido => DestinoDoAviso.mostrarNoApp,
    };
  }

  @override
  void dispose() {
    for (final inscricao in _inscricoes) {
      inscricao.cancel();
    }
    _inscricoes.clear();
    _mensagemNovaComOAppAberto.dispose();
    super.dispose();
  }
}

/// **O TOQUE NO PUSH DE MENSAGEM NOVA ABRE A CONVERSA** (23/12/2026).
///
/// Escuta o [OuvinteDeAvisos] e age so no aviso `mensagemNova` que chegou
/// PELO TOQUE (app em segundo plano ou encerrado, ou a faixa tocada): reconhece
/// o aviso, resolve a referencia publica no id da conversa e abre a tela dela.
/// Os outros tipos continuam com a faixa, que e o padrao de antes.
///
/// Mora fora da arvore de telas de proposito: a faixa so existe nas cinco abas,
/// e o toque precisa funcionar de qualquer tela, inclusive da area de
/// mensagens.
///
/// Sem a conversa (referencia que nao e minha, sem rede, sessao vencida), leva
/// a area de mensagens: a lista mostra a conversa com mensagem nao lida.
class AberturaDaConversaPeloToque {
  AberturaDaConversaPeloToque({
    required this.ouvinte,
    required this.idDaConversa,
    required this.abrirConversa,
    required this.abrirArea,
  });

  final OuvinteDeAvisos ouvinte;

  /// A referencia publica no id da conversa, ou nulo.
  final Future<String?> Function(String ref) idDaConversa;

  /// Abre a tela da conversa de id dado.
  final void Function(String conversaId) abrirConversa;

  /// Abre a area de mensagens (a lista).
  final void Function() abrirArea;

  /// Quantas conversas este caminho abriu, e quantas caíram na lista.
  int conversasAbertas = 0;
  int caiuNaLista = 0;

  void ligar() => ouvinte.addListener(_aoMudar);

  void desligar() => ouvinte.removeListener(_aoMudar);

  void _aoMudar() {
    final aviso = ouvinte.ultimoAviso;
    if (aviso == null ||
        !aviso.porToque ||
        aviso.tipo != TipoDeAvisoRecebido.mensagemNova) {
      return;
    }
    ouvinte.reconhecer();
    unawaited(_abrir(aviso));
  }

  Future<void> _abrir(AvisoRecebido aviso) async {
    if (ouvinte.ehDaConversaEmTela(aviso)) {
      ouvinte.avisarConversaEmTela();
      return;
    }
    String? id;
    if (aviso.referencia.isNotEmpty) {
      try {
        id = await idDaConversa(aviso.referencia);
      } on Object {
        id = null;
      }
    }
    if (id == null || id.isEmpty) {
      caiuNaLista += 1;
      abrirArea();
      return;
    }
    conversasAbertas += 1;
    abrirConversa(id);
  }
}
