import '../../widgets/arrastar_para_atualizar.dart';

import 'dart:async';

import 'package:flutter/material.dart';

import '../../api/falhas.dart';
import '../../api/mensagens_de_erro.dart';
import '../../api/modelos_loja.dart';
import '../../dispositivo/saida_do_app.dart';
import '../../escopo.dart';
import '../../theme/bichu_colors.dart';
import '../../theme/sistema_visual.dart';
import '../../theme/bichu_tokens.g.dart';
import '../../widgets/barra_de_listagem.dart';
import '../../widgets/carrossel_de_fotos.dart';
import '../../widgets/faixa_de_aviso.dart';
import '../../widgets/listagem_preservada.dart';
import '../../widgets/rodape_da_paginacao.dart';
import '../casca_com_abas.dart';

/// `Loja` — a vitrine curada que leva a loja do parceiro.
class VitrineDaLoja extends StatefulWidget {
  const VitrineDaLoja({super.key});

  /// O vazio **sem nenhum recorte**: a vitrine ainda nao tem produto.
  static const String tituloDoVazio = 'A Loja está sendo montada';

  static const String explicacaoDoVazio =
      'O Bichu está escolhendo a dedo os produtos que valem a pena para o seu '
      'pet. Quando os primeiros entrarem, eles aparecem nesta lista.';

  /// O vazio **depois de recortar**.
  static const String tituloDoVazioFiltrado = 'Nada com esse recorte';

  static const String explicacaoDoVazioFiltrado =
      'Tente outra palavra ou tire o filtro para ver mais produtos.';

  /// O aviso que a Loja inteira carrega, e ele nao e opcional.
  static const String avisoDeQueNaoSomosOVendedor =
      'A compra é feita no site do parceiro. O Bichu não é o vendedor e não '
      'controla preço, estoque nem entrega.';

  /// O que a linha de preco diz quando o preco venceu.
  static const String precoNaoConfirmado =
      'Preço não confirmado, veja no site do parceiro';

  /// Quando o aparelho nao abre o link.
  static const String falhaAoAbrirOLink = 'Não conseguimos abrir o link.';

  static const String rotuloDeAtualizar = 'Atualizar';

  /// O CONVITE DA VITRINE, **redacao do cliente (22/10/2026), literal**: *"Na
  /// pagina da loja inclua a frase: Ajude a mantermos o Bichu gratuito e ainda
  /// ganhe descontos comprando em nossas lojas parceiras.
  static const String conviteDaVitrine =
      'Ajude a mantermos o Bichu gratuito e ainda ganhe descontos comprando '
      'em nossas lojas parceiras.';

  /// O cupom, e **o rotulo e meu** -- ele deu o codigo (`bichu`), nao a frase
  /// que o apresenta.
  static const String rotuloDoCupom = 'Cupom de desconto';
  static const String codigoDoCupom = 'bichu';

