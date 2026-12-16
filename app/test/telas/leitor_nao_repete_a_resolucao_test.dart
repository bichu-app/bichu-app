// ISCA (A): o leitor nao resolve o mesmo QR de novo enquanto ha tela por cima.
//
// **O CONTEUDO LIDO TROCOU EM 16/12/2026, E O DEFEITO NAO.** O relato do
// cliente era sobre a plaquinha, e a plaquinha saiu do app: ela virou NFC e
// abre no navegador. O leitor que sobrou resolve o QR de CONVITE de outro
// tutor, e o mecanismo do laco e letra por letra o mesmo -- `push` nao tira o
// leitor da arvore, a camera continua entregando o mesmo simbolo, e um portao
// aberto cedo demais empilha copia atras de copia da tela de destino. O que
// mudou e o destino (`/perfil/{apelido}` no lugar de `/t/{codigo}`) e a
// chamada contada (`POST /connection-invites/resolution` no lugar de
// `GET /tags/{code}`).
//
// ## O defeito que ela desliga
//
// O relato do cliente: *"ao scanear uma tag, a aplicacao entrou em looping
// varias vezes, e depois de tudo abriu uma tela"*.
//
// O mecanismo estava em `tela_leitor_de_qr.dart`. O unico portao contra a
// repeticao era `_resolvendo`, e ele era DESLIGADO antes do `push`:
//
//     setState(() { _resolvendo = false; ... });
//     await context.push(Rotas.petDaTagDe(codigo), extra: tag);
//
// `push` nao tira o leitor da arvore -- e dito no proprio comentario da linha,
// como virtude ("o leitor continua na pilha"). Por continuar na arvore, o
// `MobileScanner` continua entregando o MESMO simbolo varias vezes por
// segundo. Cada quadro passava pelo portao ja aberto, resolvia o codigo de
// novo e empilhava outra copia da tela do pet: uma rajada de
// `GET /v1/tags/{code}` e uma pilha de telas identicas para voltar uma a uma.
//
// ## Por que ela e prova por DESLIGAMENTO
//
// O caso CONTA as idas ao servidor e CONTA as copias da tela na arvore. Ele
// nao afirma que "a tela abriu", que e o que ficaria verde com o defeito
// presente -- com o laco a tela tambem abre, varias vezes. Devolver
// `_rotaSobreposta` ao que era, ou religa-lo depois do `push` em vez de antes,
// faz os dois numeros subirem e os dois `expect` reprovarem com o numero medido
// na mensagem.
//
// O segundo caso prova que o portao ABRE de novo: um portao que ficasse fechado
// para sempre tambem zeraria a contagem, e seria um defeito pior -- quem leu o
// convite errado voltaria para a camera e ela nunca mais leria nada. Sem este
// caso, a correcao poderia ser "desligar a camera".

import 'dart:convert';

import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/telas/pessoa/tela_perfil_de_pessoa.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

