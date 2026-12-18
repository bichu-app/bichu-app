// OS QUADROS DA FOLHA DE COMPONENTES (17/12/2026): o que so existe POR CIMA
// de uma tela.
//
// NAO e um arquivo de teste. Dialogo, folha de baixo, snackbar, menu e pagina
// inteira nao cabem numa linha de prancha: eles se medem pela janela. Cada
// quadro e uma janela de celular (390 x 844 dp) com o componente ABERTO pelo
// caminho real (`showModalBottomSheet`, `mostrarFolhaDestrutiva`, o toque no
// proprio seletor), e o nome escrito numa calha a esquerda, fora da janela.

import 'package:bichu/api/api_client.dart';
import 'package:bichu/api/auth_api.dart';
import 'package:bichu/api/reautenticacao.dart';
import 'package:bichu/config/app_config.dart';
import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/theme/bichu_colors.dart';
import 'package:bichu/theme/bichu_tokens.g.dart';
import 'package:bichu/widgets/acoes_de_criar_flutuantes.dart';
import 'package:bichu/widgets/barra_de_listagem.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:bichu/widgets/casca_da_pagina_interna.dart';
import 'package:bichu/widgets/folha_de_senha.dart';
import 'package:bichu/widgets/folha_destrutiva.dart';
import 'package:bichu/widgets/imagem_da_rede.dart';
import 'package:bichu/widgets/recorte_de_imagem.dart';
import 'package:bichu/widgets/seletor_de_lista.dart';
import 'package:bichu/widgets/visualizador_de_imagem.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';

import 'apoio_de_previa.dart';
import 'bancada.dart';
import 'tema_do_retrato.dart';
import 'pranchas_dos_widgets.dart';

void _nada() {}

/// Um quadro: uma janela de celular com algo aberto por cima.
class Quadro {
  const Quadro({
    required this.arquivo,
    required this.nome,
    required this.estado,
    required this.abrir,
    this.nota,
    this.fundo,
    this.assenta = true,
  });

  final String arquivo;
  final String nome;
  final String estado;
  final String? nota;

  /// A tela de baixo. Ausente, uma tela neutra com titulo e um paragrafo.
  final WidgetBuilder? fundo;

  /// Abre o componente pelo caminho real, a partir do contexto da tela.
  final Future<void> Function(WidgetTester tester, BuildContext contexto) abrir;

  /// Falso quando o quadro tem animacao que nao para (indicador de progresso).
  final bool assenta;
}

const Key _chaveDoFundo = ValueKey<String>('folha/quadro/fundo');

class _FundoNeutro extends StatelessWidget {
  const _FundoNeutro();

  @override
  Widget build(BuildContext context) {
    final textos = Theme.of(context).textTheme;
    final cores = BichuColors.of(context).cores;
    return Scaffold(
      appBar: AppBar(title: const Text('Tela de baixo')),
      body: ListView(
        padding: const EdgeInsets.all(BichuEspaco.e4),
        children: <Widget>[
          Text('Conteúdo da tela', style: textos.titleLarge),
          const SizedBox(height: BichuEspaco.e2),
          Text(
            'Este texto existe só para o véu e a sombra do que abre por cima '
            'terem o que cobrir.',
            style: textos.bodyLarge?.copyWith(color: cores.textSecondary),
          ),
          const SizedBox(height: BichuEspaco.e6),
          const BotaoPrimario(rotulo: 'Ação da tela', aoTocar: _nada),
        ],
      ),
    );
  }
}

