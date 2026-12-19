// Ferramentas comuns dos testes de tela desta entrega.
//
// NAO e um arquivo de teste: nao termina em `_test.dart` de proposito, para a
// descoberta do `flutter test` nao tentar rodar um arquivo sem casos.
//
// Duas decisoes aqui valem para todos os arquivos que a usam:
//
// 1. **Os testes montam o app inteiro, e nao a tela solta.** A tela depende do
//    `Escopo`, do `GoRouter` e do tema; montada fora deles ela passaria num
//    teste e quebraria no aparelho. Montar o app tambem e o que faz o teste
//    percorrer tela, camada de API, `ApiClient` e traducao de `Problem` -- um
//    teste que chamasse a funcao de mensagem direto continuaria verde no dia
//    em que a tela parasse de usa-la.
//
// 2. **A rede e sempre um `MockClient` explicito.** Nenhum caso depende de o
//    servidor existir, e nenhum caso inventa uma resposta de sucesso para uma
//    rota que o backend ainda nao tem: quando o teste precisa do caminho de
//    erro, ele manda o erro **que o contrato declara**, com o `type` que o
//    contrato declara.

import 'dart:convert';
import 'dart:io';

import 'package:bichu/analytics/analitica.dart';
import 'package:bichu/api/cache_de_imagens.dart';
// `BichuAlvoDeToque.critico` e `BichuEspaco.e2`: a altura da barra flutuante
// que `desencostarDaBarraDeTopo` precisa vencer sai do MESMO token que a casca
// usa para desenha-la, e nao de um 64 escrito a mao aqui.
import 'package:bichu/theme/bichu_tokens.g.dart';
import 'package:bichu/api/estados_brasileiros.dart';
import 'package:bichu/api/modelos_pet.dart';
import 'package:bichu/app.dart';
import 'package:bichu/config/app_config.dart';
import 'package:bichu/escopo.dart';
import 'package:bichu/telas/abas.dart';
import 'package:bichu/telas/casca_com_abas.dart';
import 'package:bichu/widgets/seletor_de_lista.dart';
import 'package:bichu/dispositivo/distintivo_do_aplicativo.dart';
import 'package:bichu/dispositivo/avisos.dart';
import 'package:bichu/dispositivo/avisos_recebidos.dart';
import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/dispositivo/oportunidades_de_aviso.dart';
import 'package:bichu/dispositivo/credencial_do_aparelho.dart';
import 'package:bichu/dispositivo/passkey_neste_aparelho.dart';
import 'package:bichu/dispositivo/leitor_de_qr.dart';
import 'package:bichu/api/fila_offline.dart';
import 'package:bichu/api/fotos_pendentes.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/api/modelos.dart';
import 'package:bichu/intencao/deposito_de_intencao.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/sessao/cidade_escolhida.dart';
import 'package:bichu/sessao/deposito_de_sessao.dart';
import 'package:bichu/sessao/registro_do_aviso_de_cadastro.dart';
import 'package:bichu/telas/escanear/tela_leitor_de_qr.dart';
import 'package:bichu/telas/perfil/meus_pets.dart';
import 'package:bichu/telas/pet/rascunho_de_pet.dart';
import 'package:flutter/gestures.dart' show kTouchSlop;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const String urlBaseDeTeste = 'http://localhost:3000';

/// Um rascunho com o passo 1 completo, pronto para a F1.4.
///
/// Mora aqui, e nao em cada arquivo, porque mais de um teste precisa chegar a
/// tela da foto e a rota recusa `extra` nulo caindo em F1.3 -- um caso que
/// esquecesse o rascunho reprovaria pelo motivo errado.
RascunhoDePet rascunhoParaFoto({String nome = 'Nina'}) {
  return RascunhoDePet()
    ..nome = nome
    ..especie = Especie.cao
    ..porte = Porte.medio;
}

/// O piso critico: 64 dp de altura **e** largura (design system 6.5, UX 15.1).
///
/// Mede os dois porque o documento manda "64 dp de altura e largura total", e
/// um botao de 300 x 40 passaria numa verificacao que so olhasse area.
const double pisoCritico = 64;

/// O piso generico do produto.
const double pisoMinimo = 48;

/// Uma camera que responde o que o caso pedir, nos quatro estados.
///
/// Existe porque permissao no aparelho e dialogo, e nao configuracao: os tres
/// estados de recusa levam a telas diferentes, e o terceiro (negada
/// permanentemente) e justamente o que ninguem lembra de exercitar a mao.
class CameraDeTeste implements CameraEGaleria {
  CameraDeTeste(
    this.estado, {
    this.depoisDePedir,
    this.foto,
    this.bytes,
    this.arquivoSumiu = false,
  });

  EstadoDaPermissao estado;

  /// O que `pedirCamera` devolve. Nulo mantem [estado].
  final EstadoDaPermissao? depoisDePedir;

  final FotoLocal? foto;

  /// Os bytes que [bytesDaFoto] devolve. Nulo devolve um conteudo curto e
  /// reconhecivel, para o caso poder procurar por ele no corpo da requisicao
  /// que saiu.
  final List<int>? bytes;

  /// O arquivo sumiu do aparelho entre a escolha e o envio. Acontece de
  /// verdade: o sistema limpa o diretorio temporario da camera quando falta
  /// espaco, e nenhum caso exercitava isso.
  final bool arquivoSumiu;

  /// Quantas vezes o app leu os bytes do arquivo. Zero prova que nada tentou
  /// enviar.
  int vezesQueLeuOsBytes = 0;

  bool abriuAjustes = false;

  /// **O contador que sustenta a isca do dialogo do sistema** (BICHUS-54).
  ///
  /// No iOS o pedido de camera e mostrado **uma unica vez**: negado, so pelos
  /// Ajustes. Um `pedirCamera()` na montagem da tela gasta essa chance sem a
  /// pessoa ter tocado em nada, e nenhuma verificacao de texto ou de layout
  /// enxerga isso. So um duble que CONTA.
  int vezesQuePediu = 0;

  int vezesQueConsultouEstado = 0;

  @override
  Future<EstadoDaPermissao> estadoDaCamera() async {
    vezesQueConsultouEstado += 1;
    return estado;
  }

  @override
  Future<EstadoDaPermissao> pedirCamera() async {
    vezesQuePediu += 1;
    estado = depoisDePedir ?? estado;
    return estado;
  }

  @override
  Future<void> abrirAjustesDoSistema() async => abriuAjustes = true;

  @override
  Future<FotoLocal?> tirarFoto() async => foto;

  @override
  Future<FotoLocal?> escolherDaGaleria() async => foto;

  @override
  Future<List<FotoLocal>> escolherVariasDaGaleria({required int limite}) async {
    final unica = await escolherDaGaleria();
    return unica == null ? const <FotoLocal>[] : <FotoLocal>[unica];
  }

  @override
  Future<Uint8List> bytesDaFoto(FotoLocal foto) async {
    vezesQueLeuOsBytes += 1;
    if (arquivoSumiu) {
      throw const FileSystemException('o arquivo sumiu do aparelho');
    }
    return Uint8List.fromList(bytes ?? bytesDeFotoDeTeste);
  }

  /// O recorte que a tela pediu, ou nulo se nenhuma tela pediu nenhum.
  ///
  /// **E este campo que sustenta a isca do recorte** (cliente, 29/10/2026):
  /// afirmar que a posicao escolhida e a que sai no envio e afirmar que estes
  /// quatro inteiros chegaram aqui. Medir a imagem resultante exigiria disco
  /// de aparelho, que o teste de widget nao tem -- e e a mesma razao pela qual
  /// `bytesDaFoto` mora na porta.
  RecorteDaFoto? recorteQuePediram;

  /// Quantas vezes o app pediu um recorte. Zero prova que nenhuma tela
  /// recortou nada por conta propria.
  int vezesQueRecortou = 0;

  /// A foto que [recortarFoto] devolve. Nulo devolve a que entrou com o
  /// caminho marcado, para o caso poder distinguir a recortada da escolhida.
  FotoLocal? fotoRecortada;

  /// O recorte falhou -- o formato nao tem decodificador neste sistema.
  /// [recortarFoto] devolve nulo, e quem chama tem de seguir com a original.
  bool naoConsegueRecortar = false;

  @override
  Future<FotoLocal?> recortarFoto(FotoLocal foto, RecorteDaFoto recorte) async {
    vezesQueRecortou += 1;
    recorteQuePediram = recorte;
    if (naoConsegueRecortar) return null;
    return fotoRecortada ??
        FotoLocal(
          caminho: '${foto.caminho}.recortada.jpg',
          tipoDeConteudo: 'image/jpeg',
          tamanhoEmBytes: foto.tamanhoEmBytes,
        );
  }
}

