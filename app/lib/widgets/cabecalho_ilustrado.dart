import 'package:flutter/material.dart';

import '../theme/bichu_tokens.g.dart';
import '../theme/sistema_visual.dart';
import 'formas_da_marca.dart';

/// O CABECALHO ILUSTRADO DOS FORMULARIOS.
///
/// ELE E A GENERALIZACAO DE UM DESENHO QUE JA EXISTIA, e nao um desenho novo:
/// `_IlustracaoDaEntrada`, em `telas/conta/tela_entrar.dart`, ja pintava
/// exatamente isto na tela de entrar desde 06/11/2026. Este arquivo tira a
/// regra de la para que as outras telas de formulario nao a copiem cada uma do
/// seu jeito -- e o jeito de errar aqui e silencioso, porque uma imagem que
/// nao sai com o teclado so aparece como defeito no aparelho de quem digita.
///
/// O PEDIDO QUE ELE ATENDE E DO CLIENTE, E ESTA GUARDADO POR ESCRITO:
///
///   23/09/2026: *"Nao esqueca de adicionar imagens, banners, deixar a pagina
///   do evento bonita com conteudo, localizacao, etc"*.
///
///   17/10/2026: *"Na pagina de digitar o codigo do pet, coloque uma imagem
///   para deixar a pagina mais bonita e se conectar mais com o usuario."*
///
/// ---------------------------------------------------------------------------
/// A REGRA QUE ESTE WIDGET **NAO** CUMPRE SOZINHO, E E A MAIS IMPORTANTE
/// ---------------------------------------------------------------------------
/// **Decoracao tem de sair com o teclado aberto**, e QUEM DECIDE ISSO E A
/// TELA, nao este widget. O motivo e medido e esta no cabecalho de
/// `test/telas/ilustracao_na_tela_de_entrar_test.dart`: dentro do `Scaffold` o
/// `MediaQuery.viewInsetsOf(context).bottom` vem **ZERADO**, porque o
/// `Scaffold` consome o recuo do teclado antes de entregar o `body`. Um widget
/// que lesse o teclado daqui de dentro leria zero para sempre e ficaria na
/// tela com o teclado aberto, em silencio e com todos os testes verdes.
///
/// Por isso o contrato e o mesmo da tela de entrar, e cada tela o repete:
///
/// ```dart
/// Widget build(BuildContext context) {
///   // AS DUAS LINHAS LIDAS AQUI, ACIMA DO `Scaffold`:
///   final tecladoAberto = MediaQuery.viewInsetsOf(context).bottom > 0;
///   final alturaDaTela = MediaQuery.sizeOf(context).height;
///   return Scaffold(
///     body: ...
///       if (!tecladoAberto) ...<Widget>[
///         CabecalhoIlustrado(caminho: ..., alturaDaTela: alturaDaTela),
///         const SizedBox(height: BichuEspaco.e6),
///       ],
/// ```
///
/// O `if` fica na TELA, e nao aqui dentro devolvendo `SizedBox.shrink()`, por
/// uma razao pratica: o espacador que vem depois da imagem tem de sumir junto.
/// Um widget que se encolhesse sozinho deixaria 24 dp de buraco no alto de
/// toda tela de formulario com o teclado aberto.
///
/// ---------------------------------------------------------------------------
/// O QUE ELE NAO E
/// ---------------------------------------------------------------------------
/// **Ele nao preenche o lugar de uma foto que falta.** A regra 5.4 do design
/// system proibe ilustracao generica no buraco de uma foto ausente, e o portao
/// dela e `test/telas/foto_do_pet_na_tela_da_tag_test.dart`. Cabecalho
/// decorativo no ALTO de um formulario e outra coisa: ele nao ocupa o lugar de
/// dado nenhum, e nao some quando o dado chega.
///
/// **Ele nao e indicador de passo.** `IndicadorDePasso`
/// (`widgets/barra_de_acao_fixa.dart`) ja diz `Passo 1 de 3` nas tres telas do
/// cadastro de pet, com portao cobrando o TEXTO. Este cabecalho entra ACIMA
/// dele e nao o substitui.
class CabecalhoIlustrado extends StatelessWidget {
  const CabecalhoIlustrado({
    super.key,
    required this.caminho,
    required this.alturaDaTela,
  });

