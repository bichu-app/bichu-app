/// A CIDADE DO APARELHO, e a caixa que a oferece **enquanto ela nao existe**.
library;

import 'dart:async';

import 'package:flutter/material.dart';

import '../dispositivo/localizacao.dart';
import '../escopo.dart';
import '../sessao/localizacao_da_sessao.dart';
import '../theme/bichu_colors.dart';
import '../theme/sistema_visual.dart';
import '../theme/bichu_tokens.g.dart';
import 'barra_de_listagem.dart';

/// O que a caixa diz quando ha algo a dizer.
enum AvisoDaCidadeDoAparelho {
  /// A resolucao esta correndo.
  procurando,

  /// Recusada, agora ou em definitivo.
  semPermissao,

  /// Permissao ha, servico de localizacao desligado nos ajustes.
  servicoDesligado,

  /// Veio coordenada e nao veio nome de cidade -- ou nao veio coordenada por um
  /// motivo que nao e recusa nem servico (sem fix no prazo, geocoder ausente,
  /// teto de uso, sem resultado, indisponivel).
  naoDescoberta,
}

/// A cidade que o APARELHO diz, e o estado da tentativa de descobri-la.
///
/// ## A CIDADE APLICADA, e por que ela nao e a da sessao (cliente, 19/12/2026)
///
/// A permissao e a cidade sao do APP ([LocalizacaoDaSessao]), mas cada lista
/// carregou com a cidade que tinha quando carregou. [cidade] e a que ESTA tela
/// aplicou, e [resolverNaAbertura] devolve `true` quando a da sessao ficou
/// diferente dela, inclusive quando quem resolveu foi OUTRA aba. Antes, a
/// comparacao era com a da propria sessao antes de resolver, e a aba que
/// voltava depois de a pessoa autorizar em outra nunca recarregava.
class CidadeDoAparelho extends ChangeNotifier {
  CidadeDoAparelho(this._sessao) : _cidadeAplicada = _sessao.cidadeDoAparelho;

  /// A porta vem do [Escopo], e **e esta peca que a pega -- nao a tela**.
  factory CidadeDoAparelho.doEscopo(BuildContext context) =>
      CidadeDoAparelho(Escopo.of(context).localizacaoDaSessao);

  final LocalizacaoDaSessao _sessao;

  String? _cidadeAplicada;

  /// A cidade resolvida pelo aparelho que esta tela aplicou, ou nulo.
  String? get cidade => _cidadeAplicada;

  AvisoDaCidadeDoAparelho? _aviso;

  /// O que a caixa diz. Nulo e o estado normal: ninguem pediu nada ainda.
  AvisoDaCidadeDoAparelho? get aviso => _aviso;

  /// A resolucao esta correndo.
  bool get procurando => _aviso == AvisoDaCidadeDoAparelho.procurando;

  /// **Da para OFERECER a localizacao neste aparelho.**
  bool get podeOferecer =>
      _sessao.permissao != null &&
      _sessao.permissao != PermissaoDeLocalizacao.indisponivel;

  bool _descartado = false;

  @override
  void dispose() {
    _descartado = true;
    super.dispose();
  }

  void _anunciar() {
    if (_descartado) return;
    notifyListeners();
  }

  /// A ABERTURA: resolve **so com a permissao JA concedida**, e em silencio.
  ///
  /// A tela chama a cada vez que volta a aparecer, e nao so na primeira: a
  /// permissao pode ter sido dada em outra aba, nos ajustes ou num fluxo por
  /// cima, e quem ja tem a permissao nao e convidado a pedir de novo.
  Future<bool> resolverNaAbertura() async {
    if (procurando) return false;
    final permissao = await _sessao.estado();
    if (_descartado) return false;
    _anunciar();
    if (permissao != PermissaoDeLocalizacao.concedida) return false;
    return _resolver(porToque: false);
  }

  /// O TOQUE: pede a permissao e, concedida, resolve.
  Future<bool> resolverPorToque() async {
    if (procurando) return false;
    _aviso = AvisoDaCidadeDoAparelho.procurando;
    _anunciar();

    final antes = await _sessao.estado();
    if (_descartado) return false;
    if (antes == PermissaoDeLocalizacao.negadaPermanentemente) {
      _aviso = AvisoDaCidadeDoAparelho.semPermissao;
      _anunciar();
      await _sessao.abrirAjustesDoSistema();
      return false;
    }

    final depois = await _sessao.pedir();
    if (_descartado) return false;
    switch (depois) {
      case PermissaoDeLocalizacao.negada:
      case PermissaoDeLocalizacao.negadaPermanentemente:
      case PermissaoDeLocalizacao.naoPedida:
        _aviso = AvisoDaCidadeDoAparelho.semPermissao;
        _anunciar();
        return false;
      case PermissaoDeLocalizacao.indisponivel:
        _aviso = AvisoDaCidadeDoAparelho.naoDescoberta;
        _anunciar();
        return false;
      case PermissaoDeLocalizacao.concedida:
        break;
    }
    return _resolver(porToque: true);
  }