/// Um conteudo de foto curto e **reconhecivel dentro do corpo que saiu**.
///
/// Nao e uma imagem de verdade e nao precisa ser: o que os casos medem e se
/// estes bytes chegaram ao armazenamento, e um PNG valido nao tornaria a
/// pergunta mais forte -- so mais dificil de procurar.
final List<int> bytesDeFotoDeTeste =
    utf8.encode('bytes-da-foto-de-nina-22-09');

/// Uma [FotoLocal] escolhida, como a porta a devolveria.
const FotoLocal fotoEscolhidaDeTeste = FotoLocal(
  caminho: '/tmp/nina.jpg',
  tipoDeConteudo: 'image/jpeg',
  tamanhoEmBytes: 27,
);

/// Um leitor de QR que le o que o caso mandar (BICHUS-54).
///
/// **Ele nao finge ser camera, e nao precisa.** Camera nao se verifica em
/// teste de widget; o que se verifica e que a tela reage certo a cada
/// desfecho, e que ela **pendura uma superficie de leitura viva** embaixo da
/// moldura em vez de desenhar a moldura sozinha.
///
/// [embarcado] falso devolve o visor de [LeitorDeQrNaoEmbarcado], que
/// **estoura**. Isso e proposital: quem chama `visor()` confere `embarcado`
/// antes, e um caso que esqueca a conferencia reprova alto em vez de montar
/// uma caixa vazia no lugar do visor.
class LeitorDeQrDeTeste implements LeitorDeQr {
  LeitorDeQrDeTeste({this.embarcado = true});

  @override
  final bool embarcado;

  /// Quantas vezes a tela pediu o visor. Zero num estado que desenha moldura
  /// significa moldura sem camera atras.
  int vezesQuePediuOVisor = 0;

  ValueChanged<LeituraDeQr>? _aoLer;

  /// O `ativo` que a tela pediu, a cada vez que ele TROCOU -- o primeiro
  /// pedido incluido (12/12/2026).
  ///
  /// `[true]` e o visor aberto e nunca coberto. `[true, false]` e a tela
  /// mandando parar a camera; `[true, false, true]`, mandando retomar. E o que
  /// a porta de verdade recebe: quem liga e desliga a camera e
  /// `VisorAoVivo`, e a regra dele e medida em
  /// `test/dispositivo/visor_ao_vivo_test.dart`.
  final List<bool> pedidosDeAtivo = <bool>[];

  /// Quantas vezes a tela mandou PARAR a camera (de ativo para inativo).
  int get vezesQueMandouParar {
    var vezes = 0;
    for (var i = 1; i < pedidosDeAtivo.length; i++) {
      if (pedidosDeAtivo[i - 1] && !pedidosDeAtivo[i]) vezes += 1;
    }
    return vezes;
  }

  /// Quantas vezes a tela mandou RETOMAR (de inativo para ativo).
  int get vezesQueMandouRetomar {
    var vezes = 0;
    for (var i = 1; i < pedidosDeAtivo.length; i++) {
      if (!pedidosDeAtivo[i - 1] && pedidosDeAtivo[i]) vezes += 1;
    }
    return vezes;
  }

  @override
  Widget visor({
    required ValueChanged<LeituraDeQr> aoLer,
    required bool ativo,
  }) {
    if (!embarcado) {
      return const LeitorDeQrNaoEmbarcado().visor(aoLer: aoLer, ativo: ativo);
    }
    vezesQuePediuOVisor += 1;
    _aoLer = aoLer;
    if (pedidosDeAtivo.isEmpty || pedidosDeAtivo.last != ativo) {
      pedidosDeAtivo.add(ativo);
    }
    // Cinza de camera apagada, e **nao** preto: o preto de borda a borda e o
    // vocabulario de visor que a BICHUS-220 tirou da tela, e o duble nao pode
    // ser quem o devolve por baixo. O escurecimento que da contraste a moldura
    // e desenhado pela TELA, e e la que ele precisa ser medido.
    return const SuperficieDeLeituraAoVivo(
      embarcado: true,
      child: ColoredBox(color: Color(0xFF3C4043)),
    );
  }

  /// Entrega um simbolo a tela, como a camera faria.
  void ler(String conteudo) {
    final aoLer = _aoLer;
    if (aoLer == null) {
      fail(
        'REPROVA: o caso mandou o leitor ler, e a tela nunca pediu o visor. '
        'Nao ha camera na arvore, entao nao ha o que ler.',
      );
    }
    aoLer(LeituraDeQr(conteudo));
  }
}

/// Avisos que respondem o que o caso pedir, nos quatro estados.
///
/// Existe pelo mesmo motivo da [CameraDeTeste], com um agravante: o dialogo de
/// notificacao do iOS e mostrado **uma unica vez**, entao o estado que mais
/// importa aqui e `naoPedida` -- e a unica forma de verificar que o app nao
/// gasta essa chance sozinho e um duble que CONTA quantas vezes foi pedido.
class AvisosDeTeste implements Avisos {
  AvisosDeTeste(
    this.estadoAtual, {
    this.plataforma = PlataformaDeAviso.android,
    this.depoisDePedir,
    this.tokenDoAparelho = 'token-fcm-descartavel',
  });

  /// Sem plataforma o app nao tem push: e o estado de um build em que o
  /// Firebase nao inicializou.
  @override
  final PlataformaDeAviso? plataforma;

  PermissaoDeAviso estadoAtual;

  /// O que `pedir` devolve. Nulo mantem [estadoAtual].
  final PermissaoDeAviso? depoisDePedir;

  final String tokenDoAparelho;

  /// **O contador que sustenta a isca.** Se ele passar de zero num caso em que
  /// a pessoa nao pediu, o app queimou a chance unica do sistema.
  int vezesQuePediu = 0;

  /// Zero aqui prova que o arranque do app nao encosta na permissao.
  int vezesQueConsultouEstado = 0;

  @override
  Future<PermissaoDeAviso> estado() async {
    vezesQueConsultouEstado += 1;
    return estadoAtual;
  }

  @override
  Future<PermissaoDeAviso> pedir() async {
    vezesQuePediu += 1;
    estadoAtual = depoisDePedir ?? estadoAtual;
    return estadoAtual;
  }

  @override
  Future<String?> token() async =>
      estadoAtual == PermissaoDeAviso.concedida ? tokenDoAparelho : null;

  /// **O contador da outra isca.** Quem negou tem UM caminho de volta, e ele e
  /// este: se ele nunca for chamado, `Ligar nos ajustes` e um rotulo.
  int vezesQueAbriuAjustes = 0;

  @override
  Future<void> abrirAjustesDoSistema() async => vezesQueAbriuAjustes += 1;

  /// Simula a pessoa mexendo na chave PELOS AJUSTES, com o app em segundo
  /// plano. Nao passa por `pedir()` de proposito: o dialogo do sistema nao
  /// abre de novo, e e exatamente por isso que este caminho existe.
  void mudarPelosAjustes(PermissaoDeAviso novo) => estadoAtual = novo;
}

/// Uma localizacao que responde o que o caso pedir.
///
/// Existe pelo mesmo motivo da [CameraDeTeste] e da [AvisosDeTeste], com um
/// agravante proprio: dos cinco motivos de nao haver ponto, **quatro** so
/// acontecem em aparelho de verdade -- recusa, recusa definitiva, servico
/// desligado e GPS que nao fixa. Nenhum deles se verifica em simulador, e o
/// criterio 5 da BICHUS-23 ("o fluxo inteiro funciona") vale exatamente sobre
/// eles. Sem este duble, os quatro ficariam sustentados por uma frase.
///
/// Os contadores existem para a isca: [vezesQuePediu] passando de zero num
/// caso em que a pessoa nao autorizou na antessala significa que o app abriu o
/// dialogo do sistema sozinho -- e no iOS esse dialogo nao volta.
class LocalizacaoDeTeste implements Localizacao {
  LocalizacaoDeTeste(
    this.estadoAtual, {
    this.depoisDePedir,
    this.resultado,
    this.resultadoDaCidade,
    this.servico = true,
  });

  PermissaoDeLocalizacao estadoAtual;

  /// O que `pedir` devolve. Nulo mantem [estadoAtual].
  final PermissaoDeLocalizacao? depoisDePedir;

  /// O que `pontoAproximado` devolve. Nulo deixa a porta decidir pelo estado,
  /// que e o que a implementacao de verdade faz.
  final ResultadoDaCaptura? resultado;