  /// A INDICACAO QUE A LOJA PRECISA DECLARAR, e ela tem de ser verdadeira NOS
  /// DOIS ESTADOS -- com comissao e sem comissao.
  ///
  /// **POR QUE A FRASE DIZ `podem` E NAO `recebemos`.** Em 02/11/2026 o
  /// cliente decidiu que a Loja e vitrine de lojas externas pelo programa de
  /// afiliados delas, e nenhum link da vitrine rende comissao AINDA. No dia em
  /// que o primeiro render, ninguem vai voltar a esta linha para reescrever a
  /// frase -- entao ela declara a REGRA e nao o estado. "Recebemos comissao"
  /// seria falso hoje; "nao recebemos nada" ficaria falso no dia do primeiro
  /// link. As duas metades da frase sao verdadeiras nos dois estados: a
  /// primeira porque e modal, e a segunda porque quem define o valor e o
  /// parceiro, com ou sem indicacao nossa.
  ///
  /// NAO PROMETE MECANISMO: sem percentual, sem nome de rede de afiliados, e
  /// sem dizer que a indicacao mexe no que a pessoa paga (nao mexe).
  ///
  /// **A CLAUSULA INTEIRA MORA NOS TERMOS**, item 13 de
  /// `web/src/conteudo/juridico/termos.md`. Esta frase existe porque quem toca
  /// em `Compre agora` nao leu os termos, e declaracao enterrada em texto
  /// legal nao alcanca quem clica.
  ///
  /// **ELA MORA AQUI E E DESENHADA NA PAGINA DO PRODUTO**
  /// (`produto_da_loja.dart`), acima do botao de saida. A redacao fica nesta
  /// classe porque e aqui que vivem os textos da `Loja` inteira.
  ///
  /// **POR QUE ELA NAO ESTA NA VITRINE, E ISSO FOI MEDIDO E NAO ESCOLHIDO.**
  /// O lugar natural seria o bloco `_ConviteComCupom`, a peca que JA esta
  /// desenhada no topo da vitrine. Nao cabe: o bloco tem teto de 88 dp
  /// APROVADO PELO CLIENTE (`loja_cupom_chamativo_test.dart`, grupo `o bloco
  /// do convite cabe no orcamento da dobra`), hoje custa 72 dp, e sobram 16 --
  /// menos que uma linha de `bodySmall`. Com a frase ali, o bloco estourou o
  /// teto nas duas larguras (375 e 412 dp) e ainda derrubou
  /// `loja_carrossel_nao_sai_test`, empurrando o cartao para fora do alcance
  /// do toque. O proprio caso diz o que fazer: *"se a peca precisa de mais
  /// espaco, a conversa e com o cliente: o teto nao se sobe para o teste ficar
  /// verde"*. Entao a vitrine e PERGUNTA FECHADA para ele, e nao conserto meu.
  ///
  /// **NAO E O AVISO DE 17/10.** `avisoDeQueNaoSomosOVendedor` saiu da tela
  /// por pedido do cliente e TRES casos reprovam se ele voltar; esta e outra
  /// afirmacao, e ela nao recria nenhuma faixa de aviso.
  static const String avisoDeComissaoPorIndicacao =
      'Alguns links da Loja podem render comissão ao Bichu. Quem paga a '
      'comissão é o parceiro, e ela não muda o que você paga.';

  /// O grupo de ESPECIE do filtro (Trello do cliente, 18/12/2026: *"add campo
  /// de cachorro ou gato"*). O servidor ja recorta por `species`
  /// (`listStoreItems`); as duas opcoes sao as que o cliente pediu, com os
  /// codigos de `Species` do contrato.
  static const String tituloDaEspecie = 'Espécie';

  static const List<OpcaoDeRecorte> opcoesDeEspecie = <OpcaoDeRecorte>[
    OpcaoDeRecorte(codigo: 'dog', rotulo: 'Cachorro'),
    OpcaoDeRecorte(codigo: 'cat', rotulo: 'Gato'),
  ];

  /// A frase do fim da lista (paragrafo 11.20), no plural e no singular.
  static String fimDaLista(int total) => total == 1
      ? 'Você viu o único produto da vitrine.'
      : 'Você viu todos os $total produtos da vitrine.';

  /// Quando a pagina seguinte nao chega.
  static const String falhaAoCarregarMais =
      'Não foi possível carregar mais produtos.';

  @override
  State<VitrineDaLoja> createState() => _VitrineDaLojaState();
}

enum _Fase { carregando, lista, falha }

