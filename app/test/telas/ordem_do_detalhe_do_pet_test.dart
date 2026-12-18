// A ORDEM DOS BLOCOS NA PAGINA DO PET (cliente, 22/10/2026).
//
// Literal: *"Na pagina do perfil do pet, inverta os sinais particulares com a
// qr da plaquinha."*
//
// Era `Sinais particulares` e depois o `QR da plaquinha`; a inversao poz o QR
// primeiro. **O caso mede POSICAO NA TELA, e nao presenca**: uma isca de
// presenca ficaria verde com a inversao desfeita, e quem decide e a coordenada
// vertical.
//
// **O BLOCO DO QR SAIU DA FICHA EM 16/12/2026**, por decisao do cliente, e com
// ele morreu o caso da inversao -- um par em que um dos dois nao existe nao tem
// ordem. O que este arquivo mede hoje sao os ACOMPANHANTES, que a inversao
// preservou e que continuam de pe: `Cuidados` logo abaixo de `Sinais
// particulares` (os dois sao o cadastro do animal) e as acoes destrutivas por
// ultimo.
import 'dart:convert';

import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/telas/pet/textos_do_detalhe.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../api/pets_api_listar_test.dart' show petDoContrato;
import 'ajuda_de_tela.dart';

/// Uma tela de celular (400 dp) bem **alta**: a pagina do pet inteira fica
/// montada, e o caso le a POSICAO das secoes sem depender da rolagem.
///
/// Sem ela o `ListView` nao constroi o que esta fora da janela, e um caso de
/// ORDEM reprovaria dizendo que o bloco nao existe -- pelo motivo errado.
void _telaAlta(WidgetTester tester) {
  tester.view.devicePixelRatio = 1;
  tester.view.physicalSize = const Size(400, 4000);
  addTearDown(tester.view.reset);
}

const String _petId = '3f1d7a9e-0000-7000-8000-000000000001';

http.Response _json(Object corpo) => http.Response(
  jsonEncode(corpo),
  200,
  headers: const <String, String>{'content-type': 'application/json'},
);

Future<void> _abrirAPaginaDoPet(WidgetTester tester) async {
  await abrirOApp(
    tester,
    deposito: depositoLogado(),
    rede: (http.Request pedido) async {
      final caminho = pedido.url.path;
      if (caminho.endsWith('/pets/$_petId')) {
        return _json(
          petDoContrato(
            id: _petId,
          )..addAll(<String, dynamic>{
            'distinguishing_marks': 'Mancha branca no peito.',
            'care_notes': 'Remedio para alergia toda manha.',
          }),
        );
      }
      if (caminho.endsWith('/pets')) {
        return _json(<String, dynamic>{'items': <dynamic>[]});
      }
      // Tags e pedidos de plaquinha: vazios. O bloco do QR continua sendo
      // desenhado -- ele tem titulo e estado proprios --, e e o titulo que
      // este caso localiza.
      return _json(<String, dynamic>{'items': <dynamic>[]});
    },
  );
  await irPara(tester, Rotas.detalheDoPetDe(_petId));
  await tester.pumpAndSettle();
}

void main() {
  // ===========================================================================
  // O CASO DA INVERSAO DE 22/10/2026 MORREU EM 16/12/2026
  // ===========================================================================
  //
  // Ele media *"inverta os sinais particulares com a qr da plaquinha"*: o bloco
  // `QR da plaquinha` tinha de vir ACIMA de `Sinais particulares`. O bloco saiu
  // da ficha com a decisao de 16/12 (a plaquinha virou NFC e o dono nao ve mais
  // quadrado), e com ele saiu o que havia para ordenar. O caso nao foi
  // reescrito em cima de outro par porque nao ha outro par: a inversao era
  // sobre aqueles dois blocos, e um deles nao existe.
  //
  // Os DOIS casos abaixo nao dependiam do QR e continuam medindo o que mediam:
  // `Cuidados` colado em `Sinais particulares`, e as acoes destrutivas por
  // ultimo.

  // DESLIGAR PARA VER REPROVAR: no mesmo arquivo, mova o `_CartaoDeTexto` de
  // `Cuidados` para longe do de `Sinais particulares` (por exemplo, para
  // antes do QR). Este caso reprova.
  testWidgets('`Cuidados` continua logo abaixo de `Sinais particulares`',
      (tester) async {
    _telaAlta(tester);
    await _abrirAPaginaDoPet(tester);

    final sinais = find.text(TextosDoDetalhe.rotuloDosSinais);
    final cuidados = find.text('Cuidados');
    expect(sinais, findsOneWidget);
    expect(
      cuidados,
      findsOneWidget,
      reason: 'REPROVA (controle positivo): o pet desta bancada tem '
          '`care_notes`, entao o bloco `Cuidados` tem de existir.',
    );

    expect(
      tester.getTopLeft(sinais).dy,
      lessThan(tester.getTopLeft(cuidados).dy),
      reason:
          'REPROVA: `Cuidados` subiu acima de `Sinais particulares`. A '
          'inversao de 22/10 trocou os dois blocos COM os seus acompanhantes: '
          'os dois cartoes de texto sao o cadastro do animal e sao o mesmo '
          'assunto.',
    );
  });

  // DESLIGAR PARA VER REPROVAR: mova `_AcaoEmTexto` de `excluir` para antes do
  // bloco do QR. Este caso reprova.
  testWidgets('as acoes destrutivas continuam por ULTIMO', (tester) async {
    _telaAlta(tester);
    await _abrirAPaginaDoPet(tester);

    final excluir = find.text(TextosDoDetalhe.excluir);
    final sinais = find.text(TextosDoDetalhe.rotuloDosSinais);
    final cuidados = find.text('Cuidados');
    expect(excluir, findsOneWidget);
    expect(sinais, findsOneWidget);
    expect(cuidados, findsOneWidget);

    final yDoExcluir = tester.getTopLeft(excluir).dy;
    // A ANCORA DE CIMA ERA O BLOCO DO QR ate 16/12/2026. Com ele fora, a de
    // cima passou a ser `Cuidados`, que e o ultimo cartao de texto da ficha: se
    // `Excluir` subir acima dele, subiu para dentro do cadastro do animal.
    expect(
      yDoExcluir,
      greaterThan(tester.getTopLeft(cuidados).dy),
      reason: 'REPROVA: `Excluir` subiu acima de `Cuidados`.',
    );
    expect(
      yDoExcluir,
      greaterThan(tester.getTopLeft(sinais).dy),
      reason:
          'REPROVA: `Excluir` subiu acima de `Sinais particulares`. A '
          'inversao de 22/10 mexeu em DOIS blocos e nao podia mexer nas '
          'acoes destrutivas: elas ficam no fim e separadas por mais de 16 dp '
          'de qualquer outro alvo (7.6.3).',
    );
  });
}