  /// O que `cidadeAproximada` devolve.
  ///
  /// **Nulo NAO e "sem cidade": e "decida pelo estado"**, como o `resultado`
  /// acima. Os oito motivos de [MotivoDeNaoTerCidade] sao passados por este
  /// campo, um por caso -- e e assim que os cinco caminhos de reserva da
  /// pagina de pets sao exercitados sem aparelho.
  final ResultadoDaCidade? resultadoDaCidade;

  bool servico;

  int vezesQuePediu = 0;
  int vezesQueMediu = 0;

  /// **Quantas vezes a resolucao de cidade foi chamada.**
  ///
  /// Existe para ser MEDIDO: "quantas resolucoes por abertura da tela" e a
  /// pergunta que decide se o teto de uso da plataforma e gasto a esmo, e sem
  /// este contador ela seria respondida por leitura de codigo.
  int vezesQueResolveu = 0;
  bool abriuAjustes = false;

  @override
  Future<PermissaoDeLocalizacao> estado() async => estadoAtual;

  @override
  Future<PermissaoDeLocalizacao> pedir() async {
    vezesQuePediu += 1;
    estadoAtual = depoisDePedir ?? estadoAtual;
    return estadoAtual;
  }

  @override
  Future<void> abrirAjustesDoSistema() async => abriuAjustes = true;

  @override
  Future<bool> servicoLigado() async => servico;

  @override
  Future<ResultadoDaCaptura> pontoAproximado({required Duration prazo}) async {
    vezesQueMediu += 1;
    if (resultado != null) return resultado!;
    return switch (estadoAtual) {
      PermissaoDeLocalizacao.concedida => servico
          ? const CapturaComPonto(
              PontoCapturado(
                lat: -23.5505,
                lon: -46.6333,
                precisaoEmMetros: 240,
                origem: OrigemDoPonto.deviceGps,
              ),
            )
          : const CapturaSemPonto(MotivoDeNaoTerPonto.servicoDesligado),
      PermissaoDeLocalizacao.negada ||
      PermissaoDeLocalizacao.naoPedida =>
        const CapturaSemPonto(MotivoDeNaoTerPonto.permissaoNegada),
      PermissaoDeLocalizacao.negadaPermanentemente => const CapturaSemPonto(
          MotivoDeNaoTerPonto.permissaoNegadaPermanentemente,
        ),
      PermissaoDeLocalizacao.indisponivel =>
        const CapturaSemPonto(MotivoDeNaoTerPonto.indisponivel),
    };
  }

  @override
  Future<ResultadoDaCidade> cidadeAproximada({required Duration prazo}) async {
    vezesQueResolveu += 1;
    final pedido = resultadoDaCidade;
    if (pedido != null) return pedido;
    // Sem resultado pedido, decide pelo estado -- o mesmo criterio de
    // `pontoAproximado`. Concedida e servico ligado resolve `Sao Paulo`, que e
    // a cidade do ponto que o dublê devolve.
    return switch (estadoAtual) {
      PermissaoDeLocalizacao.concedida => servico
          ? CidadeResolvida('Sao Paulo')
          : const CidadeNaoResolvida(MotivoDeNaoTerCidade.servicoDesligado),
      PermissaoDeLocalizacao.negada ||
      PermissaoDeLocalizacao.naoPedida =>
        const CidadeNaoResolvida(MotivoDeNaoTerCidade.permissaoNegada),
      PermissaoDeLocalizacao.negadaPermanentemente => const CidadeNaoResolvida(
          MotivoDeNaoTerCidade.permissaoNegadaPermanentemente,
        ),
      PermissaoDeLocalizacao.indisponivel =>
        const CidadeNaoResolvida(MotivoDeNaoTerCidade.indisponivel),
    };
  }
}

/// Uma resposta `application/problem+json` do contrato.
///
/// O `title` e **deliberadamente enganoso** onde faz diferenca: se alguma tela
/// passar a decidir pelo texto do servidor em vez do `type`, o caso reprova.
http.Response problema(String slug, int status, {Map<String, dynamic>? extra}) {
  return http.Response(
    jsonEncode(<String, dynamic>{
      'type': 'https://api.bichu.app/problems/$slug',
      'title': 'Nao foi possivel concluir',
      'status': status,
      ...?extra,
    }),
    status,
    headers: <String, String>{
      'content-type': 'application/problem+json; charset=utf-8',
    },
  );
}

http.Response json200(Map<String, dynamic> corpo, {int status = 200}) {
  return http.Response(
    jsonEncode(corpo),
    status,
    headers: <String, String>{'content-type': 'application/json; charset=utf-8'},
  );
}

/// A lista fechada de `GET /v1/public/reference-data`, no formato do contrato.
Map<String, dynamic> referenciaDeTeste() {
  return <String, dynamic>{
    'version': '2026-09-17',
    'species': <Map<String, dynamic>>[
      <String, dynamic>{'code': 'dog', 'label': 'Cachorro'},
    ],
    'breeds': <Map<String, dynamic>>[
      // Vira-lata **esta na lista**, e a ajuda do campo promete isso.
      <String, dynamic>{
        'code': 'srd',
        'label': 'Vira-lata (SRD)',
        'species': 'dog',
      },
      <String, dynamic>{
        'code': 'shih_tzu',
        'label': 'Shih Tzu',
        'species': 'dog',
      },
    ],
    'colors': <Map<String, dynamic>>[
      <String, dynamic>{'code': 'caramelo', 'label': 'Caramelo'},
      <String, dynamic>{'code': 'preto', 'label': 'Preto'},
    ],
    'sizes': <Map<String, dynamic>>[
      <String, dynamic>{'code': 'M', 'label': 'Médio'},
    ],
  };
}

/// A fila offline **em memoria**, com o conteudo a vista.
///
/// Existe pelo mesmo motivo do `DepositoDeIntencaoEmMemoria`: o
/// `DepositoEmArquivo` chama `getApplicationDocumentsDirectory()`, que e um
/// canal de plataforma que nao existe em teste de widget -- sem esta injecao
/// qualquer caso que enfileire trava num `Future` que nunca resolve.
///
/// O conteudo fica **publico e cru**, e nao atras de um `FilaOffline`: os
/// casos desta entrega precisam conferir o que foi gravado no disco (a chave
/// de idempotencia, o corpo) e precisam conferir que o logout esvaziou o
/// arquivo, e nao so a lista em memoria de uma instancia.
class DepositoDaFilaEmMemoria implements DepositoDaFila {
  String? conteudo;

  /// Quantas vezes o app mandou gravar. Zero prova que nada enfileirou.
  int gravacoes = 0;

  @override
  Future<String?> ler() async => conteudo;

  @override
  Future<void> gravar(String texto) async {
    gravacoes += 1;
    conteudo = texto;
  }

  /// As acoes gravadas, decodificadas.
  List<Map<String, dynamic>> get acoes {
    final bruto = conteudo;
    if (bruto == null || bruto.isEmpty) return const <Map<String, dynamic>>[];
    return (jsonDecode(bruto) as List<dynamic>)
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList(growable: false);
  }
}

/// O registro de fotos pendentes **em memoria, com o conteudo a vista**.
///
/// Existe pelo mesmo motivo do [DepositoDaFilaEmMemoria]: o deposito de
/// verdade chama `getApplicationDocumentsDirectory()`, canal de plataforma que
/// nao existe em teste de widget -- sem esta injecao qualquer caso em que a
/// foto nao suba trava num `Future` que nunca resolve.
///
/// O conteudo fica publico e cru porque os casos precisam conferir o que foi
/// gravado NO DISCO, e nao a lista em memoria de uma instancia: e essa a
/// diferenca entre um logout que limpou e um logout que pareceu limpar.
class DepositoDeFotosEmMemoria implements DepositoDeFotosPendentes {
  String? conteudo;

  /// Quantas vezes o app mandou gravar. Zero prova que nada foi lembrado.
  int gravacoes = 0;

  @override
  Future<String?> ler() async => conteudo;

  @override
  Future<void> gravar(String texto) async {
    gravacoes += 1;
    conteudo = texto;
  }

  /// As fotos gravadas, decodificadas.
  List<Map<String, dynamic>> get fotos {
    final bruto = conteudo;
    if (bruto == null || bruto.isEmpty) return const <Map<String, dynamic>>[];
    return (jsonDecode(bruto) as List<dynamic>)
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList(growable: false);
  }
}