  Future<bool> _resolver({required bool porToque}) async {
    final resultado = await _sessao.cidade(forcar: porToque);
    if (_descartado) return false;
    switch (resultado) {
      case CidadeNaoResolvida(motivo: final motivo):
        if (!porToque) return false;
        _aviso = switch (motivo) {
          MotivoDeNaoTerCidade.permissaoNegada ||
          MotivoDeNaoTerCidade.permissaoNegadaPermanentemente =>
            AvisoDaCidadeDoAparelho.semPermissao,
          MotivoDeNaoTerCidade.servicoDesligado =>
            AvisoDaCidadeDoAparelho.servicoDesligado,
          MotivoDeNaoTerCidade.semFixNoPrazo ||
          MotivoDeNaoTerCidade.indisponivel ||
          MotivoDeNaoTerCidade.geocoderAusente ||
          MotivoDeNaoTerCidade.falhaDoServico ||
          MotivoDeNaoTerCidade.resolucaoSemResposta ||
          MotivoDeNaoTerCidade.semResultado =>
            AvisoDaCidadeDoAparelho.naoDescoberta,
        };
        _anunciar();
        return false;
      case CidadeResolvida(cidade: final cidade):
        final trocou = cidade != _cidadeAplicada;
        _cidadeAplicada = cidade;
        _aviso = null;
        _anunciar();
        return trocou;
    }
  }
}

/// A CAIXA que oferece a localizacao, **e que sai de cena quando ela chega**.
class CaixaDeLocalizacao extends StatelessWidget {
  const CaixaDeLocalizacao({
    required this.cidadeEmUso,
    required this.explicacao,
    required this.podeOferecer,
    required this.aviso,
    required this.aoUsarLocalizacao,
    super.key,
  });

  /// A cidade que a lista esta usando, de qualquer origem.
  final String? cidadeEmUso;

  /// O que a lista esta mostrando enquanto nao ha cidade.
  final String explicacao;

  /// Da para oferecer a localizacao neste aparelho.
  final bool podeOferecer;

  final AvisoDaCidadeDoAparelho? aviso;

  /// **Nulo desenha o botao DESABILITADO**, e nao o esconde.
  final VoidCallback? aoUsarLocalizacao;

  static const String rotuloDeUsarLocalizacao = 'Usar minha localização';

  /// As quatro frases. **Nenhuma culpa a pessoa e todas oferecem saida**, e as
  /// duas saidas sao sempre as mesmas: tentar de novo, ou escolher a cidade no
  /// filtro.
  static const String avisoProcurando = 'Procurando sua localização…';

  static const String avisoSemPermissao =
      'Sem a permissão de localização não dá para descobrir sua cidade. Dá '
      'para liberar nos ajustes do aparelho, ou escolher a cidade no filtro.';

  static const String avisoServicoDesligado =
      'A localização do aparelho está desligada. Dá para ligar nos ajustes, '
      'ou escolher a cidade no filtro.';

  static const String avisoNaoDescoberta =
      'Não deu para descobrir sua cidade agora. Dá para tentar de novo, ou '
      'escolher a cidade no filtro.';

  static String? textoDoAviso(AvisoDaCidadeDoAparelho? aviso) =>
      switch (aviso) {
        null => null,
        AvisoDaCidadeDoAparelho.procurando => avisoProcurando,
        AvisoDaCidadeDoAparelho.semPermissao => avisoSemPermissao,
        AvisoDaCidadeDoAparelho.servicoDesligado => avisoServicoDesligado,
        AvisoDaCidadeDoAparelho.naoDescoberta => avisoNaoDescoberta,
      };

