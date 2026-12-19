// A identidade visual nas telas que o cliente apontou (17/10/2026).
//
// ===========================================================================
// ERAM DUAS TELAS, E DESDE 16/12/2026 E UMA
// ===========================================================================
//
// A segunda era *"a pagina de digitar o codigo do pet"*, e ela nao existe mais:
// a decisao do cliente deste dia tirou o campo de 16 simbolos do app, porque a
// plaquinha virou NFC e nao ha codigo para ninguem digitar. Os tres casos
// daquele grupo mediam a plaquinha DESENHADA naquela tela -- a forma do §1 do
// design system, o objeto que a pessoa segurava enquanto copiava o que esta
// impresso nele.
//
// **O que o cliente pediu em 17/10 continua entregue onde a tela existe**: a
// pagina do perfil para entrar. O grupo da digitacao foi recolhido, com o que
// ele media escrito no lugar dele, e nao apagado em silencio.
//
// O PEDIDO, nas palavras dele:
//   "Coloque a imagem da identidade visual na pagina do perfil para entrar e
//    deixar o aplicativo mais bonito."
//   "Na pagina de digitar o codigo do pet, coloque uma imagem para deixar a
//    pagina mais bonita e se conectar mais com o usuario."
//
// AS TRES COISAS QUE ESTAS ISCAS GUARDAM, e por que cada uma precisa de caso
// proprio:
//
// 1. **A imagem e a marca que o repositorio JA TEM, desenhada em vetor.** Os
//    casos procuram `MarcaLockup` e `MarcaSimbolo`, que saem de
//    `design/marca/vetor/` por `widgets/marca.dart`. Quem trocar um deles por
//    um `Image.asset` reprova aqui -- e e isso que esta isca existe para
//    pegar, porque asset e peso fixo no binario e porque arte nova neste
//    projeto passa por desenho antes do codigo.
//
//    **NO `Perfil` DESLOGADO ISSO MUDOU EM 19/12/2026**, com desenho aprovado
//    antes do codigo: o cliente escolheu a foto da plaquinha no lugar do
//    logotipo. A peca e um asset que o app ja embarcava, entao o caso agora
//    cobra ESSE asset e a ausencia do lockup chapado.
//
// 2. **As duas sao DECORATIVAS, e o leitor de tela nao as anuncia.** O caso le
//    a arvore de SEMANTICA, e nao a arvore de widgets: `ExcludeSemantics` e
//    uma linha facil de apagar numa refatoracao, e sem ela quem usa TalkBack
//    passa a ouvir "Bichu" antes do unico conteudo que a tela tem.
//
// 3. **A plaquinha some com o teclado aberto.** Esta e a que mais importa das
//    tres, e a que um olho humano nao pega relendo o diff: a tela do codigo e
//    uma tela em que a pessoa DIGITA, e decoracao que empurra o campo para
//    debaixo do teclado troca "mais bonita" por "inutilizavel". O caso abre o
//    teclado do jeito que o Flutter deixa um teste abrir -- cravando
//    `viewInsets.bottom` -- e exige que a plaquinha saia da arvore.
//
// O QUE ESTES CASOS NAO MEDEM, escrito para ninguem contar com o contrario:
// eles nao olham pixel. Que o simbolo PINTOU com a tinta certa nos dois temas
// e trabalho de `test/marca/logotipo_em_vetor_test.dart`, que rasteriza e
// conta pixel; duplicar aquilo aqui seria uma segunda fonte da verdade para a
// mesma pergunta.

import 'package:bichu/widgets/marca.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'ajuda_de_tela.dart';

Future<http.Response> _semServidor(http.Request _) async =>
    http.Response('', 404);

/// O que o leitor de tela anunciaria como "Bichu".
///
/// `bySemanticsLabel` olha a arvore de SEMANTICA e nao a de widgets, e e essa
/// a pergunta: nao se a palavra foi pintada, se ela e ANUNCIADA. Um
/// `Semantics(label: 'Bichu')` sem texto nenhum na tela e exatamente o caso
/// que uma varredura por `Text` deixaria passar -- e e a forma do rotulo
/// padrao dos dois widgets da marca.
final Finder _anunciaAMarca = find.bySemanticsLabel('Bichu');

