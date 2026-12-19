// F1.6 — Pet cadastrado.
//
// Ate 18/12/2026 esta era "a unica tela em que o codigo da tag aparece por
// extenso", com `Copiar o código` ao lado e a linha do codigo impresso. A
// plaquinha virou NFC pura em 16/12/2026 e o cliente pediu para rever o fim do
// cadastro (*"no final fala do QR CODE e do codigo que fica impresso na tag"*):
// o codigo, o `Copiar` e a linha sairam, e os casos abaixo cobram que nao
// voltem.
//
// A isca que fica e a do QR de enfeite: quando a emissao falha, a tela **nao
// mostra QR nem codigo nenhum**.

import 'package:bichu/api/modelos_pet.dart';
import 'package:bichu/roteamento/rotas.dart';
import 'package:bichu/telas/pet/resultado_do_cadastro.dart';
import 'package:bichu/telas/pet/textos_do_cadastro.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

void main() {
  const String codigo = 'BCH-7K2M-91QD';

  Pet nina({List<RedacaoDeCuidados> redacoes = const <RedacaoDeCuidados>[]}) {
    return Pet(
      id: '018f7c1e-7a2b-7c3d-9e4f-2b1a0c9d8e7f',
      nome: 'Nina',
      especie: Especie.cao,
      redacoesDeCuidados: redacoes,
    );
  }

  /// A resposta de `POST /v1/pets/{petId}/tags` **como o contrato a declara**.
  ///
  /// A rota nao existe no servidor ainda; o que o teste manda e o esquema
  /// `PetTagIssued`, campo a campo, e nao um corpo inventado que caiba no que
  /// a tela quer.
  http.Response tagEmitida() {
    return json200(
      <String, dynamic>{
        'id': '11111111-2222-3333-4444-555555555555',
        'status': 'active',
        'code_suffix': '1QD',
        'created_at': '2026-09-17T18:20:00Z',
        'code': codigo,
        'url': 'https://bichu.app/t/$codigo',
      },
      status: 201,
    );
  }

  Future<void> abrirF16(
    WidgetTester tester, {
    required Future<http.Response> Function(http.Request) rede,
    Pet? pet,
  }) async {
    await abrirOApp(tester, rede: rede);
    await irPara(
      tester,
      Rotas.petCadastrado,
      extra: ResultadoDoCadastro(pet: pet ?? nina()),
    );
  }

  group('a emissao deu certo', () {
    Future<void> abrir(WidgetTester tester, {Pet? pet}) {
      return abrirF16(tester, rede: (_) async => tagEmitida(), pet: pet);
    }

    testWidgets('o titulo e o do UX, e nao o do rascunho do Figma',
        (tester) async {
      await abrir(tester);

      expect(
        find.text('Nina está no Bichu.'),
        findsOne,
        reason: 'REPROVA: o titulo voltou para o do desenho. O proprio Figma '
            'marca que o texto de F1.6 e da designer e nao passou por revisao '
            'de UX; o inventario reescreveu a tela inteira depois.',
      );
    });

    // A PLAQUINHA E NFC PURA DESDE 16/12/2026, e o fim do cadastro deixou de
    // mostrar o codigo em 18/12/2026 (Trello, CONTA | APP: *"no final fala do
    // QR CODE e do codigo que fica impresso na tag, precisamos rever o
    // fluxo"*). Ninguem digita, copia nem imprime codigo: quem encontra o pet
    // encosta o celular na plaquinha. A emissao continua, porque e ela que liga
    // a plaquinha ao pet.
    testWidgets('o codigo NAO aparece, e nao ha `Copiar`', (tester) async {
      await abrir(tester);

      expect(
        find.text(codigo),
        findsNothing,
        reason: 'REPROVA: o codigo da tag voltou a aparecer. Com a plaquinha '
            'so NFC ninguem o digita nem o imprime.',
      );
      expect(find.textContaining('Copiar'), findsNothing);
      expect(find.byIcon(Icons.copy), findsNothing);
    });

    testWidgets('nenhum texto fala de QR, de escanear ou de codigo impresso',
        (tester) async {
      await abrir(tester);

      final textos = tester
          .widgetList<Text>(find.byType(Text))
          .map((t) => (t.data ?? t.textSpan?.toPlainText() ?? '').toLowerCase())
          .join(' | ');
      for (final proibido in <String>['qr', 'escane', 'impress', 'código']) {
        expect(
          textos.contains(proibido),
          isFalse,
          reason: 'REPROVA: a tela ainda diz "$proibido". O fluxo e NFC: quem '
              'encontra encosta o celular na plaquinha. Textos: $textos',
        );
      }
    });

    testWidgets('o texto diz que quem encontra encosta o celular na plaquinha',
        (tester) async {
      await abrir(tester);
      expect(
        find.text(TextosDoCadastro.corpoPetCadastrado),
        findsOne,
      );
      expect(
        TextosDoCadastro.corpoPetCadastrado,
        contains('encostar o celular na plaquinha'),
      );
    });

    testWidgets('a emissao da tag continua saindo', (tester) async {
      final pedidos = <http.Request>[];
      await abrirF16(
        tester,
        rede: (req) async {
          pedidos.add(req);
          return tagEmitida();
        },
      );
      expect(
        pedidos.where(
          (p) => p.method == 'POST' && p.url.path.endsWith('/tags'),
        ),
        hasLength(1),
        reason: 'REPROVA: a tela deixou de emitir a tag. Sem a emissao a '
            'plaquinha nao fica ligada ao pet.',
      );
    });

    testWidgets('a acao principal e `Fazer a tag da coleira`, e a secundaria e '
        'texto', (tester) async {
      await abrir(tester);

      expect(
        find.widgetWithText(BotaoPrimario, TextosDoCadastro.fazerATag),
        findsOne,
        reason: 'REPROVA: a acao principal mudou de rotulo. O desenho dizia '
            '"Imprimir a tag"; o inventario do UX diz `Fazer a tag da '
            'coleira`, e a tag pode ser gravada, e nao so impressa.',
      );
      expect(
        find.widgetWithText(TextButton, TextosDoCadastro.depois),
        findsOne,
        reason: 'REPROVA: `Depois` sumiu, ou virou botao. A especificacao pede '
            'secundaria EM TEXTO.',
      );
    });

    testWidgets('a saida e FECHAR, porque a tela e destino', (tester) async {
      await abrir(tester);

      expect(
        find.byTooltip('Fechar'),
        findsOne,
        reason: 'REPROVA: a saida virou `Voltar`. Os tres passos do '
            'assistente foram substituidos de proposito e nao existem mais: '
            'nao ha para onde voltar, ha de onde sair.',
      );
    });
  });

  group('a emissao falhou', () {
    testWidgets('o texto diz na PRIMEIRA frase que o cadastro ficou de pe',
        (tester) async {
      await abrirF16(tester, rede: (_) async => http.Response('', 500));

      expect(
        find.textContaining('Nina está cadastrado'),
        findsOne,
        reason: 'REPROVA: a tela nao disse que o cadastro sobreviveu. O medo '
            'imediato de quem ve a falha e ter perdido o cadastro, e a frase '
            'precisa responder isso antes de qualquer outra coisa.',
      );
      expect(find.textContaining('ainda não ficou pronto'), findsOne);
    });

    testWidgets('NAO ha QR nem codigo de enfeite', (tester) async {
      await abrirF16(tester, rede: (_) async => http.Response('', 500));

      expect(
        find.text(codigo),
        findsNothing,
        reason: 'REPROVA: apareceu um codigo sem emissao. Um QR de enfeite '
            'aqui vira uma plaquinha impressa que nao resolve.',
      );
      expect(find.byType(Image), findsNothing);
      expect(
        find.textContaining('único lugar onde o código aparece inteiro'),
        findsNothing,
        reason: 'REPROVA: a tela prometeu um codigo que nao existe.',
      );
    });

    testWidgets('`Tentar de novo` esta la', (tester) async {
      await abrirF16(tester, rede: (_) async => http.Response('', 500));
      expect(find.text('Tentar de novo'), findsOne);
    });
  });

  testWidgets('o aviso da redacao de care_notes aparece aqui, sem acusar '
      'ninguem', (tester) async {
    await abrirF16(
      tester,
      rede: (_) async => tagEmitida(),
      pet: nina(redacoes: <RedacaoDeCuidados>[RedacaoDeCuidados.telefone]),
    );
    await rolarAte(tester, find.textContaining('Tiramos o telefone'));

    expect(
      find.textContaining('Tiramos o telefone'),
      findsOne,
      reason: 'REPROVA: o aviso da redacao nao chegou a confirmacao do '
          'cadastro. A pessoa vai ver um texto sumir e nao vai saber por que.',
    );
    expect(
      find.textContaining('O resto do que você escreveu foi salvo'),
      findsOne,
      reason: 'REPROVA: sumiu a frase que mata o medo de ter perdido tudo, '
          'que e a reacao real de quem ve texto sumir.',
    );
  });
}
