// GERADOR DOS RETRATOS DE TODAS AS TELAS DO APP (visual de 17/12/2026).
//
// NAO e um arquivo de teste: o nome nao termina em `_test.dart`, `flutter test`
// nao o descobre e a suite nao muda de contagem. Roda so quando chamado pelo
// nome, de dentro de `app/`, uma vez por tema:
//
//   BICHU_PREVIAS_DIR=/caminho/absoluto/app-real \
//   BICHU_TEMA=claro \
//     flutter test test/folha/gerar_retratos_do_app.dart
//
// Escreve em `$BICHU_PREVIAS_DIR/<tema>/<nome>.png`, 390 x 844 dp a 3x.
//
// O QUE ELE PINTA: o `BichuApp` INTEIRO (roteador, casca, tema, portoes), com a
// rede falsa de `massa_da_casca.dart` completada por `massa_dos_retratos.dart`
// (os enderecos das telas internas e os `extra` das telas de meio de fluxo),
// e empilha cada rota registrada em
// `Rotas` (e nas rotas das telas de mensagens e de avisos) pelo proprio
// roteador. Nenhuma tela e montada solta. Rota que pede dado que a massa nao
// tem pinta o estado que o app pinta sem ele (vazio, erro ou o desvio que a
// propria rota faz), e esse e o retrato dela.
//
// NAO ESPERA ASSENTAR: telas com indicador de carga ou camera nunca assentam,
// e `pumpAndSettle` estouraria o tempo. Cada tela ganha pulsos fixos de
// relogio e as voltas de imagem de `deixarAsImagensChegarem`.

import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/localizacao.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/telas/mensagens/area_de_mensagens.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'massa_da_casca.dart';
import 'massa_dos_retratos.dart';
import 'tema_do_retrato.dart';

/// Uma tela a retratar.
class _Tela {
  const _Tela(
    this.nome,
    this.rota, {
    this.logado = true,
    this.extra,
    this.aba,
    this.abaInterna,
    this.preparar,
    this.depois,
  });

  /// O nome do arquivo, sem extensao.
  final String nome;

  /// A rota empilhada. Nula quando a tela e uma aba ([aba]).
  final String? rota;

  final bool logado;
  final Object? extra;

  /// O rotulo da aba, quando a tela e aberta pela barra de baixo.
  final String? aba;

  /// O rotulo de uma aba DENTRO da secao (`Usuários` da Rede), tocada
  /// depois de [aba].
  final String? abaInterna;

  /// Liga um recorte da massa antes de abrir o app.
  final void Function()? preparar;

  /// Um gesto depois que a tela entra (digitar na busca, por exemplo).
  final Future<void> Function(WidgetTester tester)? depois;
}

void _semConexoes() => retratoSemConexoes = true;

void _listaComConexao() => retratoListaComConexao = true;

void _semApelido() => retratoSemApelido = true;

void _semApelidoETomado() {
  retratoSemApelido = true;
  retratoApelidoTomado = true;
}

Future<void> _digitarOApelido(WidgetTester tester) async {
  await tester.enterText(find.byType(TextField).first, 'marina');
}

Future<void> _digitarETentar(WidgetTester tester) async {
  await _digitarOApelido(tester);
  await tester.pump(const Duration(milliseconds: 100));
  await tester.tap(find.text('Continuar'));
}

Future<void> _buscarSemResultado(WidgetTester tester) async {
  await tester.enterText(find.byType(TextField).first, 'zeca');
  await tester.testTextInput.receiveAction(TextInputAction.search);
}