void main() {
  /// Dois tokens como `opaqueToken` os produz: 32 bytes em base64url.
  ///
  /// Sao dois porque o segundo caso precisa distinguir "resolveu o segundo
  /// convite" de "resolveu o primeiro de novo".
  const String tokenDeConvite = 'AbC1dEf2GhI3jKl4MnO5pQr6StU7vWx8YzA9bCd0eF-';
  const String outroToken = 'Zx9Wv8Ut7Sr6Qp5On4Ml3Kj2Ih1Gf0Ed-CbA9zY8xW7';

  /// Quantos quadros a camera entrega enquanto a tela do pet sobe.
  ///
  /// Seis e conservador: `DetectionSpeed.normal` entrega varios por segundo, e
  /// a transicao de rota do Material dura 300 ms. O numero nao precisa ser o
  /// real -- precisa ser maior que um, que e o que o portao promete.
  const int quadrosDepoisDoPush = 6;

  Map<String, dynamic> corpoDoPerfil(String apelido, String nome) =>
      <String, dynamic>{
        'handle': apelido,
        'public_ref': 'ABCDEFGHIJKLMNOPQRSTUV',
        'display_name': nome,
        'pets_count': 2,
        'connections_count': 38,
        'connection_state': 'none',
        'is_self': false,
      };

  /// A rede que CONTA as idas a `POST /v1/connection-invites/resolution`.
  ///
  /// A contagem e por TOKEN, lido do corpo do pedido: o segundo caso le o
  /// outro convite e precisa distinguir "resolveu o segundo" de "resolveu o
  /// primeiro de novo".
  (Future<http.Response> Function(http.Request), Map<String, int>)
      redeQueConta() {
    final idas = <String, int>{};
    Future<http.Response> rede(http.Request req) async {
      final caminho = req.url.path;
      if (req.method == 'POST' &&
          caminho.endsWith('/connection-invites/resolution')) {
        final corpo = jsonDecode(req.body) as Map<String, dynamic>;
        final qual = corpo['invite_token'] as String;
        idas[qual] = (idas[qual] ?? 0) + 1;
        return json200(
          qual == tokenDeConvite
              ? corpoDoPerfil('marina-vet', 'Marina')
              : corpoDoPerfil('joao-tutor', 'João'),
        );
      }
      // A TELA DE PERFIL RECARREGA POR APELIDO depois de o leitor empurrar a
      // rota: a resolucao do convite devolve `PersonProfile`, e a tela de
      // destino le `getPersonProfile` com o apelido do endereco.
      if (caminho.contains('/people/')) {
        final apelido = caminho.split('/').last;
        return json200(
          corpoDoPerfil(
            apelido,
            apelido == 'marina-vet' ? 'Marina' : 'João',
          ),
        );
      }
      return http.Response('', 404);
    }

    return (rede, idas);
  }

  Future<LeitorDeQrDeTeste> escanear(
    WidgetTester tester,
    Future<http.Response> Function(http.Request) rede,
  ) async {
    final leitor = LeitorDeQrDeTeste();
    await abrirOApp(
      tester,
      rede: rede,
      deposito: depositoLogado(),
      camera: CameraDeTeste(EstadoDaPermissao.concedida),
      leitorDeQr: leitor,
    );
    // **A porta de escanear MUDOU DE LUGAR TRES VEZES, e nenhuma delas e
    // aqui**: icone na barra de `Pets` em 18/10, tela da conta em 19/10, e o
    // grupo `Comunidade` do menu da conta mais o bloco do convite em `Meus
    // dados` em 16/12. Por isso ela mora num ajudante so, `irAoLeitorDeQr`,
    // que sabe onde ela esta hoje -- as tres mudancas custaram zero edicoes
    // neste arquivo.
    await irAoLeitorDeQr(tester);
    leitor.ler(tokenDeConvite);
    await tester.pumpAndSettle();
    return leitor;
  }

  group('ISCA — a camera cala enquanto ha tela por cima', () {
    testWidgets(
      'o mesmo simbolo entregue $quadrosDepoisDoPush vezes depois do push '
      'produz UMA ida ao servidor e UMA tela',
      (tester) async {
        final (rede, idas) = redeQueConta();
        final leitor = await escanear(tester, rede);

        expect(
          find.byType(TelaDePerfilDePessoa),
          findsOneWidget,
          reason:
              'REPROVA ANTES DA MEDICAO: a primeira leitura nao abriu o '
              'perfil de quem emitiu o convite. O caso mede repeticao, e sem '
              'a primeira resolucao nao ha o que repetir.',
        );

        // A CAMERA NAO PAROU. O leitor continua montado embaixo do perfil
        // -- `push` e nao `go` --, e o mesmo simbolo continua no quadro.
        for (var i = 0; i < quadrosDepoisDoPush; i++) {
          leitor.ler(tokenDeConvite);
          await tester.pump(const Duration(milliseconds: 16));
        }
        await tester.pumpAndSettle();

        expect(
          idas[tokenDeConvite],
          1,
          reason:
              'REPROVA: o leitor foi ao servidor ${idas[tokenDeConvite]} '
              'vezes para o MESMO QR. Era este o laco que o cliente viu '
              '("entrou em looping varias vezes"): `_resolvendo` era desligado '
              'ANTES do `push`, o leitor continuava montado com a camera viva '
              'embaixo da tela de destino, e cada quadro seguinte disparava '
              'outra resolucao. Um simbolo parado na frente da lente e UMA '
              'resolucao. **E com o convite isto custa mais caro que com a '
              'plaquinha**: o servidor tem teto de 20 tentativas invalidas por '
              'hora, e uma rajada gasta o teto de quem nem errou.',
        );

        expect(
          find.byType(TelaDePerfilDePessoa, skipOffstage: false),
          findsOneWidget,
          reason:
              'REPROVA: ha mais de uma copia do perfil empilhada. E a segunda '
              'metade do mesmo defeito, e a que o cliente sentiu no dedo: '
              'depois do laco ele precisava voltar uma tela por vez para sair '
              '("depois de tudo abriu uma tela"). O portao precisa valer para '
              'o `push`, e nao so para a chamada.',
        );
      },
    );

    testWidgets('o portao ABRE de novo quando o perfil sai da pilha', (
      tester,
    ) async {
      final (rede, idas) = redeQueConta();
      final leitor = await escanear(tester, rede);

      // Volta para a camera, que e o caminho de quem leu o QR errado, ou de
      // quem esta num evento conectando com a segunda pessoa da fila. O
      // comentario do `push` promete exatamente isto.
      await tester.tap(find.byTooltip('Voltar'));
      await tester.pumpAndSettle();

      leitor.ler(outroToken);
      await tester.pumpAndSettle();

      expect(
        idas[outroToken],
        1,
        reason:
            'REPROVA: a camera ficou muda depois de o perfil sair. O conserto '
            'do laco nao pode ser desligar o leitor: num evento a pessoa '
            'conecta com uma, volta, e aponta para a proxima sem tocar em '
            'nada, e e isso que o `push` existe para permitir. O portao fecha '
            'na ida e ABRE na volta.',
      );
      expect(
        find.textContaining('João'),
        findsWidgets,
        reason:
            'REPROVA: o segundo convite resolveu no servidor e a tela nao '
            'mudou de pessoa.',
      );
    });
  });
}