class _VitrineDaLojaState extends State<VitrineDaLoja>
    with PublicaAAtualizacao {
  /// A BUSCA QUE O ARRASTO REFAZ (cliente, 18/10/2026).
  @override
  Future<void> aoArrastarParaAtualizar() => _carregar();

  _Fase _fase = _Fase.carregando;
  RecorteDaLoja _recorte = const RecorteDaLoja();
  PaginaDaLoja? _pagina;
  String? _textoDaFalha;

  TaxonomiaDaLoja _taxonomia = TaxonomiaDaLoja.vazia;

  final List<ItemDaLoja> _itens = <ItemDaLoja>[];

  /// A MESMA politica de `Pets`, `Rede` e `Comunidade`: voltar a aba dentro da
  /// validade devolve a lista que ja estava na tela, sem ir a rede e sem
  /// passar pelo esqueleto.
  ///
  /// O teto e o de CAPA, o mesmo da agenda: o cartao da vitrine abre com o
  /// carrossel de fotos, e nao com miniatura.
  final PreservacaoDaListagem _preservacao =
      PreservacaoDaListagem(teto: tetoDeItensPreservadosComCapa);

  /// A assinatura da pergunta que [recorte] faz.
  ///
  /// **Sem referencia da conta**: a vitrine nao ordena nem recorta por regiao,
  /// entao mudar o endereco cadastrado nao envelhece esta lista.
  String _assinaturaDe(RecorteDaLoja recorte) => assinaturaDaListagem(
        pergunta: recorte.query,
        referencia: null,
      );

  bool _carregandoMais = false;

  String? _falhaDeMais;

  final TextEditingController _buscaControlador = TextEditingController();

  bool _visivel = false;
  bool _cargaAgendada = false;

  @override
  void dispose() {
    _buscaControlador.dispose();
    super.dispose();
  }

  /// Quando a tela volta a aparecer, pelo mesmo mecanismo de `Perto`: devolve
  /// o que estava preservado, e so recarrega quando a preservacao nao vale
  /// (primeira visita, lista vazia ou em falha, validade vencida, teto
  /// estourado, pergunta trocada).
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!TickerMode.valuesOf(context).enabled) {
      _visivel = false;
      return;
    }
    if (_visivel) return;
    _visivel = true;
    unawaited(_carregarTaxonomia());
    if (_preservacao.vale(
      itens: _itens.length,
      assinatura: _assinaturaDe(_recorte),
    )) {
      return;
    }
    _agendarCarga();
  }

  void _agendarCarga() {
    if (_cargaAgendada) return;
    _cargaAgendada = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _cargaAgendada = false;
      if (mounted) _carregar();
    });
  }

  Future<void> _carregarTaxonomia() async {
    if (!mounted || _taxonomia.categorias.isNotEmpty) return;
    final escopo = Escopo.of(context);
    try {
      final taxonomia = await escopo.loja.taxonomia();
      if (!mounted) return;
      setState(() => _taxonomia = taxonomia);
    } on FalhaDeChamada catch (_) {
      // Silencio deliberado: o filtro de categoria deixa de ser oferecido, e nada mais na tela depende disto.
    } on FormatException catch (erro) {
      debugPrint('Resposta da taxonomia fora do contrato: $erro');
    }
  }

  Future<void> _carregar() async {
    if (!mounted) return;
    final escopo = Escopo.of(context);
    final recorte = _recorte.pagina == 1 ? _recorte : _recorte.com(pagina: 1);
    _preservacao.descartar();
    SlotDaRolagem.maybeOf(context)?.aListaFoiDescartada();
    setState(() {
      _recorte = recorte;
      _fase = _Fase.carregando;
      _textoDaFalha = null;
      _falhaDeMais = null;
      _carregandoMais = false;
      _itens.clear();
    });

    try {
      final pagina = await escopo.loja.listar(recorte);
      if (!mounted) return;
      setState(() {
        _pagina = pagina;
        _itens
          ..clear()
          ..addAll(pagina.itens);
        _fase = _Fase.lista;
      });
      // A assinatura e a da pergunta QUE FOI FEITA, e nao a do recorte de
      // agora: resposta que chega depois de o recorte ter sido trocado nao
      // pode carimbar como atual a lista da pergunta antiga.
      _preservacao.marcar(_assinaturaDe(recorte));
    } on FalhaDeChamada catch (falha) {
      if (!mounted) return;
      setState(() {
        _textoDaFalha = MensagensDeErro.de(falha).texto;
        _pagina = null;
        _fase = _Fase.falha;
      });
    } on FormatException catch (erro) {
      if (!mounted) return;
      setState(() {
        _textoDaFalha = MensagensDeErro.servidorFora;
        _pagina = null;
        _fase = _Fase.falha;
      });
      debugPrint('Resposta da vitrine fora do contrato: $erro');
    }
  }

  void _trocarRecorte(RecorteDaLoja novo) {
    setState(() => _recorte = novo);
    _carregar();
  }

  Future<void> _carregarMais() async {
    if (!mounted || _carregandoMais) return;
    final atual = _pagina;
    if (atual == null) return;

    final escopo = Escopo.of(context);
    final proximo = _recorte.com(pagina: atual.pagina + 1);
    setState(() {
      _carregandoMais = true;
      _falhaDeMais = null;
    });

    try {
      final pagina = await escopo.loja.listar(proximo);
      if (!mounted) return;
      setState(() {
        _recorte = proximo;
        _pagina = pagina;
        _itens.addAll(pagina.itens);
        _carregandoMais = false;
      });
      _preservacao.marcar(_assinaturaDe(proximo));
    } on FalhaDeChamada catch (_) {
      if (!mounted) return;
      setState(() {
        _carregandoMais = false;
        _falhaDeMais = VitrineDaLoja.falhaAoCarregarMais;
      });
    } on FormatException catch (erro) {
      if (!mounted) return;
      setState(() {
        _carregandoMais = false;
        _falhaDeMais = VitrineDaLoja.falhaAoCarregarMais;
      });
      debugPrint('Resposta da vitrine fora do contrato: $erro');
    }
  }

  @override
  Widget build(BuildContext context) {
    final pagina = _pagina;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (pagina != null)
          BarraDeListagem(
            total: pagina.total,
            substantivo: const SubstantivoDaListagem(
              singular: 'produto',
              plural: 'produtos',
            ),
            busca: _controleDeBusca(),
            filtro: _controleDeFiltro(),
            ordenacao: _controleDeOrdenacao(pagina),
            aoAplicar: _aplicarAFolha,
          ),
        const _ConviteComCupom(),
        ..._corpo(),
      ],
    );
  }

  ControleDeBusca _controleDeBusca() {
    return ControleDeBusca(
      controlador: _buscaControlador,
      alcance: AlcanceDaBusca.servidor,
      rotulo: 'Buscar produto',
      termoAplicado: _recorte.termo,
      minimoDeCaracteres: 2,
      aoAplicar: (termo) => _trocarRecorte(
        _recorte.com(termo: termo, limparTermo: termo == null, pagina: 1),
      ),
    );
  }

  ControleDeFiltro _controleDeFiltro() {
    final subcategorias = _taxonomia.subcategoriasDe(_recorte.categoria);
    // AS SUBCATEGORIAS DE TODAS AS CATEGORIAS, e nao so as da aplicada: e o
    // que deixa a folha trocar o segundo nivel NA HORA em que a pessoa escolhe
    // a categoria la dentro (Trello do cliente, 18/12/2026).
    final porCategoria = <String, List<OpcaoDeRecorte>>{
      for (final c in _taxonomia.categorias)
        if (c.subcategorias.isNotEmpty)
          c.codigo: <OpcaoDeRecorte>[
            for (final s in c.subcategorias)
              OpcaoDeRecorte(codigo: s.codigo, rotulo: s.rotulo),
          ],
    };
    return ControleDeFiltro(
      grupos: <GrupoDeFiltro>[
        GrupoDeFiltro(
          chave: 'species',
          titulo: VitrineDaLoja.tituloDaEspecie,
          selecionado: _recorte.especie,
          opcoes: VitrineDaLoja.opcoesDeEspecie,
        ),
        if (_taxonomia.categorias.isNotEmpty)
          GrupoDeFiltro(
            chave: 'category',
            titulo: 'Categoria',
            selecionado: _recorte.categoria,
            opcoes: <OpcaoDeRecorte>[
              for (final c in _taxonomia.categorias)
                OpcaoDeRecorte(codigo: c.codigo, rotulo: c.rotulo),
            ],
          ),
        if (porCategoria.isNotEmpty)
          GrupoDeFiltro(
            chave: 'subcategory',
            titulo: 'Subcategoria',
            dependeDe: 'category',
            selecionado: _recorte.subcategoria,
            opcoes: <OpcaoDeRecorte>[
              for (final s in subcategorias)
                OpcaoDeRecorte(codigo: s.codigo, rotulo: s.rotulo),
            ],
            opcoesPorPai: porCategoria,
          ),
      ],
    );
  }

  void _aplicarAFolha(EscolhaDaFolha escolha) {
    final categoria = escolha.filtros['category'];
    final subcategoria = escolha.filtros['subcategory'];
    final especie = escolha.filtros['species'];
    _trocarRecorte(
      _recorte.com(
        categoria: categoria,
        limparCategoria: categoria == null,
        subcategoria: subcategoria,
        limparSubcategoria: subcategoria == null,
        especie: especie,
        limparEspecie: especie == null,
        ordem: OrdemDaLoja.porCodigo(escolha.ordem),
        pagina: 1,
      ),
    );
  }

  ControleDeOrdenacao _controleDeOrdenacao(PaginaDaLoja pagina) {
    return ControleDeOrdenacao(
      opcoes: <OpcaoDeRecorte>[
        for (final o in OrdemDaLoja.values)
          OpcaoDeRecorte(codigo: o.codigo, rotulo: o.rotulo),
      ],
      efetiva: pagina.ordemEfetiva.codigo,
    );
  }

  List<Widget> _corpo() {
    if (_fase == _Fase.carregando) {
      return const <Widget>[
        _EsqueletoDeItem(),
        SizedBox(height: BichuEspaco.e3),
        _EsqueletoDeItem(),
      ];
    }

    final pagina = _pagina;
    if (_fase == _Fase.falha || pagina == null) {
      return <Widget>[
        FaixaDeAviso(
          texto: _textoDaFalha ?? MensagensDeErro.servidorFora,
          rotuloDaAcao: VitrineDaLoja.rotuloDeAtualizar,
          aoTocarNaAcao: _carregar,
        ),
      ];
    }

    if (_itens.isEmpty) {
      return <Widget>[
        if (_recorte.temRecorte)
          const EstadoVazio(
            titulo: VitrineDaLoja.tituloDoVazioFiltrado,
            explicacao: VitrineDaLoja.explicacaoDoVazioFiltrado,
          )
        else
          const EstadoVazio(
            titulo: VitrineDaLoja.tituloDoVazio,
            explicacao: VitrineDaLoja.explicacaoDoVazio,
          ),
      ];
    }

    return <Widget>[
      for (var i = 0; i < _itens.length; i++) ...<Widget>[
        if (i > 0) const SizedBox(height: BichuEspaco.e3),
        CartaoDaLoja(item: _itens[i]),
      ],
      const SizedBox(height: espacoAcimaDoRodape),
      RodapeDaPaginacao(
        carregados: _itens.length,
        total: pagina.total,
        carregando: _carregandoMais,
        textoDaFalha: _falhaDeMais,
        fimDaLista: VitrineDaLoja.fimDaLista,
        aoPedirMais: _carregarMais,
      ),
    ];
  }
}

