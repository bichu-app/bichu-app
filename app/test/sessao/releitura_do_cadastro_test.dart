// O AVISO DE CADASTRO A CONFIRMAR SOME DEPOIS QUE O E-MAIL E CONFIRMADO.
//
// Reclamacao do cliente em 16/12/2026: ele confirma o e-mail pelo navegador e
// o app continua mostrando o aviso de que falta confirmar.
//
// ---------------------------------------------------------------------------
// O DEFEITO, MEDIDO ANTES DE MEXER
// ---------------------------------------------------------------------------
// O servidor gravava certo (`email_verified_at`); o app e que nunca relia.
// `Usuario.emailVerificado` vem de `json['email_verified']`, fica guardado no
// chaveiro, e so mudava por `ControladorDeSessao.atualizarUsuario` -- que
// tinha exatamente dois chamadores, os dois logo depois de um `PATCH /me`. Na
// retomada rodavam a fila, as nao lidas e os avisos, e nenhuma delas pergunta
// `/me`. So um login novo limpava o aviso.
//
// ---------------------------------------------------------------------------
// POR QUE ESTE ARQUIVO MONTA O APP, E NAO CHAMA `ReleituraDoCadastro` DIRETO
// ---------------------------------------------------------------------------
// **Um teste que chame `reler()` na mao APROVA o defeito de hoje.** O que
// faltava nao era a funcao: era alguem CHAMAR uma. Por isso os casos de
// comportamento abrem o app de verdade com uma sessao gravada como nao
// confirmada, deixam a rede responder `/me`, e olham a tela e o contador de
// requisicoes. Nenhum deles chama `reler`.
//
// O grupo `A REGRA` e o unico que chama codigo direto, e de proposito: ele
// mede a REGUA da economia, que e uma expressao pura, e medi-la por tela
// custaria quatro arranques de app para afirmar quatro `bool`.
//
// ---------------------------------------------------------------------------
// O QUE CADA GRUPO PRECISA REPROVAR
// ---------------------------------------------------------------------------
//  1. `ISCA, O ARRANQUE` -- apague `await _relerOCadastro();` de `_arrancar()`
//     em `app.dart`. O caso reprova: o aviso continua na tela com o servidor
//     dizendo que o e-mail esta confirmado.
//  2. `ISCA, A RETOMADA` -- apague `unawaited(_relerOCadastro());` de
//     `didChangeAppLifecycleState`. O caso reprova. **Os dois momentos sao
//     medidos separados**, pelo mesmo motivo do dreno da fila: o arranque cobre
//     o app que o sistema matou enquanto a pessoa estava no navegador, a
//     retomada cobre o app que ficou vivo atras dele.
//  3. `A ECONOMIA` -- troque `valeReler` por `usuario != null`. O caso da
//     conta JA confirmada reprova: o app volta a perguntar `/me` a cada
//     retomada, a vida inteira da conta, para responder uma coisa que nao muda
//     mais.
//  4. `A CONTA QUE NAO CONFIRMOU` -- troque `valeReler` por `false`. Este caso
//     reprova. Ele existe para que a economia nao possa ser "implementada"
//     calando a pergunta: um app que nunca pergunta tambem passaria no item 3.

import 'dart:convert';

import 'package:bichu/api/modelos.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/sessao/releitura_do_cadastro.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';

/// O e-mail e o `id` da conta de `depositoLogado`, **escritos a mao**.
///
/// Lidos do helper, um caso ficaria verde no dia em que o `/me` respondesse
/// sobre OUTRA conta: `atualizarUsuario` troca o usuario da sessao sem
/// conferir de quem ele e.
const String _idDaConta = 'u-1';
const String _emailDaConta = 'marina@exemplo.com.br';

