import 'api_client.dart';
import 'falhas.dart';
import 'modelos_conversa.dart';
import 'problem.dart';

/// As operacoes da conversa mediada que o app consome (`tags:
/// [conversations]`).
class ConversasApi {
  const ConversasApi(this._api);

  final ApiClient _api;

  /// O limite das MENSAGENS de uma conversa: **dez** (decisao do cliente de
  /// 23/12/2026: "o app deve mostrar as ultimas 10 mensagens, e conforme o
  /// usuario rolar ... trazer de 10 em 10"). A abertura traz as dez mais novas
  /// e cada pagina do cursor, as dez anteriores. O padrao do servidor continua
  /// 20, que e o que o app 1.0.3 das lojas pede.
  static const int limitePadrao = 10;

  /// O limite da LISTA de conversas: **dez**.
  static const int limiteDaLista = 10;

  /// `GET /v1/conversations` (`listConversations`) -- as minhas conversas.
  Future<PaginaDeConversas> listar({
    String? cursor,
    int limite = limiteDaLista,
    String? termo,
  }) async {
    final buscado = termo?.trim();
    final json = await _api.get(
      '/conversations',
      query: <String, String>{
        'limit': '$limite',
        if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
        if (buscado != null && buscado.isNotEmpty) 'q': buscado,
      },
    );
    return _ler(() => PaginaDeConversas.doJson(json));
  }

  /// `GET /v1/conversations?ref=` (`listConversations`, 23/12/2026): a conversa
  /// da referencia publica que o push `mensagemNova` levou, ou nulo.
  ///
  /// O push nunca leva o id (ADR-0010 item 6), e por isso o toque passa por
  /// aqui. Nulo quando a referencia nao e de conversa minha: o servidor recorta
  /// pelo chamador e responde lista vazia, igual a referencia que nao existe.
  Future<Conversa?> porReferencia(String ref) async {
    final limpa = ref.trim();
    if (limpa.isEmpty) return null;
    final json = await _api.get(
      '/conversations',
      query: <String, String>{'limit': '1', 'ref': limpa},
    );
    final pagina = _ler(() => PaginaDeConversas.doJson(json));
    return pagina.items.isEmpty ? null : pagina.items.first;
  }

  /// `GET /v1/conversations/{conversationId}` (`getConversation`) -- a conversa
  /// e as mensagens dela.
  Future<Conversa> buscar(
    String conversaId, {
    String? cursor,
    int limite = limitePadrao,
  }) async {
    final json = await _api.get(
      _caminho(conversaId),
      query: <String, String>{
        'limit': '$limite',
        if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
      },
    );
    final conversa = _ler(() => Conversa.doJson(json));
    if (conversa == null) {
      throw const FormatException(
        'resposta de conversa fora do contrato: `id` ou `status` ausente, '
        'ou `status` com valor que este build nao conhece',
      );
    }
    return conversa;
  }

  /// `POST /v1/conversations` (`openConnectionConversation`, 18/12/2026): abre,
  /// ou reabre, a conversa com uma CONEXAO ACEITA, enderecada pelo apelido.
  ///
  /// `201` (nasceu agora) e `200` (ja existia) sao a mesma coisa para a tela:
  /// a conversa entre os dois, com a primeira pagina de mensagens. As recusas
  /// saem como [FalhaDaApi]: `404` identico para tudo o que nao pode (sem
  /// conexao aceita, bloqueio, conta desabilitada, apelido inexistente) e `409
  /// contact-channel-unverified` para quem ainda nao confirmou o e-mail.
  Future<Conversa> abrirComConexao(String apelido) async {
    final limpo = apelido.startsWith('@') ? apelido.substring(1) : apelido;
    final json = await _api.post(
      '/conversations',
      corpo: <String, dynamic>{'handle': limpo.trim()},
    );
    final conversa = _ler(() => Conversa.doJson(json));
    if (conversa == null) {
      throw const FormatException(
        'resposta de abertura de conversa fora do contrato: `id` ou `status` '
        'ausente',
      );
    }
    return conversa;
  }

  /// `POST /v1/conversations/{conversationId}/messages`
  /// (`postConversationMessage`).
  Future<MensagemDaConversa> enviar(
    String conversaId,
    String texto, {
    String? fotoUploadId,
  }) async {
    final json = await _api.post(
      '${_caminho(conversaId)}/messages',
      corpo: <String, dynamic>{
        'body': texto,
        if (fotoUploadId != null && fotoUploadId.isNotEmpty)
          'photo_upload_id': fotoUploadId,
      },
    );
    final mensagem = _ler(() => MensagemDaConversa.doJson(json));
    if (mensagem == null) {
      throw const FormatException(
        'resposta de mensagem fora do contrato: `sender_role`, `body` ou '
        '`created_at` ausente',
      );
    }
    return mensagem;
  }

  /// `POST /v1/me/conversations-seen` (`markMyConversationsSeen`).
  Future<void> marcarListaVista() async {
    try {
      await _api.post('/me/conversations-seen');
    } on FalhaDeChamada {
      // Ver o doc acima. Nao relanca.
    }
  }

  /// Le uma resposta, e resposta fora do contrato sai como `FormatException`.
  static T _ler<T>(T Function() ler) {
    try {
      return ler();
    } on TypeError catch (erro) {
      throw FormatException('resposta da conversa fora do contrato: $erro');
    }
  }

  static String _caminho(String conversaId) =>
      '/conversations/${Uri.encodeComponent(conversaId)}';
}

/// A recusa que diz **"a foto ainda nao esta pronta"**, e nao "a foto nao
/// serve".
bool fotoAindaNaoEstaPronta(Problem problem) {
  const List<String> candidatos = <String>[
    'photo-not-ready',
    'upload-not-ready',
    'photo-processing',
  ];
  for (final slug in candidatos) {
    if (problem.tipoUri.endsWith('/$slug')) return true;
  }
  return problem.tipo == ProblemTipo.precondicaoNecessaria ||
      problem.tipo == ProblemTipo.precondicaoFalhou;
}

/// A recusa DEFINITIVA da foto anexada: os bytes nao servem.
bool fotoFoiRecusadaPeloServidor(Problem problem) {
  return problem.tipoUri.endsWith('/photo-rejected');
}