final List<_Tela> _telas = <_Tela>[
  // As abas da barra de baixo.
  const _Tela('01-aba-pets', null, aba: 'Pets'),
  const _Tela('02-aba-rede', null, aba: 'Rede'),
  const _Tela('03-aba-mural', null, aba: 'Mural'),
  const _Tela('04-aba-loja', null, aba: 'Loja'),
  const _Tela('05-aba-auau', null, aba: 'AuAu'),
  const _Tela('06-rede-usuarios', null, aba: 'Rede', abaInterna: 'Usuários'),
  const _Tela(
    '08-rede-comunidade',
    null,
    aba: 'Rede',
    abaInterna: 'Comunidade',
  ),
  const _Tela('07-perfil', Rotas.perfil),
  // Rede.
  const _Tela('10-encontro-da-rede', '/rede/encontros/encontro-na-praca'),
  const _Tela('11-criar-encontro', Rotas.criarEncontroDaRede),
  const _Tela('12-sugerir-profissional', Rotas.sugerirProfissional),
  const _Tela('13-minhas-indicacoes', Rotas.minhasIndicacoes),
  _Tela('14-local-do-perto', Rotas.localDoPertoDe('clinica-vila-bichos')),
  // Mural e loja.
  const _Tela('20-publicar-no-mural', Rotas.publicarNoMural),
  _Tela('21-produto-da-loja', Rotas.produtoDaLojaDe('bebedouro-de-passeio')),
  // Mensagens, avisos e conexoes.
  const _Tela('30-area-de-mensagens', RotasDeMensagens.area),
  _Tela('31-conversa', RotasDeMensagens.conversaDe(idDaConversa)),
  const _Tela('32-notificacoes', Rotas.notificacoes),
  const _Tela('33-pedidos-de-conexao', Rotas.pedidosDeConexao),
  const _Tela('34-minhas-conexoes', Rotas.minhasConexoes),
  _Tela('35-perfil-de-pessoa', Rotas.perfilDe('rafa-antunes')),
  // A conversa entre conexoes (18/12/2026).
  const _Tela(
    '30b-area-com-conversa-de-conexao',
    RotasDeMensagens.area,
    preparar: _listaComConexao,
  ),
  const _Tela('36-nova-mensagem', RotasDeMensagens.novaMensagem),
  const _Tela(
    '37-nova-mensagem-busca-sem-resultado',
    RotasDeMensagens.novaMensagem,
    depois: _buscarSemResultado,
  ),
  const _Tela(
    '38-nova-mensagem-sem-conexoes',
    RotasDeMensagens.novaMensagem,
    preparar: _semConexoes,
  ),
  _Tela(
    '39-conversa-de-conexao',
    RotasDeMensagens.conversaDe(idDaConversaDeConexao),
  ),
  // Perfil.
  const _Tela('40-minhas-fotos', Rotas.minhaVitrine),
  const _Tela('41-dados-pessoais', Rotas.dadosPessoais),
  _Tela('42-endereco-de-entrega', Rotas.enderecoDeEntregaDoPet(idDoPet)),
  const _Tela('43-meus-achados', Rotas.meusAchados),
  const _Tela('44-meus-eventos', Rotas.meusEventos),
  const _Tela('45-meus-pets', Rotas.meusPets),
  const _Tela('46-pessoas-bloqueadas', Rotas.pessoasBloqueadas),
  const _Tela('47-ajuda', Rotas.ajuda),
  const _Tela('48-adocoes', Rotas.adocoes),
  // Pet.
  _Tela('50-detalhe-do-pet', Rotas.detalheDoPetDe(idDoPet)),
  _Tela('51-detalhe-do-pet-perdido', Rotas.detalheDoPetDe(idDoPetPerdido)),
  _Tela('52-editar-pet', Rotas.editarPetDe(idDoPet), extra: petDaMassa()),
  const _Tela('53-cadastrar-pet', Rotas.cadastrarPet),
  _Tela(
    '54-cadastrar-pet-foto',
    Rotas.cadastrarPetFoto,
    extra: rascunhoParaFoto(),
  ),
  _Tela(
    '55-cadastrar-pet-sinais',
    Rotas.cadastrarPetSinais,
    extra: rascunhoParaFoto(),
  ),
  _Tela(
    '56-pet-cadastrado',
    Rotas.petCadastrado,
    extra: petCadastradoDaMassa(),
  ),
  const _Tela(
    '57-solicitar-plaquinha',
    Rotas.solicitarPlaquinha,
    extra: idDoPet,
  ),
  _Tela('58-acompanhar-plaquinha', Rotas.acompanharPlaquinhaDe(idDoPet)),
  // Perdido e achado.
  _Tela(
    '60-escolher-pet-perdido',
    Rotas.escolherPetPerdido,
    extra: petsDaMassa(),
  ),
  _Tela('61-marcar-perdido', Rotas.marcarPerdido, extra: rascunhoDoCaso()),
  _Tela(
    '62-marcar-perdido-alcance',
    Rotas.marcarPerdidoAlcance,
    extra: rascunhoDoCaso(),
  ),
  _Tela('63-caso-aberto', Rotas.casoAberto, extra: casoAbertoDaMassa()),
  const _Tela('64-registrar-achado', Rotas.registrarAchado),
  _Tela(
    '65-achado-registrado',
    Rotas.achadoRegistrado,
    extra: achadoRegistradoDaMassa(),
  ),
  _Tela(
    '66-encontrei-este-pet',
    Rotas.encontreiEstePet,
    extra: perdidoDaMassa(),
  ),
  _Tela('67-achado', Rotas.achadoDe('achado-1')),
  _Tela('68-caso-publico', Rotas.casoPublicoDe('token-1'), logado: false),
  _Tela(
    '69-pet-da-tag',
    Rotas.petDaTagDe('BCH7A7K2'),
    logado: false,
    extra: tagDaMassa(),
  ),
  const _Tela('70-escanear', Rotas.escanear),
  // A escolha do apelido (apelido obrigatorio, 18/12/2026): a conta sem
  // apelido abre direto nela, sem rota empilhada.
  const _Tela('85-escolher-apelido-vazia', null, preparar: _semApelido),
  const _Tela(
    '86-escolher-apelido-em-uso',
    null,
    preparar: _semApelidoETomado,
    depois: _digitarETentar,
  ),
  const _Tela(
    '87-escolher-apelido-pronta',
    null,
    preparar: _semApelido,
    depois: _digitarOApelido,
  ),
  // Conta, sem sessao.
  const _Tela('80-entrar', Rotas.entrar, logado: false),
  const _Tela('81-criar-conta', Rotas.criarConta, logado: false),
  const _Tela(
    '82-verifique-seu-email',
    Rotas.verifiqueSeuEmail,
    extra: emailDaConta,
  ),
  const _Tela('83-esqueci-minha-senha', Rotas.esqueciMinhaSenha, logado: false),
  const _Tela('84-aba-mural-sem-conta', null, aba: 'Mural', logado: false),
];

