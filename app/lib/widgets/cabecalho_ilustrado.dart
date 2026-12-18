import 'package:flutter/material.dart';

import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';
import '../theme/direcao_de_previa.dart';
import '../theme/estilo_da_bancada.dart';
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
  final double alturaDaTela;

  /// A fatia da altura da tela que a ilustracao ocupa.
  ///
  /// 0,2 e o valor da tela de entrar, e ele nao foi escolhido de novo aqui: a
  /// tela de entrar e a mais apertada do app (dois campos, uma faixa de recusa
  /// e um botao), entao o que couber nela cabe nestas.
  static const double _fracaoDaAltura = 0.2;

  static const double _piso = BichuEspaco.e16 * 2; // 128 dp
  static const double _teto = BichuEspaco.e16 * 3; // 192 dp

  /// A altura pintada, em dp, para uma tela de [alturaDaTela] dp.
  ///
  /// O TETO DE 192 dp E O QUE DIMENSIONA O ARQUIVO: a 3x isso da 576 px, que e
  /// a altura em que as pecas de `assets/ilustracoes/` sao geradas. Mexer no
  /// teto sem regerar os arquivos troca nitidez por nada.
  static double alturaPara(double alturaDaTela) =>
      (alturaDaTela * _fracaoDaAltura).clamp(_piso, _teto);

  @override
  Widget build(BuildContext context) {
    if (BancadaDePrevia.comEstilo) {
      return _CenaDaBancada(caminho: caminho);
    }
    if (BancadaDePrevia.comPalco) {
      return _Palco(caminho: caminho, altura: alturaPara(alturaDaTela));
    }
    return Image.asset(
      caminho,
      height: alturaPara(alturaDaTela),
      fit: BoxFit.contain,
      // DECORATIVA, pelo criterio 1.1.1 do WCAG: ela nao diz nada que o titulo
      // da barra e os rotulos dos campos ja nao digam. Anuncia-la custaria um
      // paragrafo antes do primeiro campo de toda tela de formulario do app.
      excludeFromSemantics: true,
      filterQuality: FilterQuality.medium,
    );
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

  /// BANCADA DE PREVIA, RODADA 3. As duas cenas de borda a borda, copias sem
  /// reencodar de `web/src/assets/prontas/ilustracao-piquenique-1200.webp` e
  /// `ilustracao-casa-1200.webp` (1200 por 800, 3:2, com canal alfa).
  static const String cenaDoPiquenique =
      'assets/ilustracoes/cena-do-piquenique.webp';
  static const String cenaDaCasa = 'assets/ilustracoes/cena-da-casa.webp';

  /// A cena de borda a borda que a bancada poe no lugar da peca recortada de
  /// cada tela, ou nulo quando a tela nao tem cena.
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

/// BANCADA DE PREVIA (17/12/2026), direcoes B e C: como cada peca sobe ao
/// palco.
///
/// O palco tem duas camadas. A FAIXA e um bloco de cor que vai de uma borda a
/// outra da tela e emenda com a barra de topo. A JANELA e uma mancha, a forma
/// organica do site (`--r-mancha` em `web/src/estilos/site.css`), com a
/// ilustracao recortada dentro.
///
/// A janela resolve um defeito que as pecas ja tinham sobre fundo liso: o
/// abraco e o sofa foram geradas com corte RETO nas bordas do arquivo, e o
/// recorte da mancha troca o corte reto pela curva dela.
@immutable
class PalcoDaPrevia {
  const PalcoDaPrevia({
    required this.faixa,
    required this.janela,
    required this.proporcao,
    required this.foco,
  });

  /// O tom da faixa e da barra de topo.
  final TomDeMarca faixa;

  /// O tom da janela, ou nulo para a janela na cor da pagina.
  final TomDeMarca? janela;

  /// Largura da janela sobre a altura dela.
  final double proporcao;

  /// Que parte da peca fica na janela quando ela nao cabe inteira.
  final Alignment foco;

  static PalcoDaPrevia para(String caminho) => switch (caminho) {
    IlustracoesDosFormularios.cadastroDePet => const PalcoDaPrevia(
      faixa: TomDeMarca.goiaba,
      janela: TomDeMarca.manteiga,
      proporcao: 1.5,
      foco: Alignment(0, -0.55),
    ),
    IlustracoesDosFormularios.dadosPessoais => const PalcoDaPrevia(
      faixa: TomDeMarca.manteiga,
      janela: null,
      proporcao: 1.6,
      foco: Alignment(0, -0.2),
    ),
    _ => const PalcoDaPrevia(
      faixa: TomDeMarca.verde,
      janela: null,
      proporcao: 1.7,
      foco: Alignment(0, -0.35),
    ),
  };

  /// O tom que a barra de topo da tela veste, ou nulo fora das direcoes com
  /// palco. E o que cada tela passa a `BarraDeConta.faixa`.
  static TomDeMarca? faixaDe(String caminho) =>
      BancadaDePrevia.comPalco ? para(caminho).faixa : null;
}

class _Palco extends StatelessWidget {
  const _Palco({required this.caminho, required this.altura});

  final String caminho;
  final double altura;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final tintas = TintasDaDirecao.de(context);
    final palco = PalcoDaPrevia.para(caminho);
    final larguraDaTela = MediaQuery.sizeOf(context).width;

    // A faixa sangra para fora do recuo da rolagem: `e4` de cada lado, e `e4`
    // para cima, ate encostar na barra de topo. E TRUQUE DE BANCADA: as telas
    // poem o cabecalho DENTRO de uma rolagem com recuo, e mexer nisso em dez
    // telas so para a previa nao se paga. Na entrega a faixa sai da rolagem.
    const sangria = BichuEspaco.e4;
    final alturaDaFaixa = altura + sangria + BichuEspaco.e4;
    final larguraDaJanela = (altura * palco.proporcao).clamp(
      altura,
      larguraDaTela - BichuEspaco.e8 * 2,
    );

    return SizedBox(
      width: double.infinity,
      height: altura + BichuEspaco.e4,
      child: OverflowBox(
        minWidth: larguraDaTela,
        maxWidth: larguraDaTela,
        minHeight: alturaDaFaixa,
        maxHeight: alturaDaFaixa,
        alignment: Alignment.bottomCenter,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: palco.faixa.preenchimento(cores),
            borderRadius: const BorderRadius.vertical(
              bottom: Radius.circular(BichuRaio.xl),
            ),
          ),
          child: Align(
            alignment: Alignment.bottomCenter,
            child: Padding(
              padding: const EdgeInsets.only(bottom: BichuEspaco.e4),
              child: SizedBox(
                width: larguraDaJanela,
                height: altura,
                child: ClipRRect(
                  borderRadius: _mancha(larguraDaJanela, altura),
                  child: ColoredBox(
                    color: palco.janela?.preenchimento(cores) ?? tintas.pagina,
                    child: Image.asset(
                      caminho,
                      fit: BoxFit.cover,
                      alignment: palco.foco,
                      excludeFromSemantics: true,
                      filterQuality: FilterQuality.medium,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// A mancha: quatro cantos elipticos desiguais, na proporcao da janela.
  ///
  /// Os fatores sao GEOMETRIA DE BANCADA, escritos aqui e nao em
  /// `design/tokens.json`. Na entrega eles viram token, como `--r-mancha` e no
  /// site, e este metodo passa a ler de la.
  static BorderRadius _mancha(double largura, double altura) {
    return BorderRadius.only(
      topLeft: Radius.elliptical(largura * 0.34, altura * 0.46),
      topRight: Radius.elliptical(largura * 0.26, altura * 0.54),
      bottomRight: Radius.elliptical(largura * 0.30, altura * 0.46),
      bottomLeft: Radius.elliptical(largura * 0.24, altura * 0.54),
    );
  }
}

/// RODADA 3 da bancada (17/12/2026): a cena ocupa a AREA TODA.
///
/// O cliente, em 17/12: *"nao e melhor adotar um padrao que a foto pega a
/// area toda, ao inves de ficar cortado do jeito que esta?"*. A cena entra em
/// largura total, encostada nas duas bordas da tela e na base da barra de
/// topo, na proporcao 3:2 do arquivo, sem cartao, sem canto arredondado e sem
/// mascara. `BoxFit.contain` numa caixa 3:2: nada e cortado alem do que o
/// arquivo ja corta.
///
/// O ARQUIVO TEM TRANSPARENCIA (o ceu do piquenique, a parede da casa): a
/// caixa leva um fundo solido por tras, [EstiloDaBancada.fundoDaCena].
///
/// A FOLHA NAO SOBE POR CIMA DA CENA. A base das duas cenas e opaca e cheia
/// de bicho: no piquenique as patas do cachorro preto encostam na ultima
/// linha do arquivo, e qualquer sobreposicao as esconde. A transicao para a
/// pagina e uma BAINHA embaixo da cena, na cor da barra de topo, com a pagina
/// subindo por cima DELA no contorno de uma onda da marca.
///
/// A sangria e o mesmo truque de bancada do palco da rodada 1: as telas poem
/// o cabecalho dentro de uma rolagem com recuo. Na entrega a cena sai do
/// recuo da rolagem em vez de sangrar por `OverflowBox`.
class _CenaDaBancada extends StatelessWidget {
  const _CenaDaBancada({required this.caminho});

  final String caminho;

  @override
  Widget build(BuildContext context) {
    final estilo = EstiloDaBancada.de(context);
    final larguraDaTela = MediaQuery.sizeOf(context).width;
    // 3:2, em dp inteiro: 390 de largura da 260 de altura.
    final alturaDaCena = (larguraDaTela * 2 / 3).roundToDouble();
    final bainha = estilo.bainha;
    const sangria = BichuEspaco.e4;
    const alturaDaBainha = BichuEspaco.e6;
    final alturaDoBloco = alturaDaCena + (bainha == null ? 0 : alturaDaBainha);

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
              color: estilo.fundoDaCena,
              child: Image.asset(
                IlustracoesDosFormularios.cenaDe(caminho) ?? caminho,
                width: larguraDaTela,
                height: alturaDaCena,
                fit: BoxFit.contain,
                excludeFromSemantics: true,
                filterQuality: FilterQuality.medium,
              ),
            ),
            if (bainha != null)
              BainhaEmOnda(
                cor: bainha,
                pagina: estilo.pagina,
                segunda: estilo.onda == OndaDaMarca.dois,
                altura: alturaDaBainha,
              ),
          ],
        ),
      ),
    );
  }
}