/// O cartao de um item da vitrine: **foto quadrada ao lado do titulo e de uma
/// descricao curta**, e o botao de saida embaixo.
///
/// Trello do cliente, 18/12/2026: *"ajustar o layout de como os produtos
/// aparecem, com foto quadrada e descricao menor, para ficar melhor na
/// listagem"*. Antes a foto era uma faixa de 160 dp na largura toda, que
/// cortava o produto (a imagem do painel e 1:1) e deixava um produto por tela.
///
/// **COLUNA UNICA, e nao grade de duas colunas**: o guia (`§12`) fixa a faixa
/// `compact` (ate 599 dp, todo celular) em coluna unica, e cartao em duas
/// colunas so a partir de 600 dp. A foto quadrada vai a ESQUERDA, que e o que
/// encurta o cartao sem cortar o produto.
class CartaoDaLoja extends StatelessWidget {
  const CartaoDaLoja({required this.item, super.key});

  final ItemDaLoja item;

  /// O lado da foto quadrada, em dp. 120 deixa 160 dp de texto a 360 dp de
  /// tela, e cabe as duas setas do carrossel (48 dp cada) com o contador entre
  /// elas.
  static const double ladoDaFoto = 120;

  /// Quantas linhas a descricao curta ocupa no cartao antes das reticencias.
  static const int linhasDaDescricao = 3;

