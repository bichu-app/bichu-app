import 'dart:io';
import 'dart:typed_data';

import 'package:bichu/api/cache_de_imagens.dart';
import 'package:flutter_test/flutter_test.dart';

/// A BANCADA DO CACHE DE IMAGEM EM DISCO (BICHUS-296).
///
/// ## CADA CASO TEM A PROPRIA PASTA, e isso nao e zelo
///
/// [_bancada] cria uma pasta nova por caso e a apaga no `tearDown`. Sem isso o
/// caso do teto despejaria os arquivos que o caso de leitura acabou de gravar,
/// e o segundo reprovaria por causa do primeiro -- um defeito do teste que se
/// parece exatamente com um defeito do cache, e que se cacaria no lugar errado.
///
/// `createTempSync` e nao `createTemp`: nos casos de widget o tempo e falso e
/// um `Future` de I/O real nunca completa. Aqui nao haveria problema, mas as
/// duas bancadas usam a mesma forma de proposito.
///
/// ## DESLIGAR PARA VER REPROVAR
///
/// Os casos DESTE arquivo medem a peca de baixo, e nao a tela. Para ve-los
/// reprovar, troque o corpo de `CacheDeImagensNoAparelho.gravar` por
/// `return false;`.
///
/// Os dois interruptores da TELA -- o do cache e o da regra de privacidade --,
/// com o que cada um reprova medido, estao no cabecalho de
/// `test/telas/cache_de_imagens_na_tela_test.dart`.
///
/// ## O TOTAL EM MEMORIA E A MARCA BAIXA (12/12/2026)
///
/// Desde esta data o cache nao lista a pasta a cada gravacao: ele mantem o
/// total em memoria e so despeja acima do teto, descendo ate 80% dele. Os
/// casos do grupo `o TOTAL em memoria` comparam DOIS numeros de origem
/// diferente: `bytesEmDisco()`, que e a conta do cache, e `bytesDeVerdade()`,
/// que e este arquivo listando a pasta por conta propria. Um caso que so
/// lesse o primeiro mediria a conta contra ela mesma.
///
/// Esses casos carimbam o ultimo uso A MAO (`usadoEm`) em vez de dormir 1,1 s
/// entre gravacoes: a ordem fica exata e o grupo roda em milissegundos. Os
/// dois casos antigos do teto continuam dormindo de proposito, porque sao
/// eles que provam que a LEITURA avanca o carimbo no disco de verdade.
///
/// Interruptores medidos em 12/12/2026, cada um sozinho, em
/// `lib/api/cache_de_imagens.dart`, com os casos que reprovam por nome:
///
/// - tirar o `- substituido` da conta de `gravar` reprova DOIS: `o total
///   acompanha o disco ao gravar, SUBSTITUIR e despejar` e `gravacoes
///   SIMULTANEAS da MESMA chave contam uma vez`;
/// - trocar `marcaDeDespejo` por `tetoDeBytes` no laco de `_despejar` reprova
///   TRES: `o despejo so roda ACIMA do teto, e desce ate a marca baixa`, `a
///   ordem do despejo e a do ULTIMO USO, e nao a da gravacao` e `o despejo
///   MEDE o disco de novo, e a conta volta a bater`;
/// - tirar o `if (achado.caminho == poupar) continue;` reprova UM: `o arquivo
///   recem-gravado nunca e o despejado`;
/// - trocar `_total ??=` por `_total =` em `_totalConhecido`, que e voltar a
///   varrer a cada gravacao, reprova DOIS: `o total NAO e medido de novo a
///   cada gravacao` e `o despejo MEDE o disco de novo, e a conta volta a
///   bater`;
/// - trocar `_fila.then((_) => tarefa())` por `tarefa()` em `_emFila`, que e
///   tirar a fila, reprova TRES: `gravacoes SIMULTANEAS nao corrompem o
///   total`, `gravacoes SIMULTANEAS da MESMA chave contam uma vez` e `uma
///   rajada que atravessa o teto termina dentro dele`.
void main() {
  late Directory pasta;
  late CacheDeImagensNoAparelho cache;

  /// Monta uma pasta nova e um cache apontado para ela.
  void bancada({int teto = CacheDeImagensNoAparelho.tetoPadraoDeBytes}) {
    pasta = Directory.systemTemp.createTempSync('bichu-cache-imagens');
    addTearDown(() {
      if (pasta.existsSync()) pasta.deleteSync(recursive: true);
    });
    cache = CacheDeImagensNoAparelho(
      pasta: () async => pasta,
      tetoDeBytes: teto,
    );
  }

  Uint8List bytes(int quantos, [int valor = 7]) =>
      Uint8List.fromList(List<int>.filled(quantos, valor));

  ChaveDeImagem chaveDe(Object nome) =>
      ChaveDeImagem.publica('https://m.bichu.app/p/$nome/card.webp')!;

  File arquivoDe(ChaveDeImagem chave) =>
      File('${pasta.path}/imagens-bichu/${chave.caminhoRelativo}');

  /// O que o DISCO tem, contado por este arquivo e nao pelo cache.
  int bytesDeVerdade() => pasta
      .listSync(recursive: true)
      .whereType<File>()
      .where((f) => !f.path.endsWith('.parcial'))
      .fold<int>(0, (soma, f) => soma + f.lengthSync());

  /// Carimba o ultimo uso a mao, em segundos inteiros a partir de uma data
  /// passada: qualquer gravacao feita agora fica mais nova que todas.
  void usadoEm(ChaveDeImagem chave, int segundo) => arquivoDe(chave)
      .setLastModifiedSync(DateTime(2026).add(Duration(seconds: segundo)));

  group('a chave e o CAMINHO da URL, e nunca a URL inteira', () {
    // O ACHADO QUE DECIDE O DESENHO, medido no servidor e nao suposto: a foto
    // da conversa sai de `ObjectStorage.getSignedReadUrl` com `X-Amz-Date`,
    // `X-Amz-Expires`, `X-Amz-Credential` e `X-Amz-Signature` na consulta, e a
    // assinatura MUDA a cada leitura (validade de 600 s,
    // `messaging/domain/leitura-da-foto.ts`). As derivadas publicas nao tem
    // consulta nenhuma (`${MEDIA_PUBLIC_BASE_URL}/${chave}` em `src/bin/api.ts`).
    //
    // Com a URL na chave, o cache acertaria nas publicas e **nunca** nas
    // assinadas -- cada leitura gravaria o mesmo objeto com nome novo e o teto
    // despejaria as imagens boas para guardar copias de uma so.
    test('duas assinaturas da MESMA imagem dao a mesma chave', () {
      final a = ChaveDeImagem.publica(
        'https://m.bichu.app/p/9f3a/card.webp'
        '?X-Amz-Date=20261027T120000Z&X-Amz-Expires=600&X-Amz-Signature=aaaa',
      );
      final b = ChaveDeImagem.publica(
        'https://m.bichu.app/p/9f3a/card.webp'
        '?X-Amz-Date=20261027T121000Z&X-Amz-Expires=600&X-Amz-Signature=bbbb',
      );

      expect(
        a!.caminhoRelativo,
        b!.caminhoRelativo,
        reason: 'REPROVA: a assinatura entrou na chave. A URL da foto da '
            'conversa e assinada e vence em 600 s: com ela na chave o cache '
            'nunca acerta, grava uma copia por leitura e o teto despeja as '
            'imagens boas para guardar varias copias da mesma.',
      );
    });

    test('objetos DIFERENTES nao dividem arquivo', () {
      final a = ChaveDeImagem.publica('https://m.bichu.app/p/9f3a/card.webp')!;
      final b = ChaveDeImagem.publica('https://m.bichu.app/p/7c11/card.webp')!;

      expect(a.caminhoRelativo, isNot(b.caminhoRelativo));
    });

    test('URL sem caminho util nao vira chave, e devolve NULO', () {
      // Nulo significa "nao cacheie". Inventar identidade a partir de uma URL
      // que nao se entende e o jeito conhecido de duas imagens dividirem um
      // arquivo.
      expect(ChaveDeImagem.publica(''), isNull);
      expect(ChaveDeImagem.publica('https://m.bichu.app'), isNull);
      expect(ChaveDeImagem.publica('https://m.bichu.app/'), isNull);
    });
  });

  group('o escopo de privacidade esta na chave', () {
    test('a mesma imagem como PUBLICA e como DE PESSOA nao divide arquivo', () {
      const url = 'https://m.bichu.app/u/4b2e/thumb.webp';
      final publica = ChaveDeImagem.publica(url)!;
      final dela = ChaveDeImagem.dePessoa(url, apelido: 'marina')!;

      expect(
        publica.caminhoRelativo,
        isNot(dela.caminhoRelativo),
        reason: 'REPROVA: o escopo nao entrou no resumo. Com o mesmo nome de '
            'arquivo, `esquecerPessoa` apagaria a copia que a superficie '
            'publica esta usando -- ou, se a publica gravasse primeiro, NAO '
            'apagaria a foto da pessoa, e a Emenda 3 do ADR-0010 ficaria '
            'valendo so na tela.',
      );
    });

    test('duas pessoas nao dividem pasta', () {
      const url = 'https://m.bichu.app/u/4b2e/thumb.webp';
      final uma = ChaveDeImagem.dePessoa(url, apelido: 'marina')!;
      final outra = ChaveDeImagem.dePessoa(url, apelido: 'joana')!;

      expect(uma.caminhoRelativo, isNot(outra.caminhoRelativo));
      expect(uma.caminhoRelativo, startsWith('pessoa/'));
    });

    test('o APELIDO nao aparece em claro no caminho do arquivo', () {
      // A pasta de cache do aplicativo e legivel por quem tem o aparelho na
      // mao. Pastas com os apelidos seriam a lista de com quem a pessoa tem
      // conexao -- o que o ADR-0025 decisao 2 proibe o produto de ter em forma
      // nenhuma.
      final chave = ChaveDeImagem.dePessoa(
        'https://m.bichu.app/u/4b2e/thumb.webp',
        apelido: 'marina',
      )!;

      expect(
        chave.caminhoRelativo.contains('marina'),
        isFalse,
        reason: 'REPROVA: o apelido virou nome de pasta. Listar a pasta de '
            'cache devolveria a lista de conexoes da pessoa.',
      );
    });

    test('foto de pessoa SEM apelido nao cacheia', () {
      // `Conversation.participants[].handle` e `PublicationAuthor.handle` sao
      // anulaveis no contrato. Sem apelido nao ha a quem apagar depois, e uma
      // foto de pessoa sem dono no disco e exatamente o furo que a Emenda 3
      // fecha. Nulo manda desenhar pela rede, como antes desta frente.
      const url = 'https://m.bichu.app/u/4b2e/thumb.webp';
      expect(ChaveDeImagem.dePessoa(url, apelido: null), isNull);
      expect(ChaveDeImagem.dePessoa(url, apelido: ''), isNull);
      expect(ChaveDeImagem.dePessoa(url, apelido: '   '), isNull);
    });
  });

  group('gravar e ler', () {
    test('o que foi gravado volta igual', () async {
      bancada();
      final chave = ChaveDeImagem.publica('https://m.bichu.app/p/9f3a/card.webp')!;
      final conteudo = bytes(128);

      expect(await cache.gravar(chave, conteudo), isTrue);
      expect(await cache.ler(chave), conteudo);
    });

    test('chave sem nada gravado devolve NULO, e nao lanca', () async {
      bancada();
      final chave = ChaveDeImagem.publica('https://m.bichu.app/p/0000/card.webp')!;

      expect(await cache.ler(chave), isNull);
    });

    test('nao sobra `.parcial` depois de gravar', () async {
      // A escrita e em `.parcial` + `rename` para que um aplicativo morto no
      // meio nao deixe um arquivo truncado com o nome definitivo -- que a
      // leitura seguinte entregaria como imagem inteira.
      bancada();
      final chave = ChaveDeImagem.publica('https://m.bichu.app/p/9f3a/card.webp')!;
      await cache.gravar(chave, bytes(64));

      final parciais = pasta
          .listSync(recursive: true)
          .whereType<File>()
          .where((f) => f.path.endsWith('.parcial'))
          .toList();

      expect(parciais, isEmpty);
    });
  });

  group('`processing` NAO entra no cache como definitiva', () {
    // O contrato tem `status: processing -> ready | rejected`, e a transicao
    // nunca volta. Em `processing` o objeto no armazenamento ainda nao e a
    // derivada definitiva: o trabalhador de higiene vai **substitui-lo** (em
    // `processing` o original carrega o EXIF do celular, ADR-0010 item 4).
    // Gravar ali congelaria no aparelho a versao que o servidor esta trocando.
    test('`gravar` RECUSA imagem que nao esta pronta', () async {
      bancada();
      final chave = ChaveDeImagem.publica(
        'https://m.bichu.app/p/9f3a/card.webp',
        pronta: false,
      )!;

      expect(
        await cache.gravar(chave, bytes(128)),
        isFalse,
        reason: 'REPROVA: uma imagem em `processing` foi gravada como '
            'definitiva. O servidor ainda vai substituir aquele objeto, e o '
            'cache passaria a servir para sempre a versao que o produto '
            'decidiu descartar.',
      );
      expect(await cache.ler(chave), isNull);
      expect(await cache.bytesEmDisco(), 0);
    });

    test('a recusa mora no CACHE, e nao na boa vontade de quem chama', () {
      // Se a decisao estivesse no chamador, ela valeria ate o decimo primeiro
      // chamador. Este caso existe para que mover a guarda para fora reprove
      // aqui, e nao numa tela qualquer meses depois.
      final naoPronta = ChaveDeImagem.publica(
        'https://m.bichu.app/p/9f3a/card.webp',
        pronta: false,
      )!;
      final pronta = ChaveDeImagem.publica(
        'https://m.bichu.app/p/9f3a/card.webp',
      )!;

      expect(naoPronta.pronta, isFalse);
      expect(pronta.pronta, isTrue);
      expect(
        naoPronta,
        isNot(pronta),
        reason: 'REPROVA: `pronta` saiu da identidade da chave. Com ela fora, '
            'a entrada gravada quando a foto ficou pronta e a recusada de '
            'antes seriam a mesma, e a ordem das duas decidiria o resultado.',
      );
    });
  });

  group('o TETO de disco e o despejo', () {
    test('nada passa do teto depois de gravar', () async {
      bancada(teto: 400);
      for (var i = 0; i < 10; i++) {
        final chave = ChaveDeImagem.publica('https://m.bichu.app/p/$i/card.webp')!;
        await cache.gravar(chave, bytes(100));
        // O carimbo de `lastModified` tem resolucao de segundo em varios
        // sistemas de arquivos. Sem este passo as dez gravacoes teriam o MESMO
        // carimbo, a ordenacao do despejo seria arbitraria e o caso do LRU
        // abaixo passaria ou reprovaria por sorte.
        await Future<void>.delayed(const Duration(milliseconds: 1100));
      }

      final total = await cache.bytesEmDisco();
      expect(
        total,
        lessThanOrEqualTo(400),
        reason: 'REPROVA: o cache passou do teto ($total bytes contra 400). '
            'Cache sem teto cresce sem limite no aparelho de quem nao pediu '
            'nada.',
      );
    }, timeout: const Timeout(Duration(minutes: 2)));

    test('o despejo tira o MENOS USADO, e nao o mais antigo gravado', () async {
      // LRU e nao FIFO: a leitura toca o carimbo. Sem isso, o retrato que a
      // pessoa ve todo dia sairia na frente de uma faixa aberta uma vez.
      bancada(teto: 250);
      final primeira = ChaveDeImagem.publica('https://m.bichu.app/p/1/card.webp')!;
      final segunda = ChaveDeImagem.publica('https://m.bichu.app/p/2/card.webp')!;

      await cache.gravar(primeira, bytes(100));
      await Future<void>.delayed(const Duration(milliseconds: 1100));
      await cache.gravar(segunda, bytes(100));
      await Future<void>.delayed(const Duration(milliseconds: 1100));

      // Usar a PRIMEIRA agora a torna a mais recentemente usada.
      expect(await cache.ler(primeira), isNotNull);
      await Future<void>.delayed(const Duration(milliseconds: 1100));

      // A terceira estoura o teto e forca o despejo.
      final terceira = ChaveDeImagem.publica('https://m.bichu.app/p/3/card.webp')!;
      await cache.gravar(terceira, bytes(100));

      expect(
        await cache.ler(primeira),
        isNotNull,
        reason: 'REPROVA: o despejo tirou a imagem que acabou de ser LIDA. '
            'A politica e LRU -- a leitura toca `lastModified` --, e sem isso '
            'ela degrada para FIFO: a foto que a pessoa abre todo dia sai na '
            'frente de uma faixa aberta uma vez.',
      );
      expect(await cache.ler(segunda), isNull);
    }, timeout: const Timeout(Duration(minutes: 2)));

    test('arquivo maior que o teto inteiro e RECUSADO', () async {
      // Gravar o que obriga a apagar tudo o mais e um cache que serve uma
      // imagem so.
      bancada(teto: 100);
      final chave = ChaveDeImagem.publica('https://m.bichu.app/p/9f3a/card.webp')!;

      expect(await cache.gravar(chave, bytes(200)), isFalse);
      expect(await cache.bytesEmDisco(), 0);
    });
  });

  group('o TOTAL em memoria', () {
    test('o total acompanha o disco ao gravar, SUBSTITUIR e despejar', () async {
      bancada(teto: 1000);
      final a = chaveDe('a');
      final b = chaveDe('b');

      await cache.gravar(a, bytes(100));
      await cache.gravar(b, bytes(60));
      expect(await cache.bytesEmDisco(), 160);
      expect(bytesDeVerdade(), 160);

      // SUBSTITUIR, para menor e depois para maior.
      await cache.gravar(a, bytes(40));
      expect(
        await cache.bytesEmDisco(),
        100,
        reason: 'REPROVA: gravar de novo a MESMA chave contou em dobro. O '
            'disco tem um arquivo so com aquele nome; uma conta que soma as '
            'duas gravacoes enche sozinha e despeja imagem boa para abrir '
            'espaco que nunca foi ocupado.',
      );
      expect(bytesDeVerdade(), 100);
      await cache.gravar(a, bytes(300));
      expect(await cache.bytesEmDisco(), 360);
      expect(bytesDeVerdade(), 360);

      // DESPEJAR: 360 + 400 + 300 = 1060 passa do teto; sai `a`, o de uso
      // mais antigo, e 760 ja cabe na marca de 800.
      usadoEm(a, 1);
      usadoEm(b, 2);
      final c = chaveDe('c');
      await cache.gravar(c, bytes(400));
      usadoEm(c, 3);
      await cache.gravar(chaveDe('d'), bytes(300));

      expect(arquivoDe(a).existsSync(), isFalse);
      expect(
        await cache.bytesEmDisco(),
        bytesDeVerdade(),
        reason: 'REPROVA: depois do despejo a conta em memoria e o disco '
            'discordam. O que o despejo apaga tem de sair do total.',
      );
      expect(bytesDeVerdade(), 760);
    });

    test('o total NAO e medido de novo a cada gravacao', () async {
      // O defeito que esta frente tira: uma listagem recursiva da pasta, mais
      // uma consulta por arquivo, a CADA imagem gravada. O intruso posto por
      // fora e a sonda: quem listar a pasta de novo o enxerga.
      bancada(teto: 1000);
      await cache.gravar(chaveDe(1), bytes(100));
      File('${pasta.path}/imagens-bichu/publica/intruso')
          .writeAsBytesSync(bytes(50));
      await cache.gravar(chaveDe(2), bytes(100));

      expect(
        bytesDeVerdade(),
        250,
        reason: 'O CONTROLE POSITIVO: sem o intruso no disco, o 200 abaixo '
            'nao distinguiria conta em memoria de pasta listada de novo.',
      );
      expect(
        await cache.bytesEmDisco(),
        200,
        reason: 'REPROVA: a segunda gravacao enxergou um arquivo que so uma '
            'nova varredura da pasta acharia. Varrer a cada gravacao e o '
            'custo que travava a thread de UI com o cache cheio.',
      );
    });

    test('o despejo MEDE o disco de novo, e a conta volta a bater', () async {
      // O outro lado do caso acima: a conta em memoria pode se afastar do
      // disco (o sistema limpa a pasta de cache quando quer), e o despejo e
      // onde ela se acerta.
      bancada(teto: 1000);
      final primeira = chaveDe(1);
      await cache.gravar(primeira, bytes(400));
      usadoEm(primeira, 1);
      final intruso = File('${pasta.path}/imagens-bichu/publica/intruso')
        ..writeAsBytesSync(bytes(300));
      intruso.setLastModifiedSync(DateTime(2026).add(const Duration(seconds: 2)));
      final segunda = chaveDe(2);
      await cache.gravar(segunda, bytes(400));
      usadoEm(segunda, 3);

      // Na conta: 800 + 300 = 1100, acima do teto. No disco: 1400.
      await cache.gravar(chaveDe(3), bytes(300));

      expect(await cache.bytesEmDisco(), bytesDeVerdade());
      expect(bytesDeVerdade(), lessThanOrEqualTo(cache.marcaDeDespejo));
    });

    test('a primeira varredura conta o que JA estava no disco', () async {
      // O processo novo: o total nao sobrevive ao aplicativo fechado, o disco
      // sim. E `.parcial` que sobrou de uma escrita interrompida nao e imagem.
      bancada(teto: 1000);
      await cache.gravar(chaveDe(1), bytes(100));
      await cache.gravar(chaveDe(2), bytes(60));
      File('${arquivoDe(chaveDe(3)).path}.parcial').writeAsBytesSync(bytes(77));

      final outroProcesso = CacheDeImagensNoAparelho(
        pasta: () async => pasta,
        tetoDeBytes: 1000,
      );

      expect(await outroProcesso.bytesEmDisco(), 160);
      // 160 + 500 + 400 = 1060 (o `.parcial` de 77 nao conta): sem a
      // varredura, o cache novo partiria de zero e deixaria o disco passar do
      // teto sem despejar.
      await outroProcesso.gravar(chaveDe(4), bytes(500));
      await outroProcesso.gravar(chaveDe(5), bytes(400));
      expect(bytesDeVerdade(), lessThanOrEqualTo(1000));
      expect(await outroProcesso.bytesEmDisco(), bytesDeVerdade());
    });

    test('gravacoes SIMULTANEAS nao corrompem o total', () async {
      bancada(teto: 1000);

      final resultados = await Future.wait(<Future<bool>>[
        for (var i = 0; i < 8; i++) cache.gravar(chaveDe(i), bytes(50)),
      ]);

      expect(resultados, everyElement(isTrue));
      expect(
        await cache.bytesEmDisco(),
        400,
        reason: 'REPROVA: oito gravacoes disparadas juntas perderam soma. '
            'Cada uma leu o total antes de a outra escrever o dela.',
      );
      expect(bytesDeVerdade(), 400);
    });

    test('gravacoes SIMULTANEAS da MESMA chave contam uma vez', () async {
      // Caso real, e nao de bancada: a mesma foto em duas larguras na mesma
      // tela dispara duas cargas, e as duas gravam a mesma chave.
      bancada(teto: 1000);
      final mesma = chaveDe('mesma');

      final resultados = await Future.wait(<Future<bool>>[
        cache.gravar(mesma, bytes(70)),
        cache.gravar(mesma, bytes(70)),
        cache.gravar(mesma, bytes(70)),
      ]);

      expect(resultados, everyElement(isTrue));
      expect(await cache.bytesEmDisco(), 70);
      expect(bytesDeVerdade(), 70);
      expect(await cache.ler(mesma), bytes(70));
    });

    test('uma rajada que atravessa o teto termina dentro dele', () async {
      // Trinta gravacoes juntas, varios despejos no caminho. Se dois despejos
      // corressem ao mesmo tempo, cada um descontaria os arquivos que o outro
      // apagou e a conta terminaria abaixo do disco.
      bancada(teto: 1000);

      await Future.wait(<Future<bool>>[
        for (var i = 0; i < 30; i++) cache.gravar(chaveDe(i), bytes(100)),
      ]);

      expect(bytesDeVerdade(), lessThanOrEqualTo(1000));
      expect(bytesDeVerdade(), greaterThanOrEqualTo(cache.marcaDeDespejo));
      expect(await cache.bytesEmDisco(), bytesDeVerdade());
    });

    test('`esquecerPessoa` nao deixa a conta acima do disco', () async {
      bancada(teto: 1000);
      final dela = ChaveDeImagem.dePessoa(
        'https://m.bichu.app/u/4b2e/thumb.webp',
        apelido: 'marina',
      )!;
      await cache.gravar(dela, bytes(300));
      await cache.gravar(chaveDe(1), bytes(64));
      expect(await cache.bytesEmDisco(), 364);

      await cache.esquecerPessoa('marina');

      expect(bytesDeVerdade(), 64);
      expect(await cache.bytesEmDisco(), 64);
    });

    test('pasta apagada por fora: `ler` devolve NULO e `gravar` recria', () async {
      // A pasta de cache e do sistema, que a limpa quando falta espaco.
      bancada();
      final chave = chaveDe(1);
      await cache.gravar(chave, bytes(64));
      Directory('${pasta.path}/imagens-bichu').deleteSync(recursive: true);

      expect(await cache.ler(chave), isNull);
      expect(await cache.gravar(chave, bytes(64)), isTrue);
      expect(await cache.ler(chave), bytes(64));
    });
  });

  group('a MARCA BAIXA do despejo', () {
    test('o despejo so roda ACIMA do teto, e desce ate a marca baixa', () async {
      bancada(teto: 1000);
      expect(cache.marcaDeDespejo, 800);
      final chaves = <ChaveDeImagem>[for (var i = 0; i < 13; i++) chaveDe(i)];

      for (var i = 0; i < 10; i++) {
        await cache.gravar(chaves[i], bytes(100));
        usadoEm(chaves[i], i);
      }
      expect(
        chaves.take(10).every((c) => arquivoDe(c).existsSync()),
        isTrue,
        reason: 'REPROVA: saiu imagem com o cache NO teto, e nao acima dele. '
            'Mil bytes num teto de mil cabem.',
      );
      expect(await cache.bytesEmDisco(), 1000);

      // A decima primeira passa do teto: 1100. Saem as TRES de uso mais
      // antigo, e nao uma so, ate os 800 da marca.
      await cache.gravar(chaves[10], bytes(100));
      usadoEm(chaves[10], 10);

      expect(
        <bool>[for (final c in chaves.take(11)) arquivoDe(c).existsSync()],
        <bool>[false, false, false, true, true, true, true, true, true, true, true],
        reason: 'REPROVA: o despejo nao parou na marca baixa de 800 bytes. '
            'Parando no proprio teto ele deixa o cache encostado nele, e '
            'cada gravacao seguinte paga outro despejo, que e uma varredura '
            'inteira da pasta.',
      );
      expect(await cache.bytesEmDisco(), 800);
      expect(bytesDeVerdade(), 800);

      // A FOLGA: as duas gravacoes seguintes nao tiram ninguem.
      await cache.gravar(chaves[11], bytes(100));
      usadoEm(chaves[11], 11);
      await cache.gravar(chaves[12], bytes(100));

      expect(
        chaves.skip(3).every((c) => arquivoDe(c).existsSync()),
        isTrue,
        reason: 'REPROVA: uma gravacao logo depois do despejo despejou de '
            'novo. A marca baixa existe para abrir folga entre um despejo e '
            'o seguinte.',
      );
      expect(await cache.bytesEmDisco(), 1000);
    });

    test('a ordem do despejo e a do ULTIMO USO, e nao a da gravacao', () async {
      bancada(teto: 500);
      final chaves = <ChaveDeImagem>[for (var i = 0; i < 6; i++) chaveDe(i)];
      for (var i = 0; i < 5; i++) {
        await cache.gravar(chaves[i], bytes(100));
      }
      // Do uso mais antigo para o mais novo: 3, 0, 4, 1, 2.
      usadoEm(chaves[3], 1);
      usadoEm(chaves[0], 2);
      usadoEm(chaves[4], 3);
      usadoEm(chaves[1], 4);
      usadoEm(chaves[2], 5);

      // 600 passa de 500; a marca e 400, entao saem as DUAS de uso mais
      // antigo: a 3 e a 0.
      await cache.gravar(chaves[5], bytes(100));

      expect(
        <bool>[for (final c in chaves) arquivoDe(c).existsSync()],
        <bool>[false, true, true, false, true, true],
        reason: 'REPROVA: o despejo nao seguiu o carimbo de ultimo uso. A '
            'ordem cobrada e 3, 0, 4, 1, 2, que nao e a da gravacao nem a '
            'do nome do arquivo.',
      );
    });

    test('o arquivo recem-gravado nunca e o despejado', () async {
      // O recem-gravado (90) e maior que a marca (80). Sem poupa-lo, o laco
      // tiraria o antigo, continuaria acima da marca e apagaria o arquivo
      // sobre o qual `gravar` acabou de responder verdadeiro.
      bancada(teto: 100);
      final antigo = chaveDe('antigo');
      final novo = chaveDe('novo');
      await cache.gravar(antigo, bytes(50));
      usadoEm(antigo, 1);

      expect(await cache.gravar(novo, bytes(90)), isTrue);

      expect(await cache.ler(antigo), isNull);
      expect(
        await cache.ler(novo),
        isNotNull,
        reason: 'REPROVA: `gravar` devolveu verdadeiro e o despejo apagou o '
            'proprio arquivo gravado.',
      );
      expect(await cache.bytesEmDisco(), 90);
    });
  });

  group('APAGAR: a Emenda 3 do ADR-0010 valendo no DISCO', () {
    test('`esquecerPessoa` apaga as fotos DELA e nao as das outras', () async {
      bancada();
      final dela = ChaveDeImagem.dePessoa(
        'https://m.bichu.app/u/4b2e/thumb.webp',
        apelido: 'marina',
      )!;
      final deOutra = ChaveDeImagem.dePessoa(
        'https://m.bichu.app/u/8a01/thumb.webp',
        apelido: 'joana',
      )!;
      final publica = ChaveDeImagem.publica('https://m.bichu.app/p/9f3a/card.webp')!;
      await cache.gravar(dela, bytes(64));
      await cache.gravar(deOutra, bytes(64));
      await cache.gravar(publica, bytes(64));

      await cache.esquecerPessoa('marina');

      expect(
        await cache.ler(dela),
        isNull,
        reason: 'REPROVA: a foto da pessoa continua no disco depois de a '
            'conexao ser desfeita. A Emenda 3 do ADR-0010 diz que a foto sai '
            'so entre conexoes aceitas -- um arquivo que sobrevive a perda da '
            'permissao transforma essa decisao do cliente em regra de '
            'interface, verdadeira so enquanto a tela nao pintar.',
      );
      expect(
        await cache.ler(deOutra),
        isNotNull,
        reason: 'REPROVA: desfazer UMA conexao apagou a foto de OUTRA pessoa. '
            'O escopo da chave e por pessoa, e nao "todas as pessoas".',
      );
      expect(
        await cache.ler(publica),
        isNotNull,
        reason: 'REPROVA: desfazer conexao apagou imagem PUBLICA. Cartaz de '
            'pet perdido e capa de encontro nao sao de ninguem.',
      );
    });

    test('`esquecerTodasAsPessoas` apaga pessoa e PRESERVA publica', () async {
      // E a entrada de `limpezasAoSair`. So a pasta das pessoas: foto de pet
      // perdido nao vaza de uma conta para a proxima que entrar no aparelho, e
      // apaga-la jogaria fora exatamente o que o cliente pediu -- abertura
      // rapida -- sem fechar risco nenhum.
      bancada();
      final dela = ChaveDeImagem.dePessoa(
        'https://m.bichu.app/u/4b2e/thumb.webp',
        apelido: 'marina',
      )!;
      final deOutra = ChaveDeImagem.dePessoa(
        'https://m.bichu.app/u/8a01/thumb.webp',
        apelido: 'joana',
      )!;
      final publica = ChaveDeImagem.publica('https://m.bichu.app/p/9f3a/card.webp')!;
      await cache.gravar(dela, bytes(64));
      await cache.gravar(deOutra, bytes(64));
      await cache.gravar(publica, bytes(64));

      await cache.esquecerTodasAsPessoas();

      expect(
        await cache.ler(dela),
        isNull,
        reason: 'REPROVA: a foto de uma conexao de quem SAIU da conta continua '
            'no disco. O aparelho compartilhado e caso real no publico deste '
            'produto: a proxima pessoa que entrar neste telefone teria o rosto '
            'das conexoes da anterior guardado pelo aplicativo.',
      );
      expect(await cache.ler(deOutra), isNull);
      expect(await cache.ler(publica), isNotNull);
    });

    test('esquecer pessoa sem nada em cache nao lanca', () async {
      bancada();
      await expectLater(cache.esquecerPessoa('ninguem'), completes);
      await expectLater(cache.esquecerTodasAsPessoas(), completes);
    });
  });
}
