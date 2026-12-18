/// A MEDICAO DO APP (GA4 / Firebase Analytics), primeira do produto.
///
/// Esta e a FACHADA: a interface [Analitica] e a implementacao inerte
/// [AnaliticaInerte]. A implementacao de verdade mora em
/// `analitica_firebase.dart`, para que nenhum teste, nenhum `ApiClient` e
/// nenhum widget precise do Firebase inicializado so para compilar -- o padrao
/// em toda parte e a inerte, exatamente como `Avisos` e `MensagensDePush`
/// fazem no arranque.
///
/// ## A REGRA DE NOMENCLATURA (boas praticas de GA4), num lugar so
///
/// Vale para TODO nome de evento e TODO `screen_name`/segmento de tela: so
/// `[a-z0-9]`, sem acento, sem espaco, sem maiuscula; eventos em `snake_case`;
/// `screen_name` hierarquico, com segmentos separados por `/` e cada segmento
/// em `[a-z0-9_-]`. As chaves de parametro tambem em `snake_case`. Quem
/// garante que nenhuma tela ou rotulo escape disso sao [normalizarSegmento] e
/// [normalizarCaminhoDeTela] -- toda etiqueta vinda da arvore de telas passa
/// por elas antes de ir para o GA4.
///
/// **Sem PII nos parametros, nunca** (decisao do cliente): nenhum nome,
/// e-mail, telefone ou id de usuario. `regra` e `mensagem_curta` carregam o
/// TEXTO DA REGRA/DO ERRO (estatico, escrito por nos), nunca o que a pessoa
/// digitou; [regraSegura] ainda corta a cauda de sugestoes derivada do que foi
/// digitado (o `Tente ...` do apelido).
library;

/// O que o app mede. Uma chamada nao pode lancar nem travar a UI: as
/// implementacoes engolem a propria falha.
abstract interface class Analitica {
  /// Uma tela foi vista. [nome] ja vem normalizado por [nomeDaTela].
  void telaVista(String nome);

  /// Um erro foi EXIBIDO ao usuario (faixa de erro: falha de API ou de acao).
  void erro({
    required String contexto,
    required String mensagemCurta,
    String? codigo,
  });

  /// Uma mensagem de VALIDACAO de campo foi exibida num formulario.
  void validacaoDeCampo({
    required String tela,
    required String campo,
    required String regra,
  });

  /// Um `POST` para [caminho] (relativo a `/v1`) foi confirmado pelo backend
  /// (2xx). Se o caminho for um dos de criacao de sucesso, vira o evento
  /// correspondente; os demais caminhos sao ignorados. Isso cobre tanto o
  /// caminho online (via `XxxApi`) quanto a drenagem da fila offline, porque
  /// os dois passam pelo mesmo `ApiClient.post`.
  void criacaoConfirmada(String caminho);
}

/// A medicao DESLIGADA: nao faz nada. E o padrao em testes e quando o Firebase
/// nao inicializou no arranque.
class AnaliticaInerte implements Analitica {
  const AnaliticaInerte();

  @override
  void telaVista(String nome) {}

  @override
  void erro({
    required String contexto,
    required String mensagemCurta,
    String? codigo,
  }) {}

  @override
  void validacaoDeCampo({
    required String tela,
    required String campo,
    required String regra,
  }) {}

  @override
  void criacaoConfirmada(String caminho) {}
}

/// Os CINCO eventos de sucesso, por caminho de `POST` (relativo a `/v1`).
///
/// Um unico ponto de verdade, usado pela implementacao Firebase E pelo teste.
/// Mapear por caminho (e nao disparar na tela) garante a regra do cliente:
/// o evento sai APENAS na resposta de sucesso do backend, nunca no clique.
String? eventoDeCriacao(String caminho) {
  final c = caminho.split('?').first.split('#').first;
  switch (c) {
    case '/auth/register':
      // "adicionar um usuario" = o cadastro/signup. Nao casou nenhum fluxo de
      // "adicionar tutor/pet a um perfil" no app; e a criacao de conta.
      return 'cadastro_concluido';
    case '/network/events':
      return 'evento_publicado';
    case '/directory/suggestions':
      return 'profissional_recomendado';
    case '/found-reports':
      return 'pet_encontrado_publicado';
  }
  if (_abrirCaso.hasMatch(c)) return 'pet_perdido_publicado';
  return null;
}