void main() {
  group('Perfil deslogado: a marca abre a porta de entrada', () {
    testWidgets('a plaquinha da marca esta no palco (19/12/2026)',
        (tester) async {
      await abrirOApp(tester, rede: _semServidor);
      // A PORTA MUDOU DE LUGAR EM 19/10: `Perfil` saiu da barra de baixo e
      // a porta da tela da conta virou a foto da barra de topo. O destino nao
      // mudou, e e isso que estes casos continuam provando.
      await irParaAConta(tester);

      // O LOGOTIPO EM VETOR SAIU EM 19/12/2026, por decisao do cliente. O
      // pedido daquele dia: *"esta com o logo simples, nao esta centralizado,
      // nao tem nenhuma imagem mais bonita?"*. Entre tres propostas retratadas
      // ele escolheu a C, a da "tagzinha": a barra carmim desce e vira um
      // palco com a FOTO DA PLAQUINHA, a peca de verdade.
      //
      // O motivo antigo para proibir `Image` aqui era peso no APK. Ele nao
      // vale para esta peca: e a MESMA que o app ja embarca para o
      // acompanhamento do pedido (`plaquinha-da-coleira.webp`), entao o APK
      // nao cresce um byte. O que este caso passa a guardar e que a imagem e
      // ESSA, e nao outra que entraria com peso novo.
      expect(
        find.byWidgetPredicate(
          (w) =>
              w is Image &&
              w.image is AssetImage &&
              (w.image as AssetImage).assetName ==
                  'assets/ilustracoes/plaquinha-da-coleira.webp',
        ),
        findsOne,
        reason: 'REPROVA: o `Perfil` deslogado perdeu a foto da plaquinha. Ela '
            'e o que o cliente aprovou em 19/12/2026 (proposta C).',
      );
      expect(
        find.byType(MarcaLockup),
        findsNothing,
        reason: 'REPROVA: o logotipo chapado voltou ao `Perfil` deslogado. Ele '
            'saiu em 19/12/2026, quando o cliente escolheu a plaquinha.',
      );

    });

    testWidgets('a marca e DECORATIVA: o leitor de tela nao a anuncia',
        (tester) async {
      final semantica = tester.ensureSemantics();
      await abrirOApp(tester, rede: _semServidor);
      // A PORTA MUDOU DE LUGAR EM 19/10: `Perfil` saiu da barra de baixo e
      // a porta da tela da conta virou a foto da barra de topo. O destino nao
      // mudou, e e isso que estes casos continuam provando.
      await irParaAConta(tester);

      expect(
        _anunciaAMarca,
        findsNothing,
        reason: 'REPROVA: o leitor de tela anuncia "Bichu" no `Perfil` '
            'deslogado. A imagem ali nao carrega informacao -- a barra de topo '
            'ja disse `Perfil` e os tres controles dizem o que fazem --, entao '
            'ela e decorativa pelo criterio do WCAG 1.1.1 e precisa ficar '
            'dentro de `ExcludeSemantics`. Anuncia-la so adia o unico conteudo '
            'da tela para quem usa TalkBack.',
      );

      semantica.dispose();
    });

    testWidgets('a marca nao empurrou os tres controles para fora',
        (tester) async {
      await abrirOApp(tester, rede: _semServidor);
      // A PORTA MUDOU DE LUGAR EM 19/10: `Perfil` saiu da barra de baixo e
      // a porta da tela da conta virou a foto da barra de topo. O destino nao
      // mudou, e e isso que estes casos continuam provando.
      await irParaAConta(tester);

      // O caso positivo junto do decorativo: portao que so proibe some do CI
      // tao rapido quanto portao que so aprova.
      // **ERAM TRES CONTROLES ATE 16/12/2026, e sao dois.** `Escanear uma tag`
      // saiu do ramo DESLOGADO desta tela com o leitor de plaquinha: o leitor
      // que sobrou resolve convite de conexao e exige sessao dos dois lados.
      // Quem acha um animal na rua nao precisa mais de porta aqui -- encosta o
      // celular na plaquinha e cai no navegador, sem app e sem conta. A
      // AUSENCIA dela e medida em `criar_e_icone_na_barra_test.dart` e em
      // `casca_de_cinco_secoes_test.dart`; aqui o que se mede e que a marca
      // nao custou os controles que FICARAM.
      for (final rotulo in <String>[
        'Entrar',
        'Criar conta',
      ]) {
        expect(
          find.text(rotulo),
          findsOne,
          reason: 'REPROVA: `$rotulo` sumiu do `Perfil` deslogado depois que a '
              'marca entrou. A imagem e decoracao: ela nao pode custar um '
              'controle.',
        );
      }
    });
  });

  // =========================================================================
  // O GRUPO DA TELA DE DIGITAR O CODIGO FOI RECOLHIDO EM 16/12/2026
  // =========================================================================
  //
  // Ele tinha tres casos, e eles mediam a plaquinha DESENHADA (`Moldura` +
  // `MarcaSimbolo`) na tela do codigo:
  //
  //   1. com o teclado FECHADO a plaquinha estava la, desenhada em vetor e sem
  //      nenhum `Image` -- asset seria peso fixo no APK e pediria um segundo
  //      arquivo para o tema escuro;
  //   2. com o teclado ABERTO ela SAIA da arvore e o campo ficava. **Era a que
  //      mais importava das tres**, e a que um olho humano nao pega relendo o
  //      diff: decoracao que divide a altura util com o teclado empurra para
  //      fora da tela justamente o campo que a pessoa veio preencher;
  //   3. ela era DECORATIVA na arvore de SEMANTICA -- `ExcludeSemantics` --,
  //      para quem usa TalkBack nao ouvir "Bichu" antes do unico conteudo da
  //      tela.
  //
  // A tela saiu inteira: nao ha codigo para digitar, entao nao ha campo, nao
  // ha teclado nesta jornada e nao ha plaquinha desenhada por cima dele. **Os
  // casos nao foram reescritos sobre outra tela porque nao existe outra tela
  // com este desenho:** `MarcaSimbolo` so aparece em `widgets/marca.dart` e em
  // `rede/encontro_da_rede.dart`, e aquela nao e tela de digitacao.
  //
  // **A LICAO 2 NAO FICOU SEM GUARDA.** A regra geral -- controle nao fica
  // embaixo do teclado -- e medida para TODAS as telas com campo em
  // `faixa_do_teclado_reservada_test.dart`, que percorre a lista de rotas com
  // formulario. O que se perdeu foi o caso especifico desta tela, e ele se
  // perdeu com ela.

}
