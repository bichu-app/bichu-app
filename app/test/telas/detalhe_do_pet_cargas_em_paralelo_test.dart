// O DETALHE DO PET CARREGA AS TRES LEITURAS SECUNDARIAS JUNTAS (12/12/2026).
//
// Depois de `GET /pets/{id}` a ficha faz tres leituras: o QR da plaquinha
// (`/tags` e a imagem), os pedidos da plaquinha (`/tag-requests`) e o caso
// aberto (`/lost-cases/{id}`). Elas rodavam EM FILA, nessa ordem, e o cartao do
// caso aberto -- o do pet perdido, com a acao de compartilhar -- so aparecia
// depois das outras duas. Para quem abriu a ficha para divulgar o
// desaparecimento, a acao mais urgente da tela era a ultima a chegar.
//
// ===========================================================================
// COMO VER A ISCA REPROVANDO
// ===========================================================================
//
// Em `_carregar` (`lib/telas/pet/tela_detalhe_do_pet.dart`), troque o
// `Future.wait` pelas tres chamadas em fila:
//
//     await _carregarOQr(pet);
//     await _carregarOPedidoDaPlaquinha(pet);
//     await _carregarOCasoAberto(pet);
//
// Reprova `ISCA: o caso aberto aparece com o QR AINDA PENDENTE`, na contagem
// dos pedidos: com `/tags` sem resposta, `/lost-cases/{id}` nem sai.
//
// ===========================================================================
// POR QUE O PRIMEIRO CASO NAO USA `irPara` NEM `pumpAndSettle`
// ===========================================================================
//
// Com o QR pendente a tela desenha um `CircularProgressIndicator`, que anima
// para sempre: `pumpAndSettle` esgotaria o prazo e reprovaria por motivo que
// nao e o do caso. O caso empurra a rota e bombeia quadros contados.

import 'dart:async';

import 'package:bichu/dispositivo/saida_do_app.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/widgets/qr_da_plaquinha.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import '../api/pets_api_listar_test.dart' show petDoContrato;
import 'ajuda_de_tela.dart';

const String _idDoPet = '3f1d7a9e-0000-7000-8000-000000000001';
const String _idDoCaso = '7a2b9c10-0000-7000-8000-0000000000bb';
const String _urlPublica =
    'https://web.teste/p/a6MMv4fMZSE354uZz1YWUu9RNGpZs9BDshp0zUj1Y';

const String _caminhoDasTags = '/v1/pets/$_idDoPet/tags';
const String _caminhoDosPedidos = '/v1/pets/$_idDoPet/tag-requests';
const String _caminhoDoCaso = '/v1/lost-cases/$_idDoCaso';

/// A ficha inteira montada, para a ausencia e a presenca nao dependerem da
/// rolagem (o `ListView` nao constroi o que esta fora da janela).
void _telaAlta(WidgetTester tester) {
  tester.view.devicePixelRatio = 1;
  tester.view.physicalSize = const Size(400, 4000);
  addTearDown(tester.view.reset);
}

Map<String, dynamic> _casoDoContrato() => <String, dynamic>{
      'id': _idDoCaso,
      'pet_id': _idDoPet,
      'status': 'open',
      'opened_at': '2026-10-16T10:00:00.000Z',
      'last_seen_at': '2026-10-16T09:00:00.000Z',
      'area_label': 'Vila Mariana, São Paulo',
      'has_location': false,
      'description': null,
      'alert': <String, dynamic>{'reach_status': 'queued', 'radius_m': 5000},
      'reopen_deadline': null,
      'share_url': _urlPublica,
      'poster_url': null,
    };

/// A rede da ficha, com cada leitura secundaria decidida por quem chama.
///
/// [tags], [pedidos] e [caso] recebem o pedido e devolvem a resposta -- ou um
/// futuro que so completa quando o caso mandar, que e o que deixa uma leitura
/// PENDENTE enquanto as outras andam.
Future<http.Response> Function(http.Request) _rede(
  List<String> caminhos, {
  required FutureOr<http.Response> Function() tags,
  required FutureOr<http.Response> Function() pedidos,
  required FutureOr<http.Response> Function() caso,
}) {
  final pet = petDoContrato(id: _idDoPet, nome: 'Nina', casoAberto: _idDoCaso);
  return (req) async {
    final caminho = req.url.path;
    caminhos.add(caminho);
    if (req.method != 'GET') return problema('not-found', 404);
    if (caminho == _caminhoDasTags) return tags();
    if (caminho == _caminhoDosPedidos) return pedidos();
    if (caminho == _caminhoDoCaso) return caso();
    if (caminho == '/v1/pets/$_idDoPet') return json200(pet);
    if (caminho == '/v1/pets') {
      return json200(<String, dynamic>{
        'items': <dynamic>[pet],
      });
    }
    if (caminho.endsWith('/reference-data')) return json200(referenciaDeTeste());
    return problema('not-found', 404);
  };
}

http.Response _vazio() => json200(<String, dynamic>{'items': <dynamic>[]});