  @override
  Widget build(BuildContext context) {
    if (cidadeEmUso != null || !podeOferecer) return const SizedBox.shrink();

    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final texto = textoDoAviso(aviso);
    return Container(
      width: double.infinity,
      // Cartao compacto. A acao
      // encosta no texto, alinhada a esquerda com ele, e traz o proprio
      // respiro de baixo (o alvo de 48 dp), entao o recuo de baixo encolhe.
      padding: const EdgeInsets.fromLTRB(
              BichuEspaco.e4,
              BichuEspaco.e3,
              BichuEspaco.e4,
              0,
            ),
      decoration: SistemaVisual.de(context).cartaoDe(BoxDecoration(
        color: cores.surfaceSunken,
        borderRadius: BorderRadius.circular(BichuRaio.md),
        border: Border.all(color: cores.outline, width: BichuBorda.hairline),
      )),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            liveRegion: true,
            child: Text(texto ?? explicacao, style: textos.bodyMedium),
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: SistemaVisual.acaoCompacta(
              rotulo: rotuloDeUsarLocalizacao,
              icone: Icons.my_location_rounded,
              aoTocar: aoUsarLocalizacao,
            ),
          ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// A CIDADE EM USO, A MOSTRA (cliente, 18/12/2026)
// ---------------------------------------------------------------------------
//
// O recorte pela cidade do aparelho e decisao de 20/10/2026 e fica. O que
// faltava era DIZER que ele existe: o cliente abriu a `Rede` em Lins, onde nao
// ha evento nem profissional, e viu as duas abas vazias sem saber por que. O
// pedido dele foi aprovado com "pode seguir com os tres": a cidade aparece no
// topo das duas abas (`Em Lins`), o toque nela troca de cidade ou ve todas, e
// o vazio de uma cidade sem resultado oferece `Ver de todas as cidades`.

/// A pastilha `Em <cidade>` do topo da lista. O toque abre a folha da cidade.
class CidadeEmUso extends StatelessWidget {
  const CidadeEmUso({
    required this.cidade,
    required this.aoTocar,
    super.key,
  });

  final String cidade;
  final VoidCallback aoTocar;

  /// O que a pastilha escreve.
  static String rotulo(String cidade) => 'Em $cidade';

  /// O que o leitor de tela ouve: o estado E o que o toque faz.
  static String rotuloAcessivel(String cidade) =>
      'Em $cidade. Trocar de cidade ou ver todas as cidades';

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: Semantics(
        button: true,
        label: rotuloAcessivel(cidade),
        excludeSemantics: true,
        onTap: aoTocar,
        child: ActionChip(
          avatar: const Icon(Icons.place_outlined),
          label: Text(rotulo(cidade)),
          onPressed: aoTocar,
          materialTapTargetSize: MaterialTapTargetSize.padded,
        ),
      ),
    );
  }
}

/// O codigo da opcao `Todas as cidades` na folha da cidade. Nao e nome de
/// cidade nenhuma: os dois colchetes nao passam no campo de cidade do
/// contrato.
const String codigoDeTodasAsCidades = '[todas]';

/// O rotulo da opcao que tira a cidade do recorte.
const String rotuloDeTodasAsCidades = 'Todas as cidades';

/// A acao do vazio de uma cidade sem resultado.
const String rotuloDeVerDeTodasAsCidades = 'Ver de todas as cidades';

/// Abre a folha de filtros **so com a cidade**, a mesma peca da folha inteira
/// (`abrirFolhaDeFiltros`), com `Todas as cidades` como primeira opcao.
///
/// [aoEscolher] recebe a cidade escolhida, ou nulo para todas as cidades.
Future<void> abrirFolhaDaCidade(
  BuildContext context, {
  required Iterable<String> cidades,
  required String? cidadeEmUso,
  required void Function(String? cidade) aoEscolher,
}) {
  final opcoes = CidadesConhecidas()..addAll(cidades);
  if (cidadeEmUso != null) opcoes.add(cidadeEmUso);
  final emUso = cidadeEmUso == null ? null : opcoes.comoAparece(cidadeEmUso);
  return abrirFolhaDeFiltros(
    context,
    filtro: ControleDeFiltro(
      grupos: <GrupoDeFiltro>[
        GrupoDeFiltro(
          chave: 'city',
          titulo: 'Cidade',
          selecionado: emUso ?? codigoDeTodasAsCidades,
          codigoPadrao: codigoDeTodasAsCidades,
          opcoes: <OpcaoDeRecorte>[
            const OpcaoDeRecorte(
              codigo: codigoDeTodasAsCidades,
              rotulo: rotuloDeTodasAsCidades,
            ),
            for (final c in opcoes) OpcaoDeRecorte(codigo: c, rotulo: c),
          ],
        ),
      ],
    ),
    aoAplicar: (escolha) {
      final escolhida = escolha.filtros['city'];
      aoEscolher(
        escolhida == null || escolhida == codigoDeTodasAsCidades
            ? null
            : escolhida,
      );
    },
  );
}

// ---------------------------------------------------------------------------
// A LISTA DE CIDADES SEM DUPLICATA
// ---------------------------------------------------------------------------

/// As cidades que a lista ja viu, **uma vez cada**, em ordem alfabetica.
///
/// Duas grafias da mesma cidade (`São Paulo` em NFC, `São Paulo` com o til
/// combinante, `Sao Paulo`, `SÃO PAULO`) recortam a MESMA lista no servidor,
/// que compara por `texto_para_busca`. Listar as quatro na folha seria
/// oferecer quatro escolhas que dao no mesmo. A chave e a do servidor (sem
/// acento e sem caixa); a grafia mostrada e a primeira que chegou, composta
/// (NFC) e preferindo a que tem acento.
class CidadesConhecidas extends Iterable<String> {
  final Map<String, String> _porChave = <String, String>{};

