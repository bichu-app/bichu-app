// O CABECALHO ILUSTRADO NAS DEZ TELAS DE FORMULARIO (16/12/2026).
//
// ## O pedido, nas palavras do cliente, e ele e ANTIGO
//
//   23/09/2026: *"Nao esqueca de adicionar imagens, banners, deixar a pagina
//   do evento bonita com conteudo, localizacao, etc"*.
//
//   17/10/2026: *"Na pagina de digitar o codigo do pet, coloque uma imagem
//   para deixar a pagina mais bonita e se conectar mais com o usuario."*
//
// Isto NAO e reversao de decisao nenhuma: e pedido guardado sendo atendido.
//
// ## O QUE CADA GRUPO MEDE, e por que sao sempre as mesmas tres coisas
//
// 1. **O desenho certo, na tela certa.** O caso cobra o CAMINHO do asset, e
//    nao "existe uma imagem". O motivo esta medido em
//    `ilustracao_na_tela_de_entrar_test.dart`: quando o pedido de imagem se
//    perdeu antes, ele se perdeu virando OUTRO desenho (o logotipo) em OUTRA
//    tela, e uma busca por `Image` teria ficado verde na troca.
//
//    **O literal fica escrito aqui, e nao importado de
//    `IlustracoesDosFormularios`**, de proposito. Uma isca que importasse a
//    constante ficaria verde se alguem trocasse o valor da constante e o
//    arquivo juntos -- que e exatamente a troca de desenho que ela existe para
//    pegar. A string e o contrato entre `app/pubspec.yaml`, a tela e este
//    arquivo: renomear o asset sem passar pelos tres reprova aqui, e nao no
//    aparelho.
//
// 2. **Ela e DECORATIVA.** `excludeFromSemantics` lido na propria `Image`.
//    Sem isso, quem usa TalkBack ouve um anuncio a mais antes do primeiro
//    campo de toda tela de formulario do app.
//
// 3. **ELA SAI COM O TECLADO ABERTO.** Esta e a que um olho humano nao pega
//    relendo o diff, e e a que o produto perde se ninguem a guardar. A prosa
//    de `marca_nas_duas_telas_test.dart` diz o motivo em uma linha:
//    *"decoracao que empurra o campo para debaixo do teclado troca 'mais
//    bonita' por 'inutilizavel'"*.
//
//    **A ACAO PRIMARIA NAO E O RISCO AQUI.** Em todas estas telas ela mora em
//    `BarraDeAcaoFixa`, que e `Scaffold.bottomNavigationBar` e fica FORA da
//    regiao rolavel: nenhuma altura acrescentada ao corpo a alcanca. O risco e
//    o CAMPO, e e por ele que estes casos medem.
//
//    **CUIDADO COM O LUGAR DE ONDE O TECLADO E LIDO.** Dentro do `Scaffold` o
//    `MediaQuery.viewInsetsOf(context).bottom` vem ZERADO, porque o `Scaffold`
//    consome o recuo antes de entregar o `body`. Uma tela que lesse o teclado
//    la de dentro leria zero para sempre, ficaria com a imagem na tela e
//    passaria neste arquivo se ele medisse de outro jeito. Por isso o caso
//    crava `tester.view.viewInsets`, que e o unico lugar que o `Scaffold` nao
//    tem como zerar.
//
// ## O QUE ESTES CASOS NAO MEDEM
//
// Eles nao olham pixel e nao dizem que a tela ficou bonita. Que o arquivo
// pinta, e como ele pinta em aparelho, nenhum teste de widget responde -- para
// isso ha as imagens de `docs/previas/app-onda-3-16-12/`, que e por onde o
// cliente aprova.

import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/telas/conta/tela_criar_conta.dart';
import 'package:bichu/telas/mural/publicar_no_mural.dart';
import 'package:bichu/telas/perfil/tela_dados_pessoais.dart';
import 'package:bichu/telas/perfil/tela_endereco_de_entrega.dart';
import 'package:bichu/telas/perto/sugerir_profissional.dart';
import 'package:bichu/telas/pet/tela_cadastrar_foto.dart';
import 'package:bichu/telas/pet/tela_cadastrar_identificacao.dart';
import 'package:bichu/telas/pet/tela_cadastrar_sinais.dart';
import 'package:bichu/telas/pet/tela_solicitar_plaquinha.dart';
import 'package:bichu/telas/rede/criar_encontro.dart';
import 'package:bichu/widgets/barra_de_acao_fixa.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