Future<void> _abrir(WidgetTester tester, {required bool logado}) async {
  ligarOTema(tester);
  prepararAJanela(
    tester,
    largura: larguraDoCelular,
    altura: alturaDoCelular,
    densidade: densidadeDasTelas,
  );
  await abrirOApp(
    tester,
    rede: redeDosRetratos(),
    deposito: logado
        ? depositoLogado(
            nome: 'Marina Duarte',
            fotoUrl: foto('avatar-1.webp'),
            apelido: retratoSemApelido ? null : 'marina-duarte',
          )
        : null,
    localizacao: LocalizacaoDeTeste(PermissaoDeLocalizacao.negada),
  );
  // Sem a versao dos termos a tela de entrar e a de criar conta montam a
  // faixa de "nao conseguimos registrar o aceite", que nao e o que o
  // aparelho de producao pinta.
  AppConfig.carregar(
    apiBaseUrlDeTeste: urlBaseDeTeste,
    versaoDosTermosDeTeste: '2026-09-01',
  );
  addTearDown(AppConfig.limparParaTeste);
}

/// Pulsos fixos de relogio: o bastante para a rota entrar e a rede falsa
/// responder, sem esperar uma tela que nunca assenta.
Future<void> _pulsar(WidgetTester tester) async {
  for (var i = 0; i < 12; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

void main() {
  setUpAll(() async {
    await carregarAsFontes();
    instalarAsFotos();
    final dados = await QrPainter(
      data: 'https://bichu.app/t/BCH7A7K2',
      version: QrVersions.auto,
      gapless: true,
    ).toImageData(600);
    pngDoQr = dados?.buffer.asUint8List();
  });

  for (final tela in _telas) {
    testWidgets(tela.nome, (tester) async {
      retratoSemConexoes = false;
      retratoListaComConexao = false;
      retratoSemApelido = false;
      retratoApelidoTomado = false;
      tela.preparar?.call();
      await _abrir(tester, logado: tela.logado);
      final aba = tela.aba;
      final rota = tela.rota;
      if (aba != null) {
        await abrirAAba(tester, aba);
        final interna = tela.abaInterna;
        if (interna != null) {
          final alvo = find.widgetWithText(Tab, interna);
          await tester.ensureVisible(alvo);
          await tester.pump(const Duration(milliseconds: 300));
          await tester.tap(alvo);
        }
      } else if (rota != null) {
        final contexto = tester.element(find.byType(Scaffold).first);
        GoRouter.of(contexto).push(rota, extra: tela.extra);
      }
      await _pulsar(tester);
      final depois = tela.depois;
      if (depois != null) {
        await depois(tester);
        await _pulsar(tester);
      }
      await deixarAsImagensChegarem(tester, assentar: false);
      await capturar(tester, subpasta: '.', nome: tela.nome);
      // Desmonta a arvore antes do fim do caso: timers de tela que nunca
      // assenta (camera, carga) nao ficam pendurados no teste seguinte.
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(const Duration(seconds: 1));
    });
  }

  test('o que a massa nao cobriu', () {
    for (final pedido in pedidosSemResposta.toList()..sort()) {
      // ignore: avoid_print
      print('REDE SEM RESPOSTA: $pedido');
    }
    for (final faltou in fotosQueFaltaram) {
      // ignore: avoid_print
      print('FOTO QUE FALTOU (404): $faltou');
    }
  });
}