/// Monta a janela, abre o componente e captura.
Future<void> pintarOQuadro(WidgetTester tester, Quadro quadro) async {
  prepararAJanela(
    tester,
    largura: larguraDaCalha + larguraDoCelular,
    altura: alturaDoCelular,
    densidade: densidadeDasPranchas,
  );

  final fundo = quadro.fundo;
  final nota = quadro.nota;
  TextStyle da(double tamanho, FontWeight peso, Color cor) => TextStyle(
    fontFamily: 'Inter',
    fontSize: tamanho,
    height: 1.3,
    fontWeight: peso,
    color: cor,
    decoration: TextDecoration.none,
  );

  await tester.pumpWidget(
    Directionality(
      textDirection: TextDirection.ltr,
      child: ColoredBox(
        color: const Color(0xFFFFFFFF),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            SizedBox(
              width: larguraDaCalha,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 14, 10, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      quadro.nome,
                      style: da(13, FontWeight.w700, const Color(0xFF1C1B19)),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      quadro.estado,
                      style: da(12, FontWeight.w500, const Color(0xFF4B4944)),
                    ),
                    if (nota != null) ...<Widget>[
                      const SizedBox(height: 4),
                      Text(
                        nota,
                        style: da(
                          10.5,
                          FontWeight.w400,
                          const Color(0xFF67655D),
                        ),
                      ),
                    ],
                    const SizedBox(height: 10),
                    Text(
                      'tema: $temaPedido\njanela de 390 x 844 dp',
                      style: da(10.5, FontWeight.w400, const Color(0xFF67655D)),
                    ),
                  ],
                ),
              ),
            ),
            // A JANELA DO CELULAR. O `MediaQuery` diz ao app de dentro que a
            // tela e so esta, sem a calha.
            SizedBox(
              width: larguraDoCelular,
              height: alturaDoCelular,
              child: MediaQuery(
                data: const MediaQueryData(
                  size: Size(larguraDoCelular, alturaDoCelular),
                  devicePixelRatio: densidadeDasPranchas,
                ),
                child: MaterialApp(
                  debugShowCheckedModeBanner: false,
                  theme: temaDaFolha(),
                  // O mesmo idioma que `BichuApp` instala: sem isto o calendario e os
                  // rotulos do Material saem em ingles, e o app nunca os pinta assim.
                  localizationsDelegates: GlobalMaterialLocalizations.delegates,
                  supportedLocales: const <Locale>[Locale('pt', 'BR')],
                  home: Builder(
                    key: _chaveDoFundo,
                    builder: fundo ?? (_) => const _FundoNeutro(),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );
  await tester.pump();

  final contexto = tester.element(find.byKey(_chaveDoFundo));
  await quadro.abrir(tester, contexto);
  await deixarAsImagensChegarem(tester, assentar: quadro.assenta);
  if (!quadro.assenta) {
    await tester.pump(const Duration(milliseconds: 600));
  }

  await capturar(tester, subpasta: 'componentes', nome: quadro.arquivo);
}

Future<void> _esperarAbrir(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 700));
}

/// O contexto DE DENTRO do `Scaffold` da tela de baixo (para o snackbar).
BuildContext _dentroDaTela(WidgetTester tester) =>
    tester.element(find.byType(ListView).first);