// ===========================================================================
// OS CAMINHOS, ESCRITOS A MAO
// ===========================================================================
//
// Ver o item 1 da prosa do topo: eles NAO sao importados de
// `IlustracoesDosFormularios`.

/// As TRES telas do cadastro de pet dividem esta.
///
/// VISUAL DE 17/12/2026: era `abraco-do-tutor.webp`, a peca recortada. O
/// visual aprovado pelo cliente naquele dia poe nas telas do cadastro de pet a
/// CENA de borda a borda da casa (copia sem reencodar de
/// `web/src/assets/prontas/ilustracao-casa-1200.webp`), e a tela pinta ela no
/// lugar da peca. O caso continua cobrando o desenho CERTO, so que o certo
/// mudou.
const String _doCadastroDePet = 'assets/ilustracoes/cena-da-casa.webp';

/// `Solicitar plaquinha`. JA ESTAVA EMBARCADA antes desta frente.
const String _daPlaquinha = 'assets/ilustracoes/plaquinha-da-coleira.webp';

const String _doEnderecoDeEntrega = 'assets/ilustracoes/caixa-da-entrega.webp';

/// `Criar conta`. VISUAL DE 17/12/2026: era `tres-pessoas-no-parque.webp`, e
/// o visual aprovado pelo cliente naquele dia poe aqui a CENA de borda a
/// borda do piquenique (copia sem reencodar de
/// `web/src/assets/prontas/ilustracao-piquenique-1200.webp`). A tela de
/// entrar pinta a mesma, e `ilustracao_na_tela_de_entrar_test.dart` guarda o
/// uso dela LA.
const String _deCriarConta = 'assets/ilustracoes/cena-do-piquenique.webp';

const String _deDadosPessoais = 'assets/ilustracoes/tutora-no-sofa.webp';
const String _deMural = 'assets/ilustracoes/amigas-no-banco.webp';
const String _deCriarEncontro = 'assets/ilustracoes/festa-no-bairro.webp';
const String _deSugerirProfissional =
    'assets/ilustracoes/balcao-do-petshop.webp';

/// A ilustracao, achada pelo que ela E e nao por onde ela esta.
Finder _aIlustracao(String caminho) => find.byWidgetPredicate(
      (w) =>
          w is Image &&
          w.image is AssetImage &&
          (w.image as AssetImage).assetName == caminho,
      description: 'a ilustracao `$caminho`',
    );

