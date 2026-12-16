import 'package:flutter/material.dart';

import '../theme/bichu_tokens.g.dart';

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