  /// Guarda [cidade], ou melhora a grafia de uma ja guardada.
  void add(String cidade) {
    final composta = cidadeComposta(cidade.trim());
    if (composta.isEmpty) return;
    final chave = chaveDaCidade(composta);
    final atual = _porChave[chave];
    if (atual == null || (!_temAcento(atual) && _temAcento(composta))) {
      _porChave[chave] = composta;
    }
  }

  void addAll(Iterable<String> cidades) {
    for (final c in cidades) {
      add(c);
    }
  }

  /// A grafia guardada para [cidade], ou ela mesma composta.
  String comoAparece(String cidade) =>
      _porChave[chaveDaCidade(cidade)] ?? cidadeComposta(cidade.trim());

  bool contem(String cidade) => _porChave.containsKey(chaveDaCidade(cidade));

  @override
  Iterator<String> get iterator {
    final todas = _porChave.entries.toList()
      ..sort((a, b) => a.key.compareTo(b.key));
    return todas.map((e) => e.value).iterator;
  }

  static bool _temAcento(String s) => chaveDaCidade(s) != s.toLowerCase();
}

/// A chave de comparacao de cidade: minuscula, sem acento, sem marca
/// combinante e com os espacos juntos. A mesma regra de `texto_para_busca` no
/// servidor, para o que o app junta e o que o servidor recorta concordarem.
String chaveDaCidade(String cidade) {
  final buffer = StringBuffer();
  for (final r in cidadeComposta(cidade).toLowerCase().runes) {
    if (r >= 0x0300 && r <= 0x036F) continue;
    final letra = String.fromCharCode(r);
    buffer.write(_letraBase[letra] ?? letra);
  }
  return buffer.toString().trim().replaceAll(RegExp(r'\s+'), ' ');
}

/// [cidade] com as marcas combinantes do portugues compostas na letra (NFC
/// para o alfabeto do produto). Dart nao traz normalizacao Unicode, e o app
/// nao ganha dependencia nova por isso: a tabela cobre as letras acentuadas
/// do portugues e do espanhol.
String cidadeComposta(String cidade) {
  final runas = cidade.runes.toList();
  final saida = StringBuffer();
  for (var i = 0; i < runas.length; i++) {
    final atual = String.fromCharCode(runas[i]);
    if (i + 1 < runas.length) {
      final marca = runas[i + 1];
      final composta = _composicao['$atual${String.fromCharCode(marca)}'];
      if (composta != null) {
        saida.write(composta);
        i++;
        continue;
      }
    }
    saida.write(atual);
  }
  return saida.toString();
}

const Map<String, String> _letraBase = <String, String>{
  'á': 'a', 'à': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a',
  'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',
  'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i',
  'ó': 'o', 'ò': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o',
  'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u',
  'ç': 'c', 'ñ': 'n',
};

/// Letra base seguida da marca combinante -> a letra composta.
final Map<String, String> _composicao = () {
  const marcas = <String, int>{
    'agudo': 0x0301,
    'grave': 0x0300,
    'circunflexo': 0x0302,
    'til': 0x0303,
    'trema': 0x0308,
    'cedilha': 0x0327,
  };
  const compostas = <String, List<String>>{
    'agudo': <String>['áa', 'ée', 'íi', 'óo', 'úu', 'ÁA', 'ÉE', 'ÍI', 'ÓO', 'ÚU'],
    'grave': <String>['àa', 'èe', 'ìi', 'òo', 'ùu', 'ÀA', 'ÈE', 'ÌI', 'ÒO', 'ÙU'],
    'circunflexo': <String>['âa', 'êe', 'îi', 'ôo', 'ûu', 'ÂA', 'ÊE', 'ÎI', 'ÔO', 'ÛU'],
    'til': <String>['ãa', 'õo', 'ñn', 'ÃA', 'ÕO', 'ÑN'],
    'trema': <String>['äa', 'ëe', 'ïi', 'öo', 'üu', 'ÄA', 'ËE', 'ÏI', 'ÖO', 'ÜU'],
    'cedilha': <String>['çc', 'ÇC'],
  };
  final tabela = <String, String>{};
  compostas.forEach((nome, pares) {
    final marca = String.fromCharCode(marcas[nome]!);
    for (final par in pares) {
      final letra = par.substring(0, 1);
      final base = par.substring(1, 2);
      tabela['$base$marca'] = letra;
    }
  });
  return tabela;
}();
