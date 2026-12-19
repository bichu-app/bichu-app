// A FOTO DO USUARIO NO TOPO DO MURAL (Trello, CONTA/MURAL, 18/12/2026).
//
// Cliente, literal: *"Não aparece minha foto de usuário em cima, junto com o
// nome do Mural (nas outras páginas aparece)"*.
//
// O avatar e o mesmo `AvatarDaConta` em toda secao, e a URL vem da SESSAO. A
// diferenca entre as secoes estava em QUEM reconstroi a barra quando a sessao
// muda: `Pets`, `Rede` e `Perfil` envolviam a `TelaDeAba` num `AnimatedBuilder`
// da sessao; `Mural` e `Loja` nao. A casca guarda a secao ja aberta, entao a
// barra do Mural ficava congelada na sessao do momento em que ele foi aberto
// pela primeira vez: a foto cadastrada depois (em `Meus dados`) ou a que chega
// na releitura do cadastro nunca subia para o topo dele.
//
// O caso abaixo reproduz exatamente esse caminho: abre o Mural sem foto, troca
// o usuario da sessao por um COM foto (o que `Meus dados` faz depois do envio)
// e cobra a foto no circulo do Mural, sem sair da secao.

import 'package:bichu/api/modelos.dart';
import 'package:bichu/telas/casca_com_abas.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';
import 'imagem_do_profissional_test.dart' show imagensDeRedeEm, urlPedidaPor;

const String _foto = 'https://midia.bichu.app/people/card/0a1b2c3d4e5f6789.jpeg';

Future<http.Response> _semRede(http.Request _) async =>
    problema('not-found', 404);

Usuario _comFoto(Usuario u, String foto) => Usuario(
      id: u.id,
      email: u.email,
      emailVerificado: u.emailVerificado,
      canalConfirmado: u.canalConfirmado,
      emailEntregavel: u.emailEntregavel,
      emailPendente: u.emailPendente,
      pendencias: u.pendencias,
      podeAbrirCaso: u.podeAbrirCaso,
      regiaoDeReferencia: u.regiaoDeReferencia,
      nome: u.nome,
      apelido: u.apelido,
      perfilPublicoLigado: u.perfilPublicoLigado,
      fotoUrl: foto,
    );

void main() {
  for (final secao in <String>['Mural', 'Loja', 'Pets']) {
    testWidgets(
      'a foto que entra na sessao com $secao aberto aparece no topo de $secao',
      (tester) async {
        await abrirOApp(
          tester,
          rede: _semRede,
          deposito: depositoLogado(nome: 'Marina'),
        );
        await abrirAAba(tester, secao);

        final circulo = find.byKey(AvatarDaConta.chaveDoCirculo);
        expect(circulo, findsOneWidget);
        expect(imagensDeRedeEm(circulo), isEmpty);

        final sessao = escopoDoApp(tester).sessao;
        await tester.runAsync(
          () => sessao.atualizarUsuario(_comFoto(sessao.usuario!, _foto)),
        );
        await tester.pumpAndSettle();

        final imagens = imagensDeRedeEm(find.byKey(AvatarDaConta.chaveDoCirculo));
        expect(
          imagens,
          hasLength(1),
          reason: 'REPROVA: a sessao ganhou foto e o topo de $secao continuou '
              'com a inicial. A barra desta secao nao ouvia a sessao.',
        );
        expect(urlPedidaPor(imagens.single), _foto);
      },
    );
  }
}