/// O corpo de `GET /v1/me`, como `#/components/schemas/Me` o declara.
Map<String, dynamic> _corpoDoMe({required bool emailVerificado}) {
  return <String, dynamic>{
    'id': _idDaConta,
    'email': _emailDaConta,
    'email_verified': emailVerificado,
    // Apelido obrigatorio desde 18/12/2026: sem ele o app so mostra a escolha.
    'handle': 'marina-teste',
    'contact_channel_verified': emailVerificado,
    'email_deliverable': true,
    'pending_profile_fields': <String>[],
    'can_open_lost_case': true,
  };
}

/// A rede que **registra cada `GET /v1/me`** e responde o que o caso mandar.
///
/// Ela nao e um duble mudo: o contador e a metade da medicao, porque a regra
/// que esta frente implementou e sobre QUANTAS vezes a pergunta sai.
Future<http.Response> Function(http.Request) _redeComMe({
  required bool emailVerificado,
  required List<String> perguntas,
}) {
  return (http.Request req) async {
    if (req.url.path == '/v1/me' && req.method == 'GET') {
      perguntas.add(req.url.toString());
      return json200(_corpoDoMe(emailVerificado: emailVerificado));
    }
    // Toda outra rota devolve lista vazia: as telas do arranque (pets,
    // contadores, avisos) nao sao o assunto de nenhum caso daqui.
    return json200(<String, dynamic>{'items': <dynamic>[]});
  };
}

/// A IDA AO NAVEGADOR E A VOLTA, **passo a passo**, a partir de `resumed`.
///
/// **A viagem inteira, e nao so a subida.** O Flutter afirma contra toda
/// transicao que o aparelho nao faz: para baixo e `resumed` -> `inactive` ->
/// `hidden` -> `paused`, para cima e o caminho de volta. Pular qualquer um
/// reprova com "Invalid state transition" assim que ha um
/// `AppLifecycleListener` montado, e qualquer campo de texto na tela monta um.
///
/// Comecando e terminando em `resumed`, ela pode ser chamada duas vezes
/// seguidas -- que e exatamente o que o caso da conta ja confirmada faz.
Future<void> _retomarOApp(WidgetTester tester) async {
  for (final estado in <AppLifecycleState>[
    AppLifecycleState.inactive,
    AppLifecycleState.hidden,
    AppLifecycleState.paused,
    AppLifecycleState.hidden,
    AppLifecycleState.inactive,
    AppLifecycleState.resumed,
  ]) {
    tester.binding.handleAppLifecycleStateChanged(estado);
    await tester.pump();
  }
  await tester.pumpAndSettle();
}