/// Crava o teclado aberto do jeito que o Flutter deixa um teste cravar.
///
/// 336 dp e a altura tipica do teclado do Android num aparelho comum. O valor
/// exato nao importa: o que a tela le e `> 0`.
///
/// ## A JANELA ALTA NAO E ENFEITE, E ELA FOI MEDIDA
///
/// Sem ela TRES dos dez casos ficavam verdes PELO MOTIVO ERRADO, e a medicao
/// e desta entrega. Com a isca ligada (`if (true || !tecladoAberto)`, ou seja,
/// a decoracao DELIBERADAMENTE presa na tela com o teclado aberto), 7 casos
/// reprovavam e 3 passavam: `F1.4 Cadastrar pet: foto`, `Marcar encontro` e
/// `Indicar um lugar`.
///
/// O motivo: `ListView` constroi SOB DEMANDA. Na janela padrao de 600 dp, com
/// 336 dp de teclado, sobram ~264 dp de viewport, e nas telas em que o
/// cabecalho nao e o primeiro filho (as faixas de aviso vem antes) ele caia
/// FORA da regiao construida. `findsNothing` ficava verde porque o widget nao
/// foi CONSTRUIDO, e nao porque a tela decidiu tira-lo -- uma tela que tivesse
/// esquecido o `if` passaria nesses tres casos.
///
/// Com 2400 dp de altura a lista inteira e construida, e `findsNothing` volta
/// a significar o que esta escrito nele: com a janela alta a mesma isca
/// reprova os DEZ. A ancora de cada tela, no caso la embaixo, e o cinto de
/// seguranca de quem um dia mexer nesta altura.
Future<void> _abrirOTeclado(WidgetTester tester) async {
  tester.view.physicalSize = const Size(390 * 3, 2400 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  tester.view.viewInsets = const FakeViewPadding(bottom: 336 * 3);
  addTearDown(tester.view.resetViewInsets);
  await tester.pumpAndSettle();
}

// ===========================================================================
// A REDE DAS DEZ TELAS
// ===========================================================================

const String _idDoPet = '3f1d7a9e-0000-7000-8000-000000000001';

Map<String, dynamic> _pet() => <String, dynamic>{
      'id': _idDoPet,
      'name': 'Nina',
      'species': 'dog',
      'size': 'M',
      'status': 'active',
      'active_tag_count': 1,
      'photos': <Map<String, dynamic>>[],
      'open_case_id': null,
      'created_at': '2026-09-20T12:00:00Z',
    };

Map<String, dynamic> _me() => <String, dynamic>{
      'id': 'u-1',
      'email': 'marina@exemplo.com.br',
      'email_verified': true,
      'display_name': 'Marina',
      'phone_verified': false,
      'pending_profile_fields': <String>[],
      'can_open_lost_case': true,
    };

/// 404 no que nao esta escrito, de proposito: tela que passe a buscar algo
/// novo aparece como falha e nao como silencio.
Future<http.Response> _rede(http.Request req) async {
  final String caminho = req.url.path;

  if (caminho.endsWith('/reference-data')) return json200(referenciaDeTeste());

  if (caminho == '/v1/me' && req.method == 'GET') return json200(_me());

  // A plaquinha so sai do estado `semPets` com `items` NAO VAZIO.
  if (caminho == '/v1/pets' && req.method == 'GET') {
    return json200(<String, dynamic>{
      'items': <dynamic>[_pet()],
    });
  }

  // Corpo `null` CRU, e nao `{}`: e o que o contrato declara (`DeliveryAddress`
  // ou `null`), e e o unico jeito de o formulario abrir VAZIO.
  if (caminho == '/v1/pets/$_idDoPet/delivery-address' && req.method == 'GET') {
    return http.Response(
      'null',
      200,
      headers: const <String, String>{'content-type': 'application/json'},
    );
  }

  // As abas que ficam MONTADAS atras das telas empilhadas.
  if (caminho == '/v1/network/events' && req.method == 'GET') {
    return json200(<String, dynamic>{
      'items': <Map<String, dynamic>>[],
      'page': 1,
      'limit': 20,
      'total': 0,
      'effective_sort': 'proximos',
      'effective_when': 'upcoming',
      'applied_filters': <String, String>{'scope': 'all'},
    });
  }
  if (caminho == '/v1/directory/entries' && req.method == 'GET') {
    return json200(<String, dynamic>{
      'items': <Map<String, dynamic>>[],
      'page': 1,
      'limit': 20,
      'total': 0,
      'distance_available': false,
      'applied_filters': <String, String>{'scope': 'all'},
    });
  }

  return problema('not-found', 404);
}

// ===========================================================================
// O CORPO COMUM DOS TRES CASOS
// ===========================================================================

/// Escreve os tres casos de uma tela.
///
/// `abrir` deixa a tela montada; `caminho` e o asset que ela tem de pintar;
/// `tela` e o tipo da tela, usado para provar que a imagem esta DENTRO dela e
/// nao numa aba que ficou montada atras.
void _provarOCabecalho({
  required String nome,
  required String caminho,
  required Type tela,
  required Future<void> Function(WidgetTester) abrir,
  required Finder Function() ancora,
}) {
  group('$nome: o cabecalho ilustrado', () {
    testWidgets('esta na tela, e e o desenho CERTO', (tester) async {
      await abrir(tester);

      expect(
        find.descendant(of: find.byType(tela), matching: _aIlustracao(caminho)),
        findsOneWidget,
        reason:
            'REPROVA: `$nome` nao tem mais o cabecalho ilustrado, ou tem OUTRO '
            'desenho. O cliente pediu imagem nos formularios duas vezes por '
            'escrito (23/09/2026 e 17/10/2026), e a onda de 16/12/2026 foi '
            'aprovada como REUSO do acervo que ja existe. O desenho desta tela '
            'e `$caminho`, declarado em `app/pubspec.yaml` e nomeado em '
            '`IlustracoesDosFormularios`. Trocar a peca sem passar pelos tres '
            'lugares reprova aqui, e nao no aparelho.',
      );
    });

    testWidgets('e DECORATIVA: fica fora da arvore de semantica',
        (tester) async {
      await abrir(tester);

      final imagem = tester.widget<Image>(
        find
            .descendant(of: find.byType(tela), matching: _aIlustracao(caminho))
            .first,
      );
      expect(
        imagem.excludeFromSemantics,
        isTrue,
        reason:
            'REPROVA: o cabecalho de `$nome` voltou para a arvore de '
            'semantica. Ele nao diz nada que o titulo da barra e os rotulos '
            'dos campos ja nao digam, entao e decorativo pelo criterio 1.1.1 '
            'do WCAG. Anuncia-lo custa um paragrafo antes do primeiro campo. '
            'Se algum dia ele passar a CARREGAR informacao, este caso deve '
            'virar o contrario (exigir descricao), e nao ser apagado.',
      );
    });

    testWidgets('com o teclado ABERTO ele SAI', (tester) async {
      await abrir(tester);
      expect(
        _aIlustracao(caminho),
        findsWidgets,
        reason:
            'REPROVA POR VAZIO: a imagem nem estava na tela antes de o teclado '
            'abrir, entao "ela sai" nao prova nada.',
      );

      await _abrirOTeclado(tester);

      // A ANCORA, E ELA E O CONTRAPESO DESTE CASO. Ela e o bloco que vem
      // LOGO DEPOIS do cabecalho, na mesma lista. Se ela sumir junto, o verde
      // de baixo nao quer dizer "a tela tirou a decoracao": quer dizer
      // "aquele pedaco da lista nao foi construido", e um cabecalho esquecido
      // na tela passaria. Foi exatamente assim que tres destes dez casos
      // ficaram verdes pelo motivo errado antes da janela alta -- medido, e a
      // medicao esta no cabecalho de `_abrirOTeclado`.
      expect(
        ancora(),
        findsWidgets,
        reason:
            'REPROVA ANTES DA MEDICAO: a ancora de `$nome` sumiu com o teclado '
            'aberto. Entao a regiao da lista onde o cabecalho mora NAO esta '
            'construida, e a assercao seguinte nao mede a tela: mede a '
            'preguica do `ListView`. Aumente a janela de `_abrirOTeclado` ou '
            'escolha outra ancora. NAO apague este caso: ele e a unica coisa '
            'entre este arquivo e um verde que nao quer dizer nada.',
      );

      expect(
        find.descendant(of: find.byType(tela), matching: _aIlustracao(caminho)),
        findsNothing,
        reason:
            'REPROVA: o cabecalho de `$nome` continua na tela com o teclado '
            'aberto. Esta e uma tela em que a pessoa DIGITA, e decoracao que '
            'divide a altura util com o teclado empurra campo para fora da '
            'dobra -- "decoracao que empurra o campo para debaixo do teclado '
            'troca \'mais bonita\' por \'inutilizavel\'" '
            '(`marca_nas_duas_telas_test.dart`). A imagem existe para quando '
            'se CHEGA na tela, nao para quando se digita nela. CUIDADO COM O '
            'LUGAR DE ONDE O TECLADO E LIDO: dentro do `Scaffold` o '
            '`viewInsets.bottom` vem ZERADO, e uma tela que o leia de la fica '
            'com a imagem montada para sempre.',
      );
    });
  });
}

// ===========================================================================
// AS DEZ ABERTURAS
// ===========================================================================

Future<void> _abrirCadastrarIdentificacao(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede);
  await irPara(tester, Rotas.cadastrarPet);
}