final RegExp _abrirCaso = RegExp(r'^/pets/[^/]+/lost-cases$');

/// Tira o acento de uma letra, para o GA4 so ver `[a-z0-9]`.
String semAcento(String bruto) {
  final buffer = StringBuffer();
  for (final letra in bruto.toLowerCase().split('')) {
    buffer.write(_acentos[letra] ?? letra);
  }
  return buffer.toString();
}

const Map<String, String> _acentos = <String, String>{
  'á': 'a', 'à': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a',
  'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',
  'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i',
  'ó': 'o', 'ò': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o',
  'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u',
  'ç': 'c', 'ñ': 'n',
};

/// Um segmento normalizado: so `[a-z0-9_-]`. Acento vira a letra base, o resto
/// vira `-`, e `-` repetido ou nas pontas some.
String normalizarSegmento(String bruto) {
  var s = semAcento(bruto);
  s = s.replaceAll(RegExp('[^a-z0-9_-]+'), '-');
  s = s.replaceAll(RegExp('-{2,}'), '-');
  s = s.replaceAll(RegExp(r'^[-_]+|[-_]+$'), '');
  return s;
}

/// Um caminho de tela normalizado: cada segmento por [normalizarSegmento],
/// juntados por `/`, sem segmento vazio.
String normalizarCaminhoDeTela(String bruto) {
  final partes = bruto
      .split('/')
      .map(normalizarSegmento)
      .where((String s) => s.isNotEmpty)
      .toList();
  return partes.join('/');
}

/// O `screen_name` AMIGAVEL e hierarquico de uma rota.
///
/// Mapeia o caminho concreto (com ids ja preenchidos) para um nome legivel
/// que deixa clara a pagina, NUNCA o nome tecnico da rota. A ordem importa: o
/// padrao mais especifico vem antes do mais generico. O resultado passa por
/// [normalizarCaminhoDeTela], entao nenhum nome escapa da regra do GA4 -- nem
/// o do `_fallback`, para o dia em que uma rota nova chegar sem mapa.
String nomeDaTela(Uri uri) {
  final caminho = uri.path.isEmpty ? '/' : uri.path;
  for (final par in _mapaDeTelas) {
    if (par.$1.hasMatch(caminho)) return normalizarCaminhoDeTela(par.$2);
  }
  // Fallback: segmentos ja decodificados (sem `%20`/`%C3`), normalizados.
  final cru = normalizarCaminhoDeTela(uri.pathSegments.join('/'));
  return cru.isEmpty ? 'desconhecida' : cru;
}