void main() {
  // ==========================================================================
  // 1. A REGRA DA ECONOMIA, pura
  // ==========================================================================
  group('A REGRA: pergunta-se enquanto houver algo a confirmar', () {
    test('conta com e-mail A CONFIRMAR: vale perguntar', () {
      expect(
        ReleituraDoCadastro.valeReler(_usuario(emailVerificado: false)),
        isTrue,
        reason: 'REPROVA: a conta que ainda ve o aviso na tela nunca seria '
            'perguntada, e o aviso voltaria a ser o que so um login novo '
            'limpa.',
      );
    });

    test('conta JA confirmada: nao vale perguntar nunca mais', () {
      expect(
        ReleituraDoCadastro.valeReler(_usuario(emailVerificado: true)),
        isFalse,
        reason: 'REPROVA: o app perguntaria `/me` a cada retomada, a vida '
            'inteira da conta, para responder uma coisa que nao muda mais. '
            '`email_verified` e porta de mao unica: nao ha caminho no produto '
            'que a desfaca.',
      );
    });

    test('sem sessao: nao ha de quem perguntar', () {
      expect(
        ReleituraDoCadastro.valeReler(null),
        isFalse,
        reason: 'REPROVA: `/me` sem token so devolveria 401. Isto nao e '
            'economia, e ausencia de pergunta a fazer.',
      );
    });

    test('a regua e a MESMA linha do aviso, e nao uma copia dela', () {
      // Se esta afirmacao reprovar, a pergunta certa nao e como fazer o teste
      // passar: e se alguem separou as duas regras. Separadas, volta a existir
      // o estado em que o aviso aparece e o app nunca pergunta.
      for (final verificado in <bool>[true, false]) {
        final usuario = _usuario(emailVerificado: verificado);
        expect(
          ReleituraDoCadastro.valeReler(usuario),
          usuario.faltaConfirmarOEmail,
          reason: 'REPROVA: a releitura passou a decidir por um criterio '
              'diferente do que faz o aviso aparecer.',
        );
      }
    });
  });

  // ==========================================================================
  // 2. O APP DE VERDADE: o aviso some
  // ==========================================================================
  group('ISCA: o aviso some sozinho depois da confirmacao no navegador', () {
    testWidgets('O ARRANQUE: o app abre, pergunta `/me` e o aviso nao aparece',
        (tester) async {
      final perguntas = <String>[];
      await abrirOApp(
        tester,
        // A SESSAO GRAVADA DIZ QUE FALTA CONFIRMAR, e e assim que o chaveiro
        // dela esta: a confirmacao aconteceu no navegador, fora do app.
        deposito: depositoLogado(emailVerificado: false),
        rede: _redeComMe(emailVerificado: true, perguntas: perguntas),
      );
      await irPara(tester, Rotas.pets);

      expect(
        perguntas,
        hasLength(1),
        reason: 'REPROVA: o app abriu com uma sessao que diz "falta '
            'confirmar" e NAO perguntou `/me`. Era o estado real: a retomada '
            'rodava fila, nao lidas e avisos, e nenhuma delas pergunta pelo '
            'cadastro.',
      );

      // O TEXTO ESTA ESCRITO A MAO, com acento e hifen. Lido de
      // `TextosDoAvisoDeCadastro` ele compararia a constante com ela mesma.
      expect(
        find.text('Confirme seu e-mail'),
        findsNothing,
        reason: 'REPROVA: o cliente confirmou o e-mail pelo navegador, o '
            'servidor respondeu `email_verified: true`, e o app continua '
            'pedindo que ele confirme. E a reclamacao de 16/12/2026.',
      );
      expect(
        find.text('E-mail não confirmado'),
        findsNothing,
        reason: 'REPROVA: a faixa cheia sumiu e sobrou a LINHA ENCOLHIDA, que '
            'diz a mesma mentira em letra menor.',
      );
    });

    testWidgets('A RETOMADA: a confirmacao acontece com o app vivo atras do '
        'navegador', (tester) async {
      final perguntas = <String>[];
      var confirmado = false;
      await abrirOApp(
        tester,
        deposito: depositoLogado(emailVerificado: false),
        rede: (http.Request req) async {
          if (req.url.path == '/v1/me' && req.method == 'GET') {
            perguntas.add(req.url.toString());
            return json200(_corpoDoMe(emailVerificado: confirmado));
          }
          return json200(<String, dynamic>{'items': <dynamic>[]});
        },
      );
      await irPara(tester, Rotas.pets);

      expect(
        find.text('Confirme seu e-mail'),
        findsOneWidget,
        reason: 'REPROVA POR VAZIO: a ancora deste caso e o aviso ESTAR na '
            'tela antes da confirmacao. Sem ela, o `findsNothing` do fim '
            'passaria com o aviso nunca tendo existido.',
      );
      expect(perguntas, hasLength(1));

      // A pessoa foi ao navegador e confirmou, e voltou para o app que nunca
      // morreu.
      confirmado = true;
      await _retomarOApp(tester);

      expect(
        perguntas,
        hasLength(2),
        reason: 'REPROVA: a volta ao primeiro plano nao perguntou nada. Sem '
            'este momento, o aviso so se corrigiria quando o sistema '
            'resolvesse matar o processo -- o que pode nao acontecer por '
            'dias.',
      );
      expect(
        find.text('Confirme seu e-mail'),
        findsNothing,
        reason: 'REPROVA: o `/me` da retomada respondeu confirmado e o aviso '
            'continua na tela. Perguntar sem repor a sessao nao conserta '
            'nada.',
      );
    });
  });

  // ==========================================================================
  // 3. A ECONOMIA, no app de verdade
  // ==========================================================================
  group('A ECONOMIA: a pergunta PARA quando nao ha mais o que confirmar', () {
    testWidgets('conta ja confirmada nao e perguntada em retomada nenhuma',
        (tester) async {
      final perguntas = <String>[];
      await abrirOApp(
        tester,
        deposito: depositoLogado(emailVerificado: true),
        rede: _redeComMe(emailVerificado: true, perguntas: perguntas),
      );
      await irPara(tester, Rotas.pets);

      await _retomarOApp(tester);
      await _retomarOApp(tester);

      expect(
        perguntas,
        isEmpty,
        reason: 'REPROVA: o app perguntou `/me` por uma conta que nao tem '
            'nada a confirmar, e perguntou em toda retomada. Uma pergunta por '
            'volta ao primeiro plano sairia a vida inteira da conta para '
            'responder algo que nao muda mais.',
      );
    });

    testWidgets('a conta que NAO confirmou continua sendo perguntada',
        (tester) async {
      final perguntas = <String>[];
      await abrirOApp(
        tester,
        deposito: depositoLogado(emailVerificado: false),
        // O servidor insiste no mesmo: ela ainda nao confirmou.
        rede: _redeComMe(emailVerificado: false, perguntas: perguntas),
      );
      await irPara(tester, Rotas.pets);
      expect(perguntas, hasLength(1));

      await _retomarOApp(tester);

      expect(
        perguntas,
        hasLength(2),
        reason: 'REPROVA: o app parou de perguntar por uma conta que ainda ve '
            'o aviso na tela. Economia implementada calando a pergunta deixa '
            'o defeito de 16/12/2026 exatamente onde ele estava.',
      );
      expect(
        find.text('Confirme seu e-mail'),
        findsOneWidget,
        reason: 'REPROVA: o aviso sumiu sem o servidor ter dito que o e-mail '
            'foi confirmado. Repor a sessao com o que voltou de `/me` nao '
            'pode inventar confirmacao nenhuma.',
      );
    });

    testWidgets('`/me` que FALHA nao derruba o app nem o aviso',
        (tester) async {
      await abrirOApp(
        tester,
        deposito: depositoLogado(emailVerificado: false),
        rede: (http.Request req) async {
          if (req.url.path == '/v1/me' && req.method == 'GET') {
            // 500 cru, e nao um `Problem`: e a falha que nem o servidor
            // esperava, e a que menos tem forma conhecida.
            return http.Response(
              jsonEncode(<String, dynamic>{'erro': 'qualquer coisa'}),
              500,
              headers: const <String, String>{
                'content-type': 'application/json',
              },
            );
          }
          return json200(<String, dynamic>{'items': <dynamic>[]});
        },
      );
      await irPara(tester, Rotas.pets);

      expect(
        find.text('Confirme seu e-mail'),
        findsOneWidget,
        reason: 'REPROVA: a releitura falhou e levou a tela junto. Uma '
            'retomada sem sinal nao pode derrubar o app: o custo de nao ter '
            'conseguido e o aviso ficar mais um ciclo, que e onde ele ja '
            'estava.',
      );
    });
  });
}

/// Um usuario como `Me` o declara, no recorte que a regra olha.
Usuario _usuario({required bool emailVerificado}) {
  return Usuario(
    id: _idDaConta,
    email: _emailDaConta,
    emailVerificado: emailVerificado,
    canalConfirmado: emailVerificado,
    apelido: 'marina-teste',
    pendencias: const <PendenciaDeCadastro>[],
    podeAbrirCaso: true,
  );
}