  /// O caminho do asset, como declarado em `app/pubspec.yaml`.
  final String caminho;

  /// A altura da tela em dp, LIDA ACIMA DO `Scaffold`.
  ///
  /// Ela chega por parametro, e nao de um `MediaQuery.sizeOf` daqui de dentro,
  /// pelo mesmo motivo do teclado: o valor que importa e o de fora, e exigi-lo
  /// na assinatura obriga quem monta a tela a ler os dois no lugar certo.
  ///
  /// Desde o visual de 17/12/2026 a cena se dimensiona pela LARGURA (3:2 de
  /// borda a borda) com TETO nesta altura: ver [fracaoMaximaDaAltura].
  final double alturaDaTela;

  /// O teto da cena: 31% da altura da tela.
  ///
  /// Num celular de 390 x 844 dp o 3:2 da 260 dp e o teto da 261, entao o
  /// desenho aprovado sai inteiro. Ele so morde em tela larga ou baixa (tablet,
  /// celular deitado, a janela de 800 x 600 dos testes), onde o 3:2 da largura
  /// inteira empurraria o formulario para baixo da dobra: la a cena encolhe e
  /// fica centrada no fundo marfim.
  static const double fracaoMaximaDaAltura = 0.31;

  /// A altura da cena, sem a bainha, para a largura e a altura dadas.
  static double alturaDaCenaPara({
    required double largura,
    required double alturaDaTela,
  }) {
    final pelaLargura = (largura * 2 / 3).roundToDouble();
    final teto = (alturaDaTela * fracaoMaximaDaAltura).roundToDouble();
    return pelaLargura < teto ? pelaLargura : teto;
  }

  @override
  Widget build(BuildContext context) {
    return _Cena(caminho: caminho, alturaDaTela: alturaDaTela);
  }
}

/// OS CAMINHOS DAS PECAS, num lugar so.
///
/// Eles nao sao digitados nas telas por um motivo medido: `pubspec.yaml`
/// declara o asset por STRING, e um erro de digitacao vira `Unable to load
/// asset` em tempo de execucao -- no aparelho, e nunca na compilacao. Com os
/// nomes aqui, quem renomear um arquivo quebra a COMPILACAO de todas as telas
/// que o usam.
///
/// **Os portoes de cada tela continuam cobrando o LITERAL**, e nao estas
/// constantes, de proposito: uma isca que importasse daqui ficaria verde se
/// alguem trocasse o valor da constante e do arquivo juntos, que e exatamente
/// a troca de desenho que ela existe para pegar.
abstract final class IlustracoesDosFormularios {
  /// As TRES telas do cadastro de pet (identificacao, foto, sinais).
  ///
  /// UMA peca para os tres passos: o assistente e um fluxo so.
  static const String cadastroDePet =
      'assets/ilustracoes/abraco-do-tutor.webp';

  /// `Solicitar plaquinha`, no estado de FORMULARIO.
  ///
  /// REUSO SEM UM BYTE NOVO: e a mesma peca que `AcompanhamentoDoPedido` ja
  /// pinta no estado de pedido enviado. Como os dois estados sao exclusivos, a
  /// imagem nunca aparece duas vezes na mesma tela.
  static const String plaquinha =
      'assets/ilustracoes/plaquinha-da-coleira.webp';

  /// `Endereco de entrega`.
  static const String enderecoDeEntrega =
      'assets/ilustracoes/caixa-da-entrega.webp';

  /// `Criar conta`.
  ///
  /// REUSO SEM UM BYTE NOVO: a mesma peca da tela de entrar, e de proposito --
  /// entrar e criar conta sao as duas portas da mesma sala.
  static const String criarConta =
      'assets/ilustracoes/tres-pessoas-no-parque.webp';

  /// As duas cenas de borda a borda do visual de 17/12/2026, copias sem
  /// reencodar de `web/src/assets/prontas/ilustracao-piquenique-1200.webp` e
  /// `ilustracao-casa-1200.webp` (1200 por 800, 3:2, com canal alfa).
  static const String cenaDoPiquenique =
      'assets/ilustracoes/cena-do-piquenique.webp';
  static const String cenaDaCasa = 'assets/ilustracoes/cena-da-casa.webp';