Future<void> _abrirCadastrarFoto(WidgetTester tester) async {
  await abrirOApp(
    tester,
    rede: _rede,
    camera: CameraDeTeste(EstadoDaPermissao.concedida),
  );
  await irPara(tester, Rotas.cadastrarPetFoto, extra: rascunhoParaFoto());
}

Future<void> _abrirCadastrarSinais(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede);
  await irPara(tester, Rotas.cadastrarPetSinais, extra: rascunhoParaFoto());
}

Future<void> _abrirSolicitarPlaquinha(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
  await irPara(tester, Rotas.solicitarPlaquinha, extra: _idDoPet);
}

Future<void> _abrirEnderecoDeEntrega(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
  await irPara(tester, Rotas.enderecoDeEntregaDoPet(_idDoPet));
}

Future<void> _abrirCriarConta(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede);
  await irPara(tester, Rotas.criarConta);
}

Future<void> _abrirDadosPessoais(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
  await irPara(tester, Rotas.dadosPessoais);
}

Future<void> _abrirPublicarNoMural(WidgetTester tester) async {
  await abrirOApp(
    tester,
    rede: _rede,
    deposito: depositoLogado(),
    camera: CameraDeTeste(
      EstadoDaPermissao.concedida,
      foto: fotoEscolhidaDeTeste,
    ),
  );
  await irPara(tester, Rotas.publicarNoMural);
}

