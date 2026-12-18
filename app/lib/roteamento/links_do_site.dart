/// OS ENDERECOS DO SITE QUE O APP ABRE (Android App Links, decisao do cliente
/// de 18/12/2026).
///
/// O mesmo endereco `https` do site abre a tela equivalente no app quando ele
/// esta instalado; sem o app, o navegador abre a pagina do site. Nao ha esquema
/// proprio (`bichu://`): o endereco que vai impresso, compartilhado ou gravado
/// na plaquinha e um so, e serve as duas pontas.
///
/// **COMO O LINK CHEGA AQUI.** Nao ha pacote de deep link no app, e nao precisa:
/// o `FlutterActivity` entrega o `Intent.getData()` ao roteador sozinho
/// (`flutter_deeplinking_enabled` vale `true` por padrao desde o Flutter 3.27,
/// e o manifesto nao o desliga). Na abertura a frio o endereco vira a rota
/// inicial (`PlatformDispatcher.defaultRouteName`, que o `GoRouter` usa no lugar
/// de `initialLocation`); com o app ja aberto, o `onNewIntent` da atividade
/// `singleTop` vira `pushRouteInformation`, e o `GoRouter` trata como `go`. Nos
/// dois casos o endereco chega INTEIRO, com esquema e hospedeiro
/// (`data.toString()` no `FlutterActivityAndFragmentDelegate` do Flutter
/// 3.47), e passa pelo `redirect` de `criarRoteador`, que chama
/// [rotaDoLinkDoSite].
///
/// **SO ENTRA CAMINHO QUE TEM TELA EQUIVALENTE NO APP.** O filtro do
/// `AndroidManifest.xml` declara exatamente [prefixosPorHospedeiro]; caminho
/// fora dele nem chega ao app, e o sistema abre o navegador. O teste
/// `test/roteamento/links_do_site_test.dart` cobra que o manifesto e esta
/// tabela digam a mesma coisa.
library;

import 'rotas.dart';

/// O apex do site (`WEB_BASE_URL` de producao).
const String hospedeiroDoSite = 'bichu.app';

/// O hospedeiro gravado na plaquinha (`TAG_BASE_URL` de producao). A borda so
/// serve `/t/*` nele (`infra/caddy/Caddyfile`), e por isso so `/t/` entra.
const String hospedeiroDaPlaquinha = 'tag.bichu.app';

/// Os prefixos de caminho que cada hospedeiro entrega ao app, na forma em que
/// o manifesto os declara.
///
/// `www.bichu.app` fica DE FORA de proposito: ele responde 308 para o apex,
/// inclusive em `/.well-known/assetlinks.json`, e o Android recusa associacao
/// servida por redirecionamento. No Android 11 e anteriores a verificacao e
/// tudo ou nada entre os hospedeiros do app, entao declarar `www` derrubaria
/// tambem `bichu.app` e `tag.bichu.app` nesses aparelhos.
const Map<String, List<String>> prefixosPorHospedeiro = <String, List<String>>{
  hospedeiroDaPlaquinha: <String>['/t/'],
  hospedeiroDoSite: <String>['/t/', '/encontro/', '/p/'],
};

/// A rota do app para [endereco], quando ele e um endereco do site; nulo
/// quando ele ja e uma rota do app e nao ha o que traduzir.
///
/// - Endereco COM hospedeiro: sempre devolve uma rota. Caminho que nao e um
///   dos tres de [prefixosPorHospedeiro], hospedeiro desconhecido, segmento a
///   mais ou valor vazio caem em [Rotas.abertura], que o `redirect` leva a tela
///   inicial; nunca na pagina de erro crua do roteador.
/// - Endereco SEM hospedeiro: so `/encontro/<slug>` e traduzido, porque e o
///   unico dos tres caminhos do site que nao existe com o mesmo nome no app
///   (la ele e `/rede/encontros/<slug>`). Os outros sao do proprio app e
///   seguem intactos.
///
/// O recurso que nao existe (tag, caso ou encontro) NAO e decidido aqui: a
/// tela de destino consulta o servidor e mostra o vazio dela.
String? rotaDoLinkDoSite(Uri endereco) {
  final hospedeiro = endereco.host.toLowerCase();
  final segmentos = endereco.pathSegments
      .where((trecho) => trecho.isNotEmpty)
      .toList(growable: false);

  if (hospedeiro.isEmpty) {
    if (segmentos.isEmpty || segmentos.first != 'encontro') return null;
    return _rotaDoEncontro(segmentos) ?? Rotas.abertura;
  }

  final prefixos = prefixosPorHospedeiro[hospedeiro];
  if (prefixos == null) return Rotas.abertura;
  if (segmentos.length != 2) return Rotas.abertura;
  if (!prefixos.contains('/${segmentos.first}/')) return Rotas.abertura;

  final valor = segmentos[1];
  return switch (segmentos.first) {
    't' => Rotas.petDaTagDe(valor),
    'p' => Rotas.casoPublicoDe(valor),
    'encontro' => _rotaDoEncontro(segmentos) ?? Rotas.abertura,
    _ => Rotas.abertura,
  };
}

/// `/encontro/<slug>` do site para `/rede/encontros/<slug>` do app.
///
/// `novo` e recusado porque `/rede/encontros/novo` e a tela de CRIAR encontro
/// (`Rotas.criarEncontroDaRede`, declarada antes do detalhe): um link do site
/// com esse slug abriria um formulario em vez de um evento.
String? _rotaDoEncontro(List<String> segmentos) {
  if (segmentos.length != 2) return null;
  final slug = segmentos[1];
  if (slug == 'novo') return null;
  return Rotas.encontroDaRedeDe(slug);
}