  /// A descricao em UMA linha corrida: paragrafo vira espaco, porque o cartao
  /// mostra um trecho e a quebra de linha so gastaria as tres linhas.
  static String? descricaoCurta(ItemDaLoja item) {
    final bruto = item.resumo;
    if (bruto == null) return null;
    final corrido = bruto.replaceAll(RegExp(r'\s+'), ' ').trim();
    return corrido.isEmpty ? null : corrido;
  }

  /// O rotulo do botao de saida.
  static const String rotuloDeSaida = 'Compre agora';

  /// A afirmacao da mensagem de apoio que fica **acima do nome do produto**.
  static const String rotuloDePrecoDeReferencia = 'Preço de referência';

  /// `consultado em 14/03`, ou **nulo** quando o item nao tem data.
  static String? sufixoDaConsulta(ItemDaLoja item) {
    final data = item.consultadoEm;
    if (data == null) return null;
    return 'consultado em ${dataCurta(data)}';
  }

  /// O rotulo VISIVEL acima do nome do produto: a afirmacao e a data.
  static String rotuloDePrecoComData(ItemDaLoja item) {
    final sufixo = sufixoDaConsulta(item);
    if (sufixo == null) return rotuloDePrecoDeReferencia;
    return '$rotuloDePrecoDeReferencia, $sufixo';
  }