List<Quadro> todosOsQuadros() => <Quadro>[
  Quadro(
    arquivo: 'quadro-01-folha-do-tema',
    nome: 'showModalBottomSheet',
    estado: 'folha de baixo do tema',
    nota: 'tema: bottomSheetTheme, com a alça do Material',
    abrir: (tester, contexto) async {
      showModalBottomSheet<void>(
        context: contexto,
        builder: (c) => SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              ListTile(
                leading: const Icon(Icons.photo_camera_outlined),
                title: const Text('Tirar foto'),
                onTap: _nada,
              ),
              ListTile(
                leading: const Icon(Icons.photo_library_outlined),
                title: const Text('Escolher da galeria'),
                onTap: _nada,
              ),
              const SizedBox(height: BichuEspaco.e4),
            ],
          ),
        ),
      );
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-02-folha-destrutiva',
    nome: 'FolhaDestrutiva',
    estado: 'aberta',
    nota: 'lib/widgets/folha_destrutiva.dart, por mostrarFolhaDestrutiva',
    abrir: (tester, contexto) async {
      mostrarFolhaDestrutiva(
        contexto,
        titulo: 'Excluir o cadastro do Tobias?',
        corpo: 'O cadastro sai do Bichu e não dá para desfazer.',
        oQueSome: const <String>[
          'As fotos e os dados do Tobias',
          'O vínculo com a plaquinha',
          'O histórico de avisos',
        ],
        rotuloDeConfirmar: 'Excluir cadastro',
        rotuloAcessivelDeConfirmar: 'Excluir o cadastro do Tobias',
        aoConfirmar: () async {},
      );
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-03-seletor-de-lista-aberto',
    nome: 'SeletorDeLista',
    estado: 'lista aberta',
    nota: 'aberta pelo toque no próprio seletor',
    fundo: (_) => Scaffold(
      appBar: AppBar(title: const Text('Cadastrar pet')),
      body: Padding(
        padding: const EdgeInsets.all(BichuEspaco.e4),
        child: SeletorDeLista(
          rotulo: 'Raça',
          itens: racasDaFolha,
          selecionado: 'labrador',
          aoSelecionar: (_) {},
        ),
      ),
    ),
    abrir: (tester, contexto) async {
      await tester.tap(find.text('Labrador'));
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-04-folha-de-filtros',
    nome: 'Folha de filtros',
    estado: 'filtro e ordenação',
    nota: 'lib/widgets/barra_de_listagem.dart, por abrirFolhaDeFiltros',
    abrir: (tester, contexto) async {
      abrirFolhaDeFiltros(
        contexto,
        aoAplicar: (_) {},
        filtro: filtroDaFolha(especie: 'dog'),
        ordenacao: ordenacaoDaFolha(),
      );
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-05-acoes-de-criar-abertas',
    nome: 'AcoesDeCriarFlutuantes',
    estado: 'folha de mais opções aberta',
    nota: 'lib/widgets/acoes_de_criar_flutuantes.dart',
    fundo: (_) => Scaffold(
      appBar: AppBar(title: const Text('Pets')),
      body: const SizedBox.expand(),
      floatingActionButton: AcoesDeCriarFlutuantes(
        principal: const OpcaoDeCriar(
          icone: Icons.campaign_outlined,
          rotulo: 'Avisar que sumiu',
          aoTocar: _nada,
        ),
        rotuloDasOutras: 'Mais opções',
        tituloDaFolha: 'O que você quer fazer',
        outras: const <OpcaoDeCriar>[
          OpcaoDeCriar(
            icone: Icons.visibility_outlined,
            rotulo: 'Avisar que achei um pet',
            aoTocar: _nada,
          ),
          OpcaoDeCriar(
            icone: Icons.pets_outlined,
            rotulo: 'Cadastrar pet',
            aoTocar: _nada,
          ),
        ],
      ),
    ),
    abrir: (tester, contexto) async {
      await tester.tap(find.byTooltip('Mais opções'));
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-06-folha-de-senha',
    nome: 'FolhaDeSenha',
    estado: 'aberta, vazia',
    nota: 'lib/widgets/folha_de_senha.dart, por mostrarFolhaDeSenha',
    abrir: (tester, contexto) async {
      mostrarFolhaDeSenha(
        contexto,
        auth: AuthApi(ApiClient(config: AppConfig.instancia)),
        escopo: EscopoDeReautenticacao.exclusaoDaConta,
      );
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-07-snackbar',
    nome: 'SnackBar',
    estado: 'só texto',
    nota: 'tema: snackBarTheme',
    abrir: (tester, contexto) async {
      ScaffoldMessenger.of(_dentroDaTela(tester))
          .showSnackBar(const SnackBar(content: Text('Código copiado.')));
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-08-snackbar-com-acao',
    nome: 'SnackBar',
    estado: 'com ação',
    nota: 'tema: snackBarTheme',
    abrir: (tester, contexto) async {
      ScaffoldMessenger.of(_dentroDaTela(tester)).showSnackBar(
        SnackBar(
          content: const Text('A publicação foi removida.'),
          action: SnackBarAction(label: 'Desfazer', onPressed: _nada),
        ),
      );
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-09-dialogo-do-tema',
    nome: 'AlertDialog',
    estado: 'título, corpo e duas ações',
    nota:
        'tema: sem dialogTheme. O app NÃO abre diálogo hoje: zero '
        'showDialog e zero AlertDialog em lib/.',
    abrir: (tester, contexto) async {
      showDialog<void>(
        context: contexto,
        builder: (c) => AlertDialog(
          title: const Text('Sair da conta?'),
          content: const Text('Você pode entrar de novo quando quiser.'),
          actions: <Widget>[
            TextButton(onPressed: _nada, child: const Text('Cancelar')),
            FilledButton(onPressed: _nada, child: const Text('Sair')),
          ],
        ),
      );
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-10-calendario-do-tema',
    nome: 'showDatePicker',
    estado: 'calendário',
    nota: 'tema: sem datePickerTheme. Usado em criar encontro.',
    abrir: (tester, contexto) async {
      showDatePicker(
        context: contexto,
        initialDate: DateTime(2026, 12, 19),
        firstDate: DateTime(2026, 12, 17),
        lastDate: DateTime(2027, 12, 17),
        helpText: 'Quando começa',
      );
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-11-relogio-do-tema',
    nome: 'showTimePicker',
    estado: 'relógio',
    nota: 'tema: sem timePickerTheme. Usado em criar encontro.',
    abrir: (tester, contexto) async {
      showTimePicker(
        context: contexto,
        initialTime: const TimeOfDay(hour: 9, minute: 30),
        helpText: 'Quando começa',
      );
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-12-menu-do-tema',
    nome: 'PopupMenuButton',
    estado: 'menu aberto',
    nota: 'tema: sem popupMenuTheme. Usado no Mural e no perfil.',
    fundo: (_) => Scaffold(
      appBar: AppBar(
        title: const Text('Publicação'),
        actions: <Widget>[
          PopupMenuButton<String>(
            tooltip: 'Mais ações',
            itemBuilder: (_) => const <PopupMenuEntry<String>>[
              PopupMenuItem<String>(value: 'e', child: Text('Editar')),
              PopupMenuItem<String>(value: 'r', child: Text('Remover')),
              PopupMenuItem<String>(value: 'd', child: Text('Denunciar')),
            ],
          ),
        ],
      ),
      body: const SizedBox.expand(),
    ),
    abrir: (tester, contexto) async {
      await tester.tap(find.byTooltip('Mais ações'));
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-13-visualizador-de-imagem',
    nome: 'VisualizadorDeImagem',
    estado: 'duas fotos, na primeira',
    nota: 'lib/widgets/visualizador_de_imagem.dart, por abrirVarias',
    abrir: (tester, contexto) async {
      VisualizadorDeImagem.abrirVarias(
        contexto,
        urls: <String>[foto('post-mural-1.webp'), foto('post-mural-2.webp')],
        textoAlternativo: 'Passeio no parque',
      );
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-14-folha-de-recorte',
    nome: 'FolhaDeRecorte',
    estado: 'recorte da foto de usuário',
    nota:
        'lib/widgets/recorte_de_imagem.dart, com a mesma chamada de '
        'showModalBottomSheet que ajustarAFoto faz',
    abrir: (tester, contexto) async {
      ImagemParaRecortar? imagem;
      await tester.runAsync(() async {
        imagem = await abrirAImagemParaRecortar(
          fotoLocalDaFolha('avatar-1.webp'),
        );
      });
      final aberta = imagem;
      if (aberta == null) {
        throw StateError(
          'REPROVA: a foto do recorte nao abriu. O quadro sairia vazio.',
        );
      }
      if (!contexto.mounted) return;
      showModalBottomSheet<RecorteDaFoto>(
        context: contexto,
        isScrollControlled: true,
        useSafeArea: true,
        enableDrag: false,
        showDragHandle: false,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(BichuRaio.xl),
          ),
        ),
        builder: (c) => FolhaDeRecorte(
          imagem: aberta,
          formato: FormatoDoRecorte.fotoDeUsuario,
          titulo: TextosDoRecorte.titulo,
        ),
      );
      await _esperarAbrir(tester);
    },
  ),
  Quadro(
    arquivo: 'quadro-15-pagina-interna-com-capa',
    nome: 'CascaDaPaginaInterna',
    estado: 'no topo, com capa',
    nota: 'lib/widgets/casca_da_pagina_interna.dart',
    fundo: _paginaInterna,
    abrir: (tester, contexto) async {},
  ),
  Quadro(
    arquivo: 'quadro-16-pagina-interna-rolada',
    nome: 'CascaDaPaginaInterna',
    estado: 'rolada, com a barra',
    nota: 'a barra de topo aparece quando a capa sai da tela',
    fundo: _paginaInterna,
    abrir: (tester, contexto) async {
      await tester.drag(find.byType(ListView), const Offset(0, -420));
      await _esperarAbrir(tester);
    },
  ),
];

Widget _paginaInterna(BuildContext contexto) {
  final textos = Theme.of(contexto).textTheme;
  final cores = BichuColors.of(contexto).cores;
  return CascaDaPaginaInterna(
    nome: 'Encontro na praça',
    prefixoAnunciado: 'Encontro',
    aoVoltar: _nada,
    filhos: <Widget>[
      ImagemDaRede(
        url: foto('encontro-na-praca.webp'),
        descricao: 'Encontro na praça',
        proporcao: 16 / 9,
        raio: 0,
      ),
      Padding(
        padding: const EdgeInsets.all(BichuEspaco.e4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text('Encontro na praça', style: textos.headlineSmall),
            const SizedBox(height: BichuEspaco.e2),
            Text(
              'Sábado, 19 de dezembro, 9h',
              style: textos.bodyLarge?.copyWith(color: cores.textSecondary),
            ),
            const SizedBox(height: BichuEspaco.e4),
            for (var i = 0; i < 8; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: BichuEspaco.e4),
                child: Text(
                  'Traga água, guia e saquinho. O encontro é aberto para '
                  'quem mora no bairro e para quem está de passagem.',
                  style: textos.bodyLarge,
                ),
              ),
          ],
        ),
      ),
    ],
  );
}