/// Uma sessao ja aberta no deposito, como a de quem abre o app logado.
///
/// O `id` entra porque o cache de `Meus pets` e trancado por dono: dois casos
/// que usem contas diferentes precisam de ids diferentes, senao um deles
/// passaria lendo o que o outro guardou.
DepositoEmMemoria depositoLogado({
  String id = 'u-1',
  String email = 'marina@exemplo.com.br',
  bool emailVerificado = true,
  /// `Me.email_deliverable`: falso apos devolucao definitiva do provedor
  /// (BICHUS-75, criterios 6 e 9).
  bool emailEntregavel = true,
  /// `Me.pending_email`: ha uma troca de endereco em curso (criterio 10).
  String? emailPendente,
  /// `Me.pending_profile_fields`.
  List<PendenciaDeCadastro> pendencias = const <PendenciaDeCadastro>[],
  /// A regiao cadastrada pelo tutor (`Me.reference_area`, BICHUS-92). E ela
  /// que preenche o bairro em F3.1 sem geocodificar nada (criterio 2 da
  /// BICHUS-21); nula, o campo abre vazio e com o foco dentro dele.
  RegiaoDeReferencia? regiaoDeReferencia,
  /// `Me.display_name`. **Nulo e o estado normal e e o padrao**: 2 das 7
  /// contas de homologacao nao tem nome, e o avatar da barra cai no glifo de
  /// pessoa quando ele falta. Quem mede a INICIAL passa um nome.
  String? nome,
  /// `Me.handle`. **Preenchido por padrao** desde 18/12/2026: o apelido e
  /// obrigatorio, e a conta sem ele so ve `TelaEscolherApelido`. Quem mede essa
  /// tela passa `apelido: null`.
  String? apelido = 'marina-teste',
  /// `Me.photo.url`: a foto que a propria pessoa cadastrou.
  ///
  /// **Nulo e o padrao**, e o avatar da barra cai na inicial (ou no glifo). Ela
  /// viaja em `SessionResponse.user`, entao ela esta na sessao desde o login --
  /// e e por isso que ela entra AQUI, no deposito, e nao numa resposta de rede.
  String? fotoUrl,
}) {
  final deposito = DepositoEmMemoria()
    ..gravar(
      Sessao(
        accessToken: 'token-de-teste',
        refreshToken: 'refresh-de-teste',
        expiraEm: DateTime.now().add(const Duration(hours: 1)),
        usuario: Usuario(
          id: id,
          email: email,
          emailVerificado: emailVerificado,
          // O SELO. A `Usuario` de teste espelha o e-mail aqui porque e o que
          // toda conta real faz hoje: nada no servidor grava
          // `phone_verified_at`. Quem precisa separar os dois e
          // `foto_do_usuario_e_selo_test.dart`, e ele monta a resposta crua.
          canalConfirmado: emailVerificado,
          emailEntregavel: emailEntregavel,
          emailPendente: emailPendente,
          pendencias: pendencias,
          podeAbrirCaso: true,
          regiaoDeReferencia: regiaoDeReferencia,
          nome: nome,
          fotoUrl: fotoUrl,
          apelido: apelido,
        ),
      ),
    );
  return deposito;
}

/// A SONDA DE CONEXAO RESPONDIDA, para TODO caso que monta o app aqui.
///
/// **Por que ela nao passa pelo `rede` do caso.** Desde 26/10/2026
/// `PortaoDeVersao` pergunta `GET /health` na abertura quando a pergunta de
/// versao nao sai -- e em teste de widget ela nunca sai, porque
/// `AppConfig.carregar(apiBaseUrlDeTeste: ...)` deixa `APP_VERSION` ausente.
/// Sem esta intercepcao, os casos cujo `rede` LANCA para qualquer rota (sao
/// 21 arquivos) passariam a abrir no recado de "sem internet", e o app que
/// eles querem medir nao estaria na arvore. Eles reprovariam por uma tela que
/// nao e o assunto deles.
///
/// **E ela nao esconde o mecanismo**: quem mede o recado de abertura e
/// `test/abertura/abertura_sem_internet_test.dart`, que monta `BichuApp`
/// direto e NAO passa por aqui -- entao a fiacao de producao (`app.dart`
/// passando a sonda) continua coberta por isca.
Future<http.Response> Function(http.Request) _comSondaDeConexao(
  Future<http.Response> Function(http.Request) rede,
) {
  return (http.Request requisicao) async {
    if (requisicao.url.path.endsWith('/health')) {
      return http.Response(
        jsonEncode(<String, dynamic>{
          'status': 'ok',
          'version': '0.0.0-teste',
          'build': <String, String>{
            'artifact': '0000000000000000',
            'commit': '0000000',
          },
        }),
        200,
        headers: const <String, String>{'content-type': 'application/json'},
      );
    }
    return rede(requisicao);
  };
}