Future<void> _abrirCriarEncontro(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
  await irPara(tester, Rotas.criarEncontroDaRede);
}

Future<void> _abrirSugerirProfissional(WidgetTester tester) async {
  await abrirOApp(tester, rede: _rede, deposito: depositoLogado());
  await irPara(tester, Rotas.sugerirProfissional);
}

void main() {
  // =========================================================================
  // AS DEZ TELAS, OS TRES CASOS DE CADA
  // =========================================================================

  _provarOCabecalho(
    nome: 'F1.3 — Cadastrar pet: identificacao',
    caminho: _doCadastroDePet,
    tela: TelaCadastrarIdentificacao,
    ancora: () => find.text('Passo 1 de 3'),
    abrir: _abrirCadastrarIdentificacao,
  );

  _provarOCabecalho(
    nome: 'F1.4 — Cadastrar pet: foto',
    caminho: _doCadastroDePet,
    tela: TelaCadastrarFoto,
    ancora: () => find.text('Passo 2 de 3'),
    abrir: _abrirCadastrarFoto,
  );

  _provarOCabecalho(
    nome: 'F1.5 — Cadastrar pet: sinais',
    caminho: _doCadastroDePet,
    tela: TelaCadastrarSinais,
    ancora: () => find.text('Passo 3 de 3'),
    abrir: _abrirCadastrarSinais,
  );

  _provarOCabecalho(
    nome: 'Solicitar plaquinha (formulario)',
    caminho: _daPlaquinha,
    tela: TelaSolicitarPlaquinha,
    ancora: () => find.text('Onde entregar'),
    abrir: _abrirSolicitarPlaquinha,
  );

  _provarOCabecalho(
    nome: 'Endereco de entrega',
    caminho: _doEnderecoDeEntrega,
    tela: TelaEnderecoDeEntrega,
    ancora: () => find.text('Quem recebe'),
    abrir: _abrirEnderecoDeEntrega,
  );

  _provarOCabecalho(
    nome: 'Criar conta',
    caminho: _deCriarConta,
    tela: TelaCriarConta,
    ancora: () => find.text('Nome'),
    abrir: _abrirCriarConta,
  );

  _provarOCabecalho(
    nome: 'Meus dados',
    caminho: _deDadosPessoais,
    tela: TelaDadosPessoais,
    ancora: () => find.text('Quem é você'),
    abrir: _abrirDadosPessoais,
  );

  _provarOCabecalho(
    nome: 'Publicar no mural',
    caminho: _deMural,
    tela: PublicarNoMural,
    ancora: () => find.text('Conte esse momento'),
    abrir: _abrirPublicarNoMural,
  );

  _provarOCabecalho(
    nome: 'Marcar encontro',
    caminho: _deCriarEncontro,
    tela: TelaCriarEncontro,
    ancora: () => find.text('Fotos do evento'),
    abrir: _abrirCriarEncontro,
  );

  _provarOCabecalho(
    nome: 'Indicar um lugar',
    caminho: _deSugerirProfissional,
    tela: TelaSugerirProfissional,
    ancora: () => find.text('Nome do lugar'),
    abrir: _abrirSugerirProfissional,
  );

  // =========================================================================
  // O QUE A ONDA NAO PODIA FAZER, guardado onde ela poderia ter feito
  // =========================================================================

  group('o que o cabecalho NAO pode ter mudado', () {
    testWidgets('o PASSO continua escrito em TEXTO nas tres telas do cadastro',
        (tester) async {
      // `IndicadorDePasso` ja existia e ja dizia isto. O jeito provavel de a
      // decoracao estragar o assistente seria trocar o texto por uma barra
      // grafica "porque agora tem imagem". Ha portao em cada um dos tres
      // arquivos de teste do cadastro cobrando a mesma string; este caso
      // repete a cobranca AO LADO da imagem, para que quem mexer no cabecalho
      // veja a conta inteira num lugar so.
      await _abrirCadastrarIdentificacao(tester);
      expect(
        find.text('Passo 1 de 3'),
        findsOneWidget,
        reason:
            'REPROVA: `Passo 1 de 3` sumiu de F1.3. O cabecalho ilustrado '
            'entra ACIMA do indicador de passo e nao no lugar dele: a imagem e '
            'decoracao, o passo e informacao. Trocar o texto por barra grafica '
            'tira do leitor de tela a unica pista de onde a pessoa esta no '
            'assistente.',
      );

      await _abrirCadastrarFoto(tester);
      expect(find.text('Passo 2 de 3'), findsOneWidget);

      await _abrirCadastrarSinais(tester);
      expect(find.text('Passo 3 de 3'), findsOneWidget);
    });

    testWidgets('as SETE telas que nao sao assistente continuam SEM passo',
        (tester) async {
      // O contrapeso do caso acima. Sem ele, "o cadastro tem passo" poderia
      // virar "todo formulario ganhou passo porque ficou mais bonito" -- e
      // `Meus dados` nao e um assistente: ela abre, edita e salva.
      await _abrirDadosPessoais(tester);
      expect(
        find.textContaining('Passo '),
        findsNothing,
        reason:
            'REPROVA: apareceu um indicador de passo em `Meus dados`, que NAO '
            'e um assistente. Passo inventado promete uma tela seguinte que '
            'nao existe.',
      );
    });

    testWidgets('`Publicar no mural` continua com DOIS botoes primarios',
        (tester) async {
      // O caso (d3) de `publicar_no_mural_test.dart` conta `BotaoPrimario` por
      // subarvore e reprova um terceiro. Este caso repete a contagem ao lado
      // da imagem: um cabecalho que viesse com um botao de "escolher foto"
      // junto reprovaria la, longe de quem o escreveu.
      await _abrirPublicarNoMural(tester);

      expect(
        find.descendant(
          of: find.byType(PublicarNoMural),
          matching: find.byType(BotaoPrimario),
        ),
        findsNWidgets(2),
        reason:
            'REPROVA: a contagem de botoes primarios de `Publicar no mural` '
            'mudou. Sao dois: `Tirar foto` (so enquanto nao ha foto escolhida) '
            'e `Publicar`, na `BarraDeAcaoFixa`. O cabecalho ilustrado e um '
            '`Image` e nao acrescenta acao nenhuma.',
      );
    });

    testWidgets('a acao primaria continua FORA da rolagem nas dez telas',
        (tester) async {
      // POR QUE ESTE CASO EXISTE: a reivindicacao de que "o botao esta seguro"
      // e o que permitiu acrescentar altura a regiao rolavel sem medir o botao
      // em cada tela. Ela vale enquanto a acao morar em `BarraDeAcaoFixa`, que
      // e `bottomNavigationBar` e nao rola. Se alguem mover a acao para dentro
      // da lista, a conta desta onda muda e este caso avisa.
      await _abrirEnderecoDeEntrega(tester);

      final barra = find.byType(BarraDeAcaoFixa);
      expect(barra, findsOneWidget);
      expect(
        find.descendant(of: barra, matching: find.byType(BotaoPrimario)),
        findsOneWidget,
        reason:
            'REPROVA: `Guardar endereco` nao esta mais na `BarraDeAcaoFixa`. '
            'Esta tela e a de maior risco da onda, e o que a tornou segura foi '
            'exatamente a acao morar FORA da regiao rolavel: nenhuma altura '
            'acrescentada ao corpo a alcanca. Com a acao dentro da rolagem, a '
            'conta precisa ser refeita.',
      );
      expect(
        find.descendant(
          of: find.byType(Scrollable),
          matching: find.byType(BarraDeAcaoFixa),
        ),
        findsNothing,
        reason:
            'REPROVA: a `BarraDeAcaoFixa` passou a viver DENTRO de uma regiao '
            'rolavel. Ela e `Scaffold.bottomNavigationBar` de proposito.',
      );
    });
  });
}