  /// A cena de borda a borda que entra no lugar da peca recortada de cada
  /// tela, ou nulo quando a tela nao tem cena propria (ai a propria peca vai
  /// para a caixa de borda a borda).
  static String? cenaDe(String caminho) {
    return switch (caminho) {
      criarConta => cenaDoPiquenique,
      cadastroDePet => cenaDaCasa,
      _ => null,
    };
  }

  /// `Meus dados`.
  static const String dadosPessoais =
      'assets/ilustracoes/tutora-no-sofa.webp';

  /// `Publicar no mural`.
  static const String publicarNoMural =
      'assets/ilustracoes/amigas-no-banco.webp';

  /// `Marcar encontro`.
  static const String criarEncontro =
      'assets/ilustracoes/festa-no-bairro.webp';

  /// `Indicar um lugar`.
  static const String sugerirProfissional =
      'assets/ilustracoes/balcao-do-petshop.webp';
}

/// A cena ocupa a AREA TODA (visual de 17/12/2026).
///
/// O cliente, em 17/12: *"nao e melhor adotar um padrao que a foto pega a
/// area toda, ao inves de ficar cortado do jeito que esta?"*. A cena entra em
/// largura total, encostada nas duas bordas da tela e na base da barra de
/// topo, na proporcao 3:2 do arquivo, sem cartao, sem canto arredondado e sem
/// mascara. `BoxFit.contain` numa caixa 3:2: nada e cortado alem do que o
/// arquivo ja corta.
///
/// O ARQUIVO TEM TRANSPARENCIA (o ceu do piquenique, a parede da casa): a
/// caixa leva um fundo solido por tras, [SistemaVisual.fundoDaCena]. A cena e
/// imagem e nao troca com o tema: no escuro o fundo continua marfim.
///
/// A FOLHA NAO SOBE POR CIMA DA CENA. A base das duas cenas e opaca e cheia
/// de bicho: no piquenique as patas do cachorro preto encostam na ultima
/// linha do arquivo, e qualquer sobreposicao as esconde. A transicao para a
/// pagina e uma BAINHA embaixo da cena, na cor da barra de topo, com a pagina
/// subindo por cima DELA no contorno de uma onda da marca.
///
/// A SANGRIA: as telas poem o cabecalho dentro de uma rolagem com recuo de
/// 16 dp, e a cena sangra para fora dele por `OverflowBox` (16 de cada lado e
/// 16 para cima, ate encostar na barra de topo). Ela e decorativa e fica fora
/// da semantica, entao o toque fora da caixa do pai nao faz falta. Tirar a
/// cena do recuo em cada uma das onze telas mexeria na estrutura de rolagem
/// que os portoes de teclado medem; ficou registrado como divida.
class _Cena extends StatelessWidget {
  const _Cena({required this.caminho, required this.alturaDaTela});

  final String caminho;
  final double alturaDaTela;

  @override
  Widget build(BuildContext context) {
    final visual = SistemaVisual.de(context);
    final larguraDaTela = MediaQuery.sizeOf(context).width;
    // 3:2, em dp inteiro: 390 de largura da 260 de altura. Com teto.
    final alturaDaCena = CabecalhoIlustrado.alturaDaCenaPara(
      largura: larguraDaTela,
      alturaDaTela: alturaDaTela,
    );
    const sangria = BichuEspaco.e4;
    const alturaDaBainha = BichuEspaco.e6;
    final alturaDoBloco = alturaDaCena + alturaDaBainha;

    return SizedBox(
      width: double.infinity,
      height: alturaDoBloco - sangria,
      child: OverflowBox(
        minWidth: larguraDaTela,
        maxWidth: larguraDaTela,
        minHeight: alturaDoBloco,
        maxHeight: alturaDoBloco,
        alignment: Alignment.bottomCenter,
        child: Column(
          children: <Widget>[
            ColoredBox(
              color: visual.fundoDaCena,
              child: Image.asset(
                IlustracoesDosFormularios.cenaDe(caminho) ?? caminho,
                width: larguraDaTela,
                height: alturaDaCena,
                fit: BoxFit.contain,
                excludeFromSemantics: true,
                filterQuality: FilterQuality.medium,
              ),
            ),
            BainhaEmOnda(
              cor: visual.barra,
              pagina: visual.pagina,
              altura: alturaDaBainha,
            ),
          ],
        ),
      ),
    );
  }
}