  /// O nome acessivel do no do preco: **a afirmacao junto do valor**.
  static String rotuloAcessivelDoPreco(ItemDaLoja item) {
    final valor = item.linhaDoPreco;
    final sufixo = sufixoDaConsulta(item);
    final partes = <String>[rotuloDePrecoDeReferencia, ?valor, ?sufixo];
    return partes.join(', ');
  }

  /// O nome acessivel do botao de saida: diz o produto e para onde leva.
  static String rotuloAcessivelDeSaida(ItemDaLoja item) =>
      '$rotuloDeSaida, ${item.titulo}, no site ${item.parceiro.nome}';

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final destino = item.destinoExterno;
    final fotos = item.fotosDoCartao;
    final descricao = CartaoDaLoja.descricaoCurta(item);

    return SistemaVisual.de(context).sombraDeCartao(Material(
      color: cores.surface,
      borderRadius: BorderRadius.circular(BichuRaio.lg),
      child: InkWell(
        onTap: destino == null
            ? null
            : () => sairDaLoja(context, item, destino),
        borderRadius: BorderRadius.circular(BichuRaio.lg),
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.all(BichuEspaco.e4),
          decoration: SistemaVisual.de(context).cartaoDe(BoxDecoration(
            borderRadius: BorderRadius.circular(BichuRaio.lg),
            border: Border.all(
              color: cores.outline,
              width: BichuBorda.hairline,
            ),
          ), semSombra: true),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  if (fotos.isNotEmpty) ...<Widget>[
                    SizedBox(
                      width: CartaoDaLoja.ladoDaFoto,
                      child: CarrosselDeFotos(
                        fotos: fotos,
                        titulo: item.titulo,
                        altura: CartaoDaLoja.ladoDaFoto,
                        largura: CartaoDaLoja.ladoDaFoto,
                      ),
                    ),
                    const SizedBox(width: BichuEspaco.e3),
                  ],
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          item.titulo,
                          style: textos.titleSmall,
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                        ),
                        if (descricao != null) ...<Widget>[
                          const SizedBox(height: BichuEspaco.e1),
                          Text(
                            descricao,
                            style: textos.bodySmall?.copyWith(
                              color: cores.textSecondary,
                            ),
                            maxLines: CartaoDaLoja.linhasDaDescricao,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
              if (destino != null) ...<Widget>[
                const SizedBox(height: BichuEspaco.e3),
                BotaoDeSaidaDaLoja(item: item, destino: destino),
              ],
            ],
          ),
        ),
      ),
    ));
  }
}