/// Monta o app com a rede e a camera que o caso pedir.
Future<DepositoDeIntencaoEmMemoria> abrirOApp(
  WidgetTester tester, {
  required Future<http.Response> Function(http.Request) rede,
  CameraEGaleria? camera,
  LeitorDeQr? leitorDeQr,
  /// A folha de credencial do sistema (passkey, BICHUS-301).
  ///
  /// O padrao e [SemPasskeyNesteBuild], e e o padrao CERTO para a suite: o
  /// pacote `passkeys` fala por canal de plataforma, e canal de plataforma em
  /// teste de widget estoura `MissingPluginException` **dentro de um
  /// `Future`** -- o formato de falha que nao aponta para a causa, o mesmo
  /// motivo escrito no parametro da localizacao.
  ///
  /// `SemPasskeyNesteBuild` leva toda tela ao caminho de quem NAO tem passkey,
  /// que e o estado de quase todo mundo e o que a maioria dos casos quer medir:
  /// a tela de entrar tentando a passkey ao abrir, nao achando nenhuma, e nao
  /// atrapalhando a senha. Quem precisa do outro caminho passa o seu.
  CredencialDoAparelho? credencialDoAparelho,
  /// Onde mora a marca de "ha credencial digital neste aparelho"
  /// (28/10/2026).
  ///
  /// **O padrao e um deposito VAZIO, e e o padrao certo**: sem marca, a tela de
  /// entrar nao pede desafio nenhum ao abrir -- que e o estado de quase todo
  /// mundo e o que a maioria dos casos quer medir. Quem precisa do outro
  /// caminho passa um `DepositoDePasskeyEmMemoria` ja marcado.
  ///
  /// O padrao NAO pode ser `DepositoDePasskeyEmArquivo`:
  /// `getApplicationDocumentsDirectory` e canal de plataforma e travaria num
  /// `Future` que nunca resolve.
  DepositoDePasskeyNoAparelho? depositoDePasskeyNoAparelho,
  Avisos? avisos,
  /// A porta das mensagens de push. **O unico jeito de um caso exercitar os
  /// tres estados**: nao ha como pedir ao Flutter que mate o processo e o
  /// reabra por um toque em notificacao.
  ///
  /// O padrao e a porta nao embarcada, pelo motivo do proprio tipo: sem canal
  /// de plataforma, `onMessage` devolve stream que nunca emite nem fecha, e
  /// `getInitialMessage()` um `Future` que nunca resolve -- o `await` do
  /// arranque penduraria a suite inteira, sem mensagem.
  MensagensDePush? mensagensDePush,
  Localizacao? localizacao,
  DepositoDeIntencaoEmMemoria? envelope,
  DepositoDeSessao? deposito,
  CacheDeMeusPets? cacheDeMeusPets,
  /// A fila offline. Em memoria sempre, pelo motivo do proprio tipo.
  DepositoDaFilaEmMemoria? depositoDaFila,
  /// O registro de fotos pendentes. Em memoria sempre, pelo motivo do tipo.
  DepositoDeFotosEmMemoria? depositoDeFotos,
  /// O registro das duas oportunidades de aviso (BICHUS-24).
  ///
  /// Entra por aqui pelos dois motivos do envelope de intencao e mais um: o
  /// padrao do app e um arquivo, e `getApplicationDocumentsDirectory()` e um
  /// canal de plataforma que trava o `pumpAndSettle` para sempre, sem
  /// mensagem. O motivo a mais e que **um caso precisa montar o app com uma
  /// oportunidade JA gasta** -- o estado de quem cadastrou um pet ontem --, e
  /// isso nao se produz passando pelo fluxo duas vezes, porque cada
  /// `pumpWidget` e um app novo, com disco novo.
  DepositoDeOportunidadesEmMemoria? oportunidades,
  /// O registro de dispensas do aviso persistente (BICHUS-75).
  ///
  /// Entra por aqui pelos mesmos motivos do registro de oportunidades, e por
  /// um terceiro: os casos do criterio 4 precisam montar o app com uma
  /// dispensa JA gravada -- o estado de quem tocou em `Agora nao` ontem --, e
  /// isso nao se produz passando pelo fluxo, porque cada `pumpWidget` e um app
  /// novo com disco novo.
  DepositoDoAvisoEmMemoria? depositoDoAviso,
  /// O relogio do ciclo de 7 dias. Sem ele, o criterio 4 so seria observavel
  /// deixando a suite rodando por treze dias.
  DateTime Function()? agora,
  /// A escala de fonte do sistema. `null` usa a do ambiente (1,0).
  ///
  /// Entra por aqui, e nao por um `pumpWidget` proprio no caso, porque o
  /// `BichuApp` aplica um `clamp` de 1 a 2 no proprio `builder`: um caso que
  /// montasse a arvore sozinho estaria exercitando outra coisa que nao o app.
  double? escala,
  /// Onde a ultima cidade escolhida na listagem de perdidos e guardada.
  ///
  /// O padrao do app e `DepositoDaCidadeEmArquivo`, que chama
  /// `getApplicationDocumentsDirectory()` -- o mesmo canal de plataforma do
  /// deposito de intencao, e com o mesmo efeito: ele **trava o `pumpAndSettle`
  /// para sempre, sem mensagem**. Por isso o padrao daqui e EM MEMORIA, e nao
  /// o do app: sem esta injecao, todo caso que passa pela aba `Pets` -- que e
  /// uma das cinco secoes -- trava.
  ///
  /// Quem precisa de uma cidade JA guardada, ou de um deposito que ESTOURA
  /// (`DepositoDaCidadeQueFalha`, o aparelho com armazenamento bloqueado),
  /// passa o seu: nenhum dos dois estados se produz passando pelo fluxo.
  DepositoDaCidade? depositoDaCidade,
  /// O caminho do numero no ICONE DO APLICATIVO (20/10/2026).
  ///
  /// O padrao do app e [DistintivoInerte], que recebe o numero e nao pinta
  /// nada -- e esse e o valor de producao hoje, nao um dublê. Quem passa o seu
  /// e o portao que precisa VER o caminho ser exercido: sem injecao, "o
  /// caminho existe" so poderia ser afirmado lendo o codigo.
  DistintivoDoAplicativo? distintivoDoApp,
  /// O CACHE DE IMAGEM EM DISCO (BICHUS-296). **Nulo por padrao, de proposito.**
  ///
  /// Entra por aqui pelo mesmo motivo do cofre do QR -- o caso do logout
  /// precisa OLHAR dentro dele depois de a sessao cair -- e o padrao e nulo
  /// pelo motivo de todos os vizinhos desta lista: o do app resolve a pasta
  /// por `getApplicationCacheDirectory()`, canal de plataforma que trava o
  /// `pumpAndSettle` para sempre, sem mensagem.
  ///
  /// **Com nulo nenhum caso desta suite toca o disco por causa de imagem.**
  ///
  /// Isso mantinha o portao do QR da plaquinha (`qr_na_tela_test.dart`, "a
  /// imagem nao encosta no disco do app") medindo o que ele sempre mediu.
  /// **AQUELE ARQUIVO MORREU EM 16/12/2026**, com a imagem que ele media: a
  /// plaquinha virou NFC e o app nao busca mais o PNG. A garantia de que o nulo
  /// mantem esta suite longe do disco NAO depende dele -- ela e medida em
  /// `cache_de_imagens_na_tela_test.dart`, no caso `sem cache no escopo, nada
  /// muda em relacao a antes`, e o `opt-in` do cache continua valendo para TODA
  /// imagem com credencial.
  CacheDeImagensNoAparelho? cacheDeImagens,
  /// A MEDICAO do app. Nulo cai na inerte, que e o padrao do `BichuApp`.
  ///
  /// Entra por aqui para o caso que precisa VER o que a arvore montada mandou
  /// medir -- o nome de tela de um erro exibido, por exemplo -- sem montar o
  /// Firebase (`test/analytics/nome_da_tela_atual_test.dart`).
  Analitica? analitica,
}) async {
  AppConfig.limparParaTeste();
  // O envelope de intencao vai EM MEMORIA aqui, sempre.
  //
  // O padrao do app e `DepositoDeIntencaoEmArquivo`, que chama
  // `getApplicationDocumentsDirectory()` -- um canal de plataforma que nao
  // existe em teste de widget. Sem esta injecao, qualquer teste que faca a tela
  // GUARDAR uma intencao trava para sempre, sem mensagem: o `pumpAndSettle`
  // espera um Future que nunca resolve. Custou uma execucao travada para
  // descobrir, e o sintoma nao aponta para a causa.
  final envelopeEmUso = envelope ?? DepositoDeIntencaoEmMemoria();
  Widget comEscala(Widget app) {
    if (escala == null) return app;
    return MediaQuery(
      data: MediaQueryData(textScaler: TextScaler.linear(escala)),
      child: app,
    );
  }

  await tester.pumpWidget(
    comEscala(
      BichuApp(
        config: AppConfig.carregar(apiBaseUrlDeTeste: urlBaseDeTeste),
        deposito: deposito ?? DepositoEmMemoria(),
        depositoDeIntencao: envelopeEmUso,
        clienteHttp: MockClient(_comSondaDeConexao(rede)),
        cacheDeMeusPets: cacheDeMeusPets,
        depositoDaCidade: depositoDaCidade ?? DepositoDaCidadeEmMemoria(),
        cacheDeImagens: cacheDeImagens,
        analitica: analitica,
        depositoDaFila: depositoDaFila ?? DepositoDaFilaEmMemoria(),
        depositoDeFotos: depositoDeFotos ?? DepositoDeFotosEmMemoria(),
        camera: camera ?? const CameraNaoEmbarcada(),
        depositoDeOportunidades:
            oportunidades ?? DepositoDeOportunidadesEmMemoria(),
        depositoDoAvisoDeCadastro:
            depositoDoAviso ?? DepositoDoAvisoEmMemoria(),
        agora: agora,
        // O padrao e o build SEM leitor, pelo mesmo motivo do da camera: o
        // caso que nao fala de leitura nao deve ganhar uma camera de
        // surpresa. Quem precisa de uma passa [LeitorDeQrDeTeste].
        leitorDeQr: leitorDeQr ?? const LeitorDeQrNaoEmbarcado(),
        // O padrao e o mesmo do app quando o Firebase nao subiu: nenhum canal de
        // plataforma esta ligado em teste de widget, e um `FirebaseMessaging`
        // de verdade travaria a suite num `Future` que nunca resolve.
        mensagensDePush:
            mensagensDePush ?? const MensagensDePushNaoEmbarcadas(),
        avisos: avisos ?? const AvisosNaoEmbarcados(),
        // O padrao e a porta ausente, e nao uma concedida: `Geolocator` de
        // verdade estouraria `MissingPluginException` em teste de widget, e
        // a excecao cairia dentro de um `Future` -- o formato de falha que
        // nao aponta para a causa.
        localizacao: localizacao ?? const LocalizacaoNaoEmbarcada(),
        // O padrao e NULO, e `ContadoresDeNaoLido` cai no inerte: ver o doc do
        // parametro. Nenhum caso ganha um distintivo de icone de surpresa.
        distintivoDoApp: distintivoDoApp,
        // Ver o doc do parametro: o padrao e a porta que recusa, porque a de
        // verdade estouraria `MissingPluginException` dentro de um `Future`.
        credencialDoAparelho:
            credencialDoAparelho ?? const SemPasskeyNesteBuild(),
        // Ver o doc do parametro: VAZIO por padrao, e nunca o de arquivo.
        depositoDePasskeyNoAparelho:
            depositoDePasskeyNoAparelho ?? DepositoDePasskeyEmMemoria(),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return envelopeEmUso;
}

/// O `Escopo` do app montado.
///
/// Existe para os casos que precisam chamar o CONTROLADOR e nao o botao: os
/// quatro desfechos de `sair()` passam pelo controlador, e um deles -- o
/// refresh recusado -- nao passa por tela nenhuma. Um caso que so tocasse no
/// botao de sair mediria um dos quatro.
Escopo escopoDoApp(WidgetTester tester) {
  return Escopo.of(tester.element(find.byType(Scaffold).first));
}

/// As rotas que o `GoRouter` do app de fato registra.
///
/// Lidas do roteador montado, e nao de uma lista escrita a mao: uma lista a
/// mao seria a segunda fonte da verdade, e continuaria dizendo que a rota
/// existe no dia em que alguem a apagasse.
Set<String> rotasRegistradasDoApp(WidgetTester tester) {
  final roteador = GoRouter.of(tester.element(find.byType(Scaffold).first));
  final achadas = <String>{};
  void visitar(List<RouteBase> rotas) {
    for (final rota in rotas) {
      if (rota is GoRoute) achadas.add(rota.path);
      visitar(rota.routes);
      if (rota is StatefulShellRoute) {
        for (final ramo in rota.branches) {
          visitar(ramo.routes);
        }
      } else if (rota is ShellRouteBase) {
        visitar(rota.routes);
      }
    }
  }

  visitar(roteador.configuration.routes);
  return achadas;
}

/// Toca numa aba da barra inferior e espera a secao assentar.
///
/// **Existe por causa de 18/10/2026.** A aba de arranque deixou de ser `Pets` e
/// passou a ser `Rede`, por pedido do cliente (*"quando o usuário fizer o
/// login ou abrir o app, traga a pagina da rede como padrão"*). Todo caso cujo
/// assunto e uma porta de `Pets` -- o leitor de QR pela porta primaria (UX
/// 27.5.6), o cadastro de pet, a gaveta da secao -- herdava a aterrissagem e
/// parou de achar a porta.
///
/// **O caso passa a DIZER em voz alta para onde vai, e isso e o ponto.** Fazer
/// `abrirOApp` navegar sozinho para `Pets` esconderia a troca de padrao de
/// todos os casos de uma vez: a suite ficaria verde com o app abrindo em
/// qualquer aba, e o portao que mede a aba de arranque seria o unico a saber.
Future<void> abrirAAba(WidgetTester tester, String rotulo) async {
  await tester.tap(find.widgetWithText(NavigationDestination, rotulo));
  await tester.pumpAndSettle();
}

/// Abre a aba `Comunidade` da secao `Rede` -- o que era a secao `Perto`.
///
/// ## Por que ela existe, e por que num ponto so (19/10/2026)
///
/// A secao `Perto` deixou de existir por decisao do cliente: o conteudo dela
/// -- a lista do diretorio -- virou a aba `Comunidade` da `Rede`, e o nome da
/// secao reunida e `Rede` por MEDIDA (`Comunidade` pede 113,25 dp num slot de
/// barra de 64,00 e reprova nas tres larguras suportadas).
///
/// Chegar la deixou de ser UM toque na barra e passou a ser DOIS: o slot da
/// `Rede` e a aba. **Esta funcao existe para esse par morar num lugar so** --
/// ele aparece em cinco arquivos de teste, e cinco copias divergiriam na
/// proxima mudanca de navegacao.
Future<void> abrirAComunidade(WidgetTester tester) async {
  await tester.tap(find.widgetWithText(NavigationDestination, 'Rede'));
  await tester.pumpAndSettle();

  final aba = find.widgetWithText(Tab, 'Comunidade');
  if (aba.evaluate().isEmpty) {
    // **A `TabBar` MORA DENTRO DO CORPO ROLAVEL da secao**, e nao numa barra
    // fixa: ela e um dos `filhos` da `TelaDeAba`, que os entrega a um
    // `ListView`. Com a pagina rolada -- depois de um `Carregar mais`, por
    // exemplo -- ela nao tem `Element` nenhum, e `find` nao acha o que nao foi
    // construido. Medido: o caso da paginacao do diretorio reprovou com
    // *"Found 0 widgets with type Tab"* depois de rolar a lista.
    //
    // `find.byType(Scrollable).first` e o corpo da pagina: quando a `TabBar`
    // nao esta construida, a propria barra rolavel dela tambem nao esta, entao
    // nao ha ambiguidade -- e `.first` seria o corpo de qualquer jeito, porque
    // ele e o ancestral.
    await tester.scrollUntilVisible(
      aba,
      -200,
      scrollable: find.byType(Scrollable).first,
      maxScrolls: 60,
    );
    await tester.pumpAndSettle();
  }
  await tester.tap(aba);
  await tester.pumpAndSettle();
}

/// Navega pelo roteador de verdade, com o `extra` que a rota espera.
///
/// Pelo roteador, e nao montando a tela solta: o `extra` e parte do contrato
/// de navegacao destas telas (o rascunho do assistente nao viaja pela URL), e
/// um teste que pulasse o roteador nao pegaria a rota que esquece de
/// repassa-lo.
Future<void> irPara(
  WidgetTester tester,
  String rota, {
  Object? extra,
}) async {
  final contexto = tester.element(find.byType(Scaffold).first);
  GoRouter.of(contexto).push(rota, extra: extra);
  await tester.pumpAndSettle();
}

/// Rola ate o controle e toca nele.
///
/// As telas de cadastro sao longas de proposito (F1.3 tem sete controles e
/// F1.5 tem um bloco de ajuda de quatro paragrafos), e um `tap` num widget
/// abaixo da dobra nao acerta nada. Rolar antes e o que a pessoa faz.
Future<void> tocar(WidgetTester tester, Finder alvo) async {
  await tester.ensureVisible(alvo);
  await tester.pumpAndSettle();
  await desencostarDaBarraDeTopo(tester, alvo);
  await tester.tap(alvo);
  await tester.pumpAndSettle();
}

/// Rola o alvo para FORA dos 64 dp que a barra de topo FLUTUANTE cobre.
///
/// ## O defeito que isto existe para evitar, medido em 06/11/2026
///
/// `ensureVisible` traz o alvo para DENTRO da janela de rolagem, e com
/// frequencia o encosta na BORDA de cima dela (`dy = 0`, ou perto). Com uma
/// barra de `AppBar`, isso bastava: o `Scaffold` desconta a barra, e a janela
/// de rolagem COMECA abaixo dela.
///
/// `CascaDaPaginaInterna` nao e assim, e e de proposito -- ela e a casca que o
/// encontro da comunidade e a pagina do profissional usam, e desde 06/11/2026
/// a ficha do pet tambem. Nela a barra que volta com a rolagem e um
/// `Positioned(top: 0)` dentro de um `Stack`, FLUTUANDO sobre a lista: a janela
/// de rolagem comeca em `dy = 0` e os 64 dp de cima ficam sob a barra. Um alvo
/// encostado no topo existe, esta visivel para o `find`, **e nao recebe o
/// toque** -- o `tap` cai na barra. O sintoma e um aviso de
/// `derived an Offset (...) that would not hit test`, seguido de uma reprovacao
/// no passo SEGUINTE, por motivo que nao e o do caso.
///
/// ## Por que isto nao afrouxa nada
///
/// Nao e `warnIfMissed: false`, que silenciaria o aviso e deixaria o toque cair
/// na barra. Aqui o alvo e REALMENTE movido para onde o dedo o alcanca, que e o
/// que a pessoa faria -- e e o unico jeito de o `tap` medir o que o caso quer.
///
/// E ela e INOCUA onde nada cobre: sem `Scrollable` ancestral, sem alvo unico,
/// ou com o alvo ja abaixo de [BichuAlvoDeToque.critico], ela nao faz nada.
Future<void> desencostarDaBarraDeTopo(WidgetTester tester, Finder alvo) async {
  if (alvo.evaluate().length != 1) return;
  final rolagem = find.ancestor(of: alvo, matching: find.byType(Scrollable));
  if (rolagem.evaluate().isEmpty) return;

  final topo = tester.getTopLeft(alvo).dy;
  if (topo >= BichuAlvoDeToque.critico) return;

  // Arrastar para BAIXO move o conteudo para baixo (a lista volta), que e o
  // sentido que tira o alvo de sob a barra. A folga de `e2` evita parar
  // exatamente na borda da barra.
  final falta = BichuAlvoDeToque.critico - topo + BichuEspaco.e2;
  // **Arrasto menor que `kTouchSlop` e um TOQUE, e nao uma rolagem.** Medido
  // em 17/12/2026: numa tela de `AppBar` o `ensureVisible` deixa o alvo em
  // `dy = 63,99`, a `falta` sai em ~8 dp, e o "arrasto" vira um toque no
  // CENTRO da lista. Com o visual de 17/12/2026 o formulario ficou mais alto e
  // o centro de F3.5 caiu no seletor `Cor`, que abriu a folha e cobriu o resto
  // do caso. Abaixo do limiar a lista anda pela posicao, sem dedo nenhum.
  if (falta < kTouchSlop) {
    final posicao = tester.state<ScrollableState>(rolagem.first).position;
    posicao.jumpTo(
      (posicao.pixels - falta).clamp(
        posicao.minScrollExtent,
        posicao.maxScrollExtent,
      ),
    );
    await tester.pumpAndSettle();
    return;
  }
  await tester.drag(rolagem.first, Offset(0, falta));
  await tester.pumpAndSettle();
}

/// Escolhe o ESTADO no seletor de lista, pela sigla.
///
/// **Existe porque TRES campos de sigla de estado deixaram de ser digitados.**
/// `perdido/tela_onde_e_quando`, `rede/criar_encontro` e
/// `perto/sugerir_profissional` passaram a escolher na lista de 27 nesta
/// entrega, e os casos que preenchiam o formulario com
/// `enterText(campoDoRotulo('UF'), 'RJ')` ficaram procurando um campo de texto
/// que nao existe -- `Bad state: No element`, que nao diz nada sobre o que
/// mudou. Quatro arquivos de caso precisavam da mesma funcao; a quinta copia
/// divergiria, e a que divergiria seria a menos exercitada.
///
/// A forma e a que `captura_de_localizacao_test.dart` ja tinha medido em
/// 17/10/2026, e as tres armadilhas dela ficam escritas aqui porque as tres
/// erram CALADO:
///
/// 1. **o seletor se acha pelo ROTULO e se toca pelo `InkWell` dentro dele.**
///    O `estadoInicial` ("Escolher na lista") e o mesmo texto nos tres
///    seletores de uma tela que tenha mais de um;
/// 2. **a opcao e a do `ListTile` da folha, e nao qualquer texto igual.** Com
///    `São Paulo` digitado no campo `Cidade`, `find.text('São Paulo')` casa o
///    CAMPO tambem. O toque ia para o campo atras da folha, escorregava para a
///    lista e selecionava o estado que estivesse naquele ponto -- medido, saiu
///    `BA`;
/// 3. **a folha de 27 itens ROLA**, e `ListView` so constroi o que cabe:
///    `São Paulo` e o 25o e nasce fora da arvore.
Future<void> escolherEstadoNaLista(
  WidgetTester tester,
  String sigla, {
  /// O rotulo do seletor na tela. `Estado` nas tres telas desta entrega.
  String rotulo = 'Estado',

  /// QUAL lista rolar, para a tela empilhada sobre a casca de abas. Ver
  /// [rolarAte].
  Finder? scrollable,
}) async {
  // **De cima OU de baixo**, e nao `rolarAte` direto: os casos preenchem os
  // campos fora da ordem da tela, e o seletor de estado pode ter ficado ACIMA
  // da posicao atual. `scrollUntilVisible` com passo positivo roda ate o fim
  // da lista sem achar o que ficou para tras e estoura `Bad state: No
  // element` -- apontando para o lugar errado.
  await rolarAteDeCimaOuDeBaixo(
    tester,
    find.text(rotulo),
    scrollable: scrollable,
  );
  final seletor = find.ancestor(
    of: find.text(rotulo),
    matching: find.byType(SeletorDeLista),
  );
  await tocar(
    tester,
    find.descendant(of: seletor, matching: find.byType(InkWell)),
  );
  final opcao = find.descendant(
    of: find.byType(ListTile),
    matching: find.text(nomeDoEstado(sigla)),
  );
  if (opcao.evaluate().isEmpty) {
    await tester.scrollUntilVisible(
      opcao,
      120,
      scrollable: find
          .descendant(
            of: find.byType(BottomSheet),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    await tester.pumpAndSettle();
  }
  await tocar(tester, opcao);
}

/// Rola ate [alvo], venha ele de cima ou de baixo da posicao atual.
///
/// `scrollUntilVisible` so procura num sentido. Quem preenche um formulario
/// fora da ordem da tela -- e os casos de CEP fazem isso de proposito, porque
/// o CEP esta ACIMA dos campos que ele preenche -- precisa dos dois. Voltar ao
/// topo e procurar para baixo acerta nos dois casos, e e o que a pessoa faz.
Future<void> rolarAteDeCimaOuDeBaixo(
  WidgetTester tester,
  Finder alvo, {
  Finder? scrollable,
}) async {
  if (alvo.evaluate().isNotEmpty) {
    await tester.ensureVisible(alvo);
    await tester.pumpAndSettle();
    return;
  }
  final rolagem = scrollable ?? find.byType(Scrollable).first;
  for (var i = 0; i < 8 && alvo.evaluate().isEmpty; i++) {
    await tester.drag(rolagem, const Offset(0, 600));
    await tester.pumpAndSettle();
  }
  await rolarAte(tester, alvo, scrollable: scrollable);
}

/// O NOME do estado da sigla [sigla], como a folha de escolha o escreve.
String nomeDoEstado(String sigla) => estadosBrasileiros
    .firstWhere((ItemDeLista estado) => estado.codigo == sigla)
    .rotulo;

/// A SIGLA que o seletor de estado esta mostrando, ou `''` quando nenhuma.
///
/// **Le o que esta NA TELA, e nao o estado do widget.** `SeletorDeLista`
/// desenha o `rotulo` do item escolhido -- "Rio de Janeiro" --, e e o nome que
/// a pessoa ve; a sigla e o que viaja no corpo. Devolver a sigla aqui faz o
/// caso continuar afirmando a MESMA coisa que afirmava quando o campo era
/// digitado (`_textoDoCampo(tester, 'UF') == 'RJ'`), em vez de trocar a
/// afirmacao por um nome e deixar de cobrar o que importa.
///
/// `''` e o seletor sem escolha, que e o que ele mostra com o `estadoInicial`.
String siglaEscolhidaNoSeletor(
  WidgetTester tester, {
  String rotulo = 'Estado',
}) {
  final seletor = find.ancestor(
    of: find.text(rotulo),
    matching: find.byType(SeletorDeLista),
  );
  for (final ItemDeLista estado in estadosBrasileiros) {
    final mostrando = find.descendant(
      of: seletor,
      matching: find.text(estado.rotulo),
    );
    if (mostrando.evaluate().isNotEmpty) return estado.codigo;
  }
  return '';
}

/// Rola a lista da tela ate [alvo] existir na arvore.
///
/// `ListView` so constroi o que cabe na tela, entao `find` nao enxerga o que
/// esta abaixo da dobra: um `expect` que espera achar algo la embaixo reprova
/// por um motivo que nao e o do caso. Isto rola primeiro, como a pessoa faria.
Future<void> rolarAte(
  WidgetTester tester,
  Finder alvo, {
  /// Positivo desce, negativo sobe. `scrollUntilVisible` so procura num
  /// sentido, entao quem procura algo acima da dobra precisa dizer.
  double passo = 120,

  /// QUAL lista rolar. Nulo usa `find.byType(Scrollable).first`, que e o
  /// padrao historico e serve a tela que e a unica na pilha.
  ///
  /// **Ele entrou em 19/10/2026, e nao e conveniencia.** Uma tela EMPILHADA
  /// sobre a casca de abas tem TRES `Scrollable` montados na arvore, e
  /// `.first` pode ser o da casca -- e quando ele e, `scrollUntilVisible`
  /// arrasta a lista errada e estoura `Bad state: No element` apontando para o
  /// lugar errado. O defeito so aparece quando o alvo esta FORA da dobra: com
  /// o alvo construido este helper nem chega ao `scrollUntilVisible`, e e por
  /// isso que ele ficou invisivel ate uma tela crescer.
  Finder? scrollable,
}) async {
  if (alvo.evaluate().isNotEmpty) {
    await tester.ensureVisible(alvo);
    await tester.pumpAndSettle();
    await desencostarDaBarraDeTopo(tester, alvo);
    return;
  }
  await tester.scrollUntilVisible(
    alvo,
    passo,
    scrollable: scrollable ?? find.byType(Scrollable).first,
  );
  await tester.pumpAndSettle();
  await desencostarDaBarraDeTopo(tester, alvo);
}

/// O tamanho do alvo tocavel que contem [alvo].
///
/// Olha o **alvo**, e nao o desenho do icone nem a caixa do texto: e o alvo
/// que o polegar acerta.
Size tamanhoDoAlvo(WidgetTester tester, Finder alvo) {
  return tester.getSize(alvo);
}

/// Exige que um controle seja anunciavel por leitor de tela.
///
/// A pergunta nao e "existe um widget": e "o VoiceOver e o TalkBack conseguem
/// dizer o nome disto". Um `IconButton` sem tooltip nem rotulo semantico e
/// anunciado como "botão" e nada mais (WCAG 2.1 SC 4.1.2).
void exigirRotuloAnunciavel(
  WidgetTester tester,
  String rotulo, {
  required String na,
}) {
  // A arvore de semantica so existe quando alguem a liga. Sem este handle, o
  // finder de rotulo nao tem onde procurar, e o caso "passaria" por nao estar
  // olhando para nada -- que e pior que nao ter o caso.
  final handle = tester.ensureSemantics();
  try {
    expect(
      find.bySemanticsLabel(rotulo),
      findsAtLeastNWidgets(1),
      reason: 'REPROVA: "$rotulo" nao tem nome acessivel em $na. Quem usa '
          'leitor de tela ouve "botão" e nada mais (WCAG 2.1 SC 4.1.2).',
    );
  } finally {
    handle.dispose();
  }
}

/// Atende o canal da area de transferencia.
///
/// Em teste de widget nenhum plugin esta ligado, e `Clipboard.setData` estoura
/// com `MissingPluginException` -- o que derruba o `Copiar o código` por um
/// motivo que nao existe no aparelho. Devolve o que foi copiado, para o caso
/// conferir que foi o codigo certo.
List<String> atenderAAreaDeTransferencia(WidgetTester tester) {
  final copiado = <String>[];
  tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
    SystemChannels.platform,
    (chamada) async {
      if (chamada.method == 'Clipboard.setData') {
        copiado.add((chamada.arguments as Map<Object?, Object?>)['text']
                as String? ??
            '');
      }
      return null;
    },
  );
  addTearDown(() {
    tester.binding.defaultBinaryMessenger
        .setMockMethodCallHandler(SystemChannels.platform, null);
  });
  return copiado;
}

/// Abre a tela da conta pela PORTA DE HOJE: a foto da barra de topo.
///
/// Era `tester.tap(find.widgetWithText(NavigationDestination, 'Perfil'))`, e
/// o slot `Perfil` deixou de existir em 19/10: o cliente tirou a secao da
/// barra de baixo e pos a porta dela na foto da barra de topo.
///
/// **Esta funcao e o que fez a migracao ser uma troca e nao uma reescrita.**
/// Dezesseis arquivos de teste chegavam a tela da conta por aquele toque; os
/// dezesseis continuam chegando, por aqui. Nenhum caso foi apagado, e nenhum
/// deles passou a provar menos: eles provam a mesma coisa pela porta nova.
///
/// Se a porta mudar de novo, muda aqui -- e nao em dezesseis lugares.
Future<void> irParaAConta(WidgetTester tester) async {
  final foto = find.byType(AvatarDaConta);
  expect(
    foto,
    findsOneWidget,
    reason: 'REPROVA: nao achei a foto da conta na barra de topo. Ela e a '
        'UNICA porta da tela da conta desde que `Perfil` saiu da barra de '
        'baixo (19/10) -- sem ela, `Meus pets`, `Cadastrar meu pet`, '
        '`Meus dados`, `Ler o QR de um tutor` e `Sair da conta` ficam '
        'inalcancaveis, e com eles o caminho ate a pagina do pet, onde mora '
        '`Marcar como perdido`.',
  );
  await tester.tap(foto);
  await tester.pumpAndSettle();
}

/// Abre o LEITOR DE QR pela porta de hoje: o menu da tela da conta.
///
/// **A porta mudou de lugar DUAS vezes, e as duas foram decisao do cliente.**
/// Em 19/10/2026: *"leve o icone de qr-code de escanear para a pagina do perfil
/// que tem relacao com as acoes do usuario."* Em 16/12/2026 ela mudou de NOME e
/// de GRUPO junto com a tela: *"nao tem mais qrcode e nem codigo para ele
/// digitar (...) Mas nos eventos, um usuario pode escanear o celular do outro
/// no perfil/pet para abrir a pagina e eles se adicionarem"*. O item virou
/// `Ler o QR de um tutor` e desceu de `Pets na rua` para `Comunidade`, colado
/// em `Conexões`.
///
/// **ELA DEIXOU DE SERVIR DESLOGADO, e isso tambem e consequencia da decisao.**
/// O botao do `Perfil` deslogado existia porque ler a plaquinha de um bicho na
/// rua nao exigia conta; resolver convite de conexao exige sessao, e o botao
/// saiu. Quem monta a bancada deslogada e quer o leitor empurra a rota.
///
/// **A busca continua sendo pelo TEXTO e nao pelo tipo do widget** -- um helper
/// preso ao tipo aprovaria a refatoracao em vez do comportamento.
///
/// Se a porta mudar de novo, muda **neste ponto**.
Future<void> irAoLeitorDeQr(WidgetTester tester) async {
  await irParaAConta(tester);
  await rolarAtePortaDeEscanear(tester);

  final porta = find.text(TelaLeitorDeQr.tituloDoLeitor);
  expect(
    porta,
    findsWidgets,
    reason: 'REPROVA: nao achei `${TelaLeitorDeQr.tituloDoLeitor}` na tela da '
        'conta, nem rolando o menu ate o fim. Desde 16/12/2026 ela e a porta '
        'do leitor no menu da conta -- a outra fica dentro de `Meus dados`, '
        'colada no proprio convite. Se as duas sumirem, conectar-se por QR num '
        'evento fica inalcancavel.',
  );
  await tester.ensureVisible(porta.first);
  await tester.pumpAndSettle();
  await tester.tap(porta.first);
  await tester.pumpAndSettle();
}

/// Rola o menu da tela da conta ate `Escanear uma tag` estar CONSTRUIDA.
///
/// **Ela entrou em 26/10/2026, e nao e conveniencia.** O corpo logado da tela
/// da conta e uma `ListView`, que **so constroi o que cabe na dobra**: numa
/// bancada de 800 dp de altura, item que fica abaixo dela nao tem `Element` e
/// `find.text` devolve ZERO -- nao "invisivel", inexistente. No dia em que o
/// menu ganhou uma linha (`Minhas fotos`, pedido do cliente: *"traga o menu
/// minhas fotos para o menu principal"*, *"primeiro nivel do perfil"*),
/// `Escanear uma tag` passou a cair fora da dobra e SEIS casos reprovaram de
/// uma vez -- todos por geometria da janela, e nenhum por porta perdida.
///
/// **O que se mede continua sendo o mesmo**: a porta existe, e tocar nela abre
/// o leitor. O que mudou e o ALCANCE, e alcancar rolando e o que a pessoa faz
/// no aparelho. Esta funcao nao engole ausencia: se a porta nao estiver na
/// lista, a rolagem chega ao fim e o `expect` de quem chamou reprova.
///
/// **O ramo DESLOGADO nao tem lista**: ele desenha botoes numa coluna curta, e
/// nesse caso a porta ja esta construida -- a funcao sai na primeira linha sem
/// tocar em `Scrollable` nenhum.
Future<void> rolarAtePortaDeEscanear(WidgetTester tester) async {
  final porta = find.text(TelaLeitorDeQr.tituloDoLeitor);
  if (porta.evaluate().isNotEmpty) return;

  // **O `Scrollable` da ABA, e nao `.first`.** O
  // `StatefulShellRoute.indexedStack` mantem as outras abas montadas atras
  // desta, e `.first` pode ser o rolador de outra aba -- quando e, a rolagem
  // arrasta a lista errada e estoura `Bad state: No element` apontando para o
  // lugar errado. E a mesma armadilha que o parametro `scrollable` de
  // [rolarAte] documenta.
  final lista = find.descendant(
    of: find.byType(AbaPerfil),
    matching: find.byType(Scrollable),
  );
  if (lista.evaluate().isEmpty) return;
  await tester.scrollUntilVisible(porta, 200, scrollable: lista.first);
  await tester.pumpAndSettle();
}

/// Abre a tela DORMENTE do pet da tag, pelo endereco dela.
///
/// **16/12/2026:** `/t/:codigo` deixou de ter porta dentro do app -- quem
/// encosta o celular na plaquinha cai no navegador --, mas a rota e a tela
/// ficaram de pe de proposito, para o dia em que o app registrar o link da
/// plaquinha. Os casos que mediam esta tela chegavam a ela pelo leitor; eles
/// passam a chegar pelo endereco, que e o caminho que a reinstalacao vai usar.
///
/// `extra` e a `TagResolvida`, como o roteador a espera: sem ela `rotas.dart`
/// devolve o leitor, e o caso reprovaria por tela errada em vez de por
/// comportamento.
Future<void> irAoPetDaTag(
  WidgetTester tester, {
  required String codigo,
  required TagResolvida tag,
}) async {
  final contexto = tester.element(find.byType(Navigator).first);
  GoRouter.of(contexto).push(Rotas.petDaTagDe(codigo), extra: tag);
  await tester.pumpAndSettle();
}