int _vezes(List<String> caminhos, String caminho) =>
    caminhos.where((c) => c == caminho).length;

void main() {
  tearDown(SaidaDoApp.restaurar);

  testWidgets('ISCA: o caso aberto aparece com o QR AINDA PENDENTE',
      (tester) async {
    _telaAlta(tester);
    final caminhos = <String>[];
    final tagsPresas = Completer<http.Response>();

    await abrirOApp(
      tester,
      deposito: depositoLogado(),
      rede: _rede(
        caminhos,
        tags: () => tagsPresas.future,
        pedidos: _vazio,
        caso: () => json200(_casoDoContrato()),
      ),
    );

    final contexto = tester.element(find.byType(Scaffold).first);
    unawaited(GoRouter.of(contexto).push(Rotas.detalheDoPetDe(_idDoPet)));
    for (var i = 0; i < 12; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }

    // O CONTROLE: a leitura do QR saiu e continua sem resposta. Sem isto o
    // caso ficaria verde com a tela nem tendo chegado nas leituras.
    expect(
      _vezes(caminhos, _caminhoDasTags),
      1,
      reason: 'REPROVA (controle): a ficha nao pediu as tags, e o QR nao esta '
          'pendente -- o caso perdeu o que ele existe para medir. Pedidos: '
          '$caminhos',
    );
    expect(tagsPresas.isCompleted, isFalse);
    expect(
      find.descendant(
        of: find.byType(QrDaPlaquinha),
        matching: find.byType(CircularProgressIndicator),
      ),
      findsOneWidget,
      reason: 'REPROVA (controle): o bloco do QR nao esta em carga.',
    );

    // A MEDIDA: com o QR preso, as outras duas ja sairam.
    expect(
      _vezes(caminhos, _caminhoDoCaso),
      1,
      reason: 'REPROVA: com `/tags` sem resposta, a ficha nao leu o caso '
          'aberto. As leituras voltaram a rodar em fila, e o cartao do pet '
          'perdido espera o QR. Pedidos: $caminhos',
    );
    expect(
      _vezes(caminhos, _caminhoDosPedidos),
      1,
      reason: 'REPROVA: o pedido da plaquinha esperou o QR. Pedidos: $caminhos',
    );
    expect(
      find.text('Compartilhar'),
      findsOneWidget,
      reason: 'REPROVA: o caso chegou e a acao de compartilhar nao esta na '
          'tela enquanto o QR carrega.',
    );

    // Solta o QR (em falha) e a tela continua inteira.
    tagsPresas.complete(problema('internal', 500));
    await tester.pumpAndSettle();
    expect(find.text(QrDaPlaquinha.naoCarregou), findsOneWidget);
    expect(find.text('Compartilhar'), findsOneWidget);
  });

  testWidgets(
      'o caso aberto aparece com o QR FALHANDO e com o pedido da plaquinha '
      'falhando', (tester) async {
    _telaAlta(tester);
    final caminhos = <String>[];
    await abrirOApp(
      tester,
      deposito: depositoLogado(),
      rede: _rede(
        caminhos,
        tags: () => problema('internal', 500),
        pedidos: () => problema('internal', 500),
        caso: () => json200(_casoDoContrato()),
      ),
    );
    await irPara(tester, Rotas.detalheDoPetDe(_idDoPet));

    expect(
      find.text('Nina'),
      findsWidgets,
      reason: 'REPROVA: a falha de uma leitura secundaria derrubou a ficha.',
    );
    expect(
      find.text(QrDaPlaquinha.naoCarregou),
      findsOneWidget,
      reason: 'REPROVA: a falha do QR nao virou o aviso proprio dele.',
    );
    expect(
      find.text('Compartilhar'),
      findsOneWidget,
      reason: 'REPROVA: a falha do QR escondeu o caso aberto.',
    );
  });

  testWidgets('o caso FALHANDO nao derruba a ficha nem esconde o QR',
      (tester) async {
    _telaAlta(tester);
    final caminhos = <String>[];
    await abrirOApp(
      tester,
      deposito: depositoLogado(),
      rede: _rede(
        caminhos,
        tags: _vazio,
        pedidos: _vazio,
        caso: () => problema('internal', 500),
      ),
    );
    await irPara(tester, Rotas.detalheDoPetDe(_idDoPet));

    expect(_vezes(caminhos, _caminhoDoCaso), 1);
    expect(find.text('Nina'), findsWidgets);
    expect(
      find.text('Compartilhar', skipOffstage: false),
      findsNothing,
      reason: 'Sem o caso lido nao ha endereco publico para compartilhar.',
    );
    expect(
      find.text(QrDaPlaquinha.titulo),
      findsOneWidget,
      reason: 'REPROVA: a falha do caso escondeu o bloco do QR.',
    );
    expect(
      find.text(QrDaPlaquinha.semTag('Nina')),
      findsOneWidget,
      reason: 'REPROVA: a leitura do QR nao chegou ao desfecho dela (sem tag '
          'ativa) com o caso falhando ao lado.',
    );
  });
}