/// Sai do Bichu para o site do parceiro, **sem confirmacao**.
Future<void> sairDaLoja(
  BuildContext context,
  ItemDaLoja item,
  Uri destino,
) async {
  final mensageiro = ScaffoldMessenger.maybeOf(context);

  final abriu = await SaidaDoApp.atual.abrirLink(destino);
  if (abriu) return;

  mensageiro?.showSnackBar(
    const SnackBar(content: Text(VitrineDaLoja.falhaAoAbrirOLink)),
  );
}

/// O botao que leva para fora.
class BotaoDeSaidaDaLoja extends StatelessWidget {
  const BotaoDeSaidaDaLoja({
    required this.item,
    required this.destino,
    super.key,
  });

  final ItemDaLoja item;

  /// `https` absoluto, com host.
  final Uri destino;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      height: BichuAlvoDeToque.min,
      child: OutlinedButton(
        onPressed: () => sairDaLoja(context, item, destino),
        child: Text(
          CartaoDaLoja.rotuloDeSaida,
          semanticsLabel: CartaoDaLoja.rotuloAcessivelDeSaida(item),
        ),
      ),
    );
  }
}

/// O esqueleto de carregamento, na altura de um cartao.
class _EsqueletoDeItem extends StatelessWidget {
  const _EsqueletoDeItem();

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    return Container(
      width: double.infinity,
      height: 200,
      decoration: BoxDecoration(
        color: cores.surfaceSunken,
        borderRadius: BorderRadius.circular(BichuRaio.lg),
      ),
    );
  }
}

/// O CONVITE DA VITRINE E O CUPOM, numa peca so (cliente, 22/10/2026).
class _ConviteComCupom extends StatelessWidget {
  const _ConviteComCupom();

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;

    return Padding(
      padding: const EdgeInsets.only(bottom: BichuEspaco.e3),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            VitrineDaLoja.conviteDaVitrine,
            style: textos.bodySmall?.copyWith(color: cores.textSecondary),
          ),
          const SizedBox(height: BichuEspaco.e2),
          Wrap(
            spacing: BichuEspaco.e2,
            runSpacing: BichuEspaco.e2,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Text(
                VitrineDaLoja.rotuloDoCupom.toUpperCase(),
                style: textos.labelSmall?.copyWith(color: cores.textSecondary),
              ),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: BichuEspaco.e3,
                  vertical: BichuEspaco.e1,
                ),
                decoration: BoxDecoration(
                  color: cores.primaryContainer,
                  borderRadius: BorderRadius.circular(BichuRaio.full),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Icon(
                      Icons.local_activity,
                      size: 18,
                      color: cores.onPrimaryContainer,
                    ),
                    const SizedBox(width: BichuEspaco.e1),
                    Flexible(
                      child: SelectableText(
                        VitrineDaLoja.codigoDoCupom,
                        style: textos.titleMedium?.copyWith(
                          color: cores.textPrimary,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