/// Pares (padrao do caminho, nome amigavel). Cobre TODA rota de
/// `lib/roteamento/rotas.dart`. O teste
/// `test/analytics/nomes_de_tela_test.dart` cobra que nenhuma rota fique sem
/// nome proprio (nenhuma pagina sem `screen_view`).
final List<(RegExp, String)> _mapaDeTelas = <(RegExp, String)>[
  (RegExp(r'^/$'), 'abertura'),
  (RegExp(r'^/entrar$'), 'conta/entrar'),
  (RegExp(r'^/criar-conta$'), 'conta/criar'),
  (RegExp(r'^/verifique-seu-email$'), 'conta/verifique-email'),
  (RegExp(r'^/esqueci-minha-senha$'), 'conta/esqueci-senha'),
  (RegExp(r'^/escanear$'), 'escanear'),
  (RegExp(r'^/t/[^/]+$'), 'tag/pet'),
  (RegExp(r'^/p/[^/]+$'), 'perdido/pagina-publica'),
  (RegExp(r'^/adocoes$'), 'pets/adocoes'),
  (RegExp(r'^/pets/novo/foto$'), 'pets/cadastro/foto'),
  (RegExp(r'^/pets/novo/sinais$'), 'pets/cadastro/sinais'),
  (RegExp(r'^/pets/novo$'), 'pets/cadastro/identificacao'),
  (RegExp(r'^/pets/cadastrado$'), 'pets/cadastro/concluido'),
  (RegExp(r'^/pets/plaquinha$'), 'pets/plaquinha/solicitar'),
  (RegExp(r'^/pets/plaquinha/[^/]+$'), 'pets/plaquinha/acompanhar'),
  (RegExp(r'^/pets/perdido/onde-e-quando$'), 'pets/perdido/onde-e-quando'),
  (RegExp(r'^/pets/perdido/alcance$'), 'pets/perdido/alcance'),
  (RegExp(r'^/pets/perdido/caso$'), 'pets/perdido/caso-aberto'),
  (RegExp(r'^/pets/perdido$'), 'pets/perdido/escolher-pet'),
  (RegExp(r'^/pets/[^/]+/editar$'), 'pets/editar'),
  (RegExp(r'^/pets/[^/]+/endereco-de-entrega$'), 'pets/endereco-de-entrega'),
  (RegExp(r'^/pets/[^/]+$'), 'pets/detalhe'),
  (RegExp(r'^/achados/novo$'), 'achados/registrar'),
  (RegExp(r'^/achados/registrado$'), 'achados/registrado'),
  (RegExp(r'^/achados/encontrei$'), 'achados/encontrei-este-pet'),
  (RegExp(r'^/achados/[^/]+$'), 'achados/detalhe'),
  (RegExp(r'^/mural/publicar$'), 'mural/publicar'),
  (RegExp(r'^/mural$'), 'mural'),
  (RegExp(r'^/rede/encontros/novo$'), 'comunidade/encontros/novo'),
  (RegExp(r'^/rede/encontros/[^/]+$'), 'comunidade/encontros/detalhe'),
  // O endereco do SITE do encontro, que chega pelo App Link antes de o
  // `redirect` o traduzir (lib/roteamento/links_do_site.dart). Sem esta linha
  // o slug viraria nome de tela pelo fallback.
  (RegExp(r'^/encontro/[^/]+$'), 'comunidade/encontros/detalhe'),
  (RegExp(r'^/rede/indicacoes/nova$'), 'comunidade/indicacoes/nova'),
  (RegExp(r'^/rede/indicacoes$'), 'comunidade/indicacoes'),
  (RegExp(r'^/rede/locais/[^/]+$'), 'comunidade/locais/detalhe'),
  (RegExp(r'^/rede$'), 'comunidade'),
  (RegExp(r'^/loja/produtos/[^/]+$'), 'loja/produto'),
  (RegExp(r'^/loja$'), 'loja'),
  (RegExp(r'^/perfil/minhas-fotos$'), 'perfil/minhas-fotos'),
  (RegExp(r'^/perfil/dados$'), 'perfil/dados'),
  (RegExp(r'^/perfil/achados$'), 'perfil/meus-achados'),
  (RegExp(r'^/perfil/eventos$'), 'perfil/meus-eventos'),
  (RegExp(r'^/perfil/pets$'), 'perfil/meus-pets'),
  (RegExp(r'^/perfil/bloqueados$'), 'perfil/bloqueados'),
  (RegExp(r'^/perfil/ajuda$'), 'perfil/ajuda'),
  (RegExp(r'^/perfil$'), 'perfil'),
  (RegExp(r'^/mensagens/[^/]+$'), 'mensagens/conversa'),
  (RegExp(r'^/mensagens$'), 'mensagens'),
  (RegExp(r'^/notificacoes$'), 'notificacoes'),
  (RegExp(r'^/avisos/comunicados/[^/]+$'), 'notificacoes/comunicado'),
  (RegExp(r'^/conexoes/pedidos$'), 'conexoes/pedidos'),
  (RegExp(r'^/conexoes$'), 'conexoes'),
  (RegExp(r'^/pessoa/[^/]+$'), 'pessoa/perfil'),
];

/// Corta a mensagem de regra para o que e SEGURO medir: tira a cauda de
/// sugestoes derivada do que a pessoa digitou (`... Tente maria-silva.`) e
/// limita a 100 caracteres (teto de valor de parametro do GA4).
String regraSegura(String regra) {
  var r = regra;
  final corte = r.indexOf(' Tente ');
  if (corte >= 0) r = r.substring(0, corte);
  r = r.trim();
  return r.length > 100 ? r.substring(0, 100) : r;
}

/// A mensagem de erro, limitada a 100 caracteres. E texto estatico nosso, sem
/// PII; so o teto do GA4 precisa ser respeitado.
String mensagemSegura(String mensagem) {
  final m = mensagem.trim();
  return m.length > 100 ? m.substring(0, 100) : m;
}
