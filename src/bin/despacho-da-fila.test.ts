import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const DO_WORKER = 'src/bin/worker.ts';
const DA_PORTA_DA_FILA = 'src/shared/ports/job-queue.ts';

function ler(caminho: string): string {
  try {
    return readFileSync(caminho, 'utf8');
  } catch {
    throw new Error(
      `nao foi possivel ler ${caminho} a partir de ${process.cwd()}. Este teste ` +
        'confere texto e precisa rodar da raiz do repositorio; um teste que nao ' +
        'acha o arquivo precisa REPROVAR, e nao passar por vacuidade.',
    );
  }
}

function arquivosDeProducao(raiz = 'src'): string[] {
  const achados: string[] = [];
  for (const nome of readdirSync(raiz)) {
    const caminho = join(raiz, nome);
    if (statSync(caminho).isDirectory()) {
      if (nome === 'generated') continue;
      achados.push(...arquivosDeProducao(caminho));
      continue;
    }
    if (nome.endsWith('.ts') && !nome.endsWith('.test.ts')) achados.push(caminho);
  }
  return achados;
}

function tiposDeclarados(): string[] {
  const porta = ler(DA_PORTA_DA_FILA);
  const uniao = porta.slice(
    porta.indexOf('export type JobKind ='),
    porta.indexOf('export interface JobRecord'),
  );
  const tipos = [...uniao.matchAll(/'([a-z_]+\.[a-z_]+)'/g)].map((m) => m[1]!);
  assert.ok(
    tipos.length >= 10,
    `a união JobKind rendeu ${String(tipos.length)} tipos, o que não é plausível: ` +
      'este teste provavelmente deixou de saber ler a porta da fila, e um portão ' +
      'que não lê precisa reprovar em vez de aprovar tudo.',
  );
  return tipos;
}

function constantesPorTipo(fontes: readonly string[]): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const caminho of fontes) {
    for (const m of ler(caminho).matchAll(/export const (\w+) = '([a-z_]+\.[a-z_]+)'/g)) {
      mapa.set(m[2]!, m[1]!);
    }
  }
  return mapa;
}

void describe('despacho da fila: nenhum tipo enfileirado sem tratador', () => {
  void it('todo tipo que alguem enfileira tem ramo proprio no worker', () => {
    const fontes = arquivosDeProducao();
    const constantes = constantesPorTipo(fontes);
    const worker = ler(DO_WORKER);
    const textoDeTudo = new Map(fontes.map((c) => [c, ler(c)] as const));

    const semTratador: string[] = [];
    for (const tipo of tiposDeclarados()) {
      const constante = constantes.get(tipo);
      const formas = [`'${tipo}'`, ...(constante === undefined ? [] : [constante])];

      const enfileiradoEm = [...textoDeTudo].find(([, texto]) =>
        formas.some((forma) => new RegExp(`enqueue(?:<[^>]*>)?\\(\\s*${forma}`).test(texto)),
      );
      if (enfileiradoEm === undefined) continue;

      const despachado = formas.some((forma) =>
        new RegExp(`trabalho\\.kind === ${forma}`).test(worker),
      );
      if (!despachado) semTratador.push(`${tipo} (enfileirado em ${enfileiradoEm[0]})`);
    }

    assert.deepEqual(
      semTratador,
      [],
      'estes tipos sao enfileirados e NAO tem ramo no worker. Cada trabalho ' +
        'desses cai no pega-tudo, consome cinco reservas de worker e termina em ' +
        '`failed` -- sem alarme, e em producao. Ou ligue o tratador, ou pare de ' +
        'enfileirar: ' +
        semTratador.join(', '),
    );
  });

  void it('o ramo de `match.recompute` CONCLUI o trabalho, e nao o reprova', () => {
    const worker = ler(DO_WORKER);
    const ramo = worker.slice(worker.indexOf("trabalho.kind === 'match.recompute'"));
    const fimDoRamo = ramo.indexOf('return;');
    assert.ok(
      fimDoRamo > 0,
      'o ramo de `match.recompute` nao termina mais em `return;`: este teste deixou ' +
        'de saber onde o ramo acaba, e sem isso ele leria o resto do arquivo.',
    );
    const ate = ramo.slice(0, fimDoRamo);
    assert.match(
      ate,
      /fila\.complete\(trabalho\.id\)/,
      'o ramo de `match.recompute` nao conclui mais o trabalho: a hemorragia de ' +
        '`failed` volta no proximo achado registrado.',
    );
    assert.ok(
      !/fila\.fail\(/.test(ate),
      'o ramo de `match.recompute` voltou a reprovar o trabalho. Enquanto o ' +
        'cruzamento nao estiver ligado, reprovar e so encher a tabela.',
    );
  });

  void it('e o ramo DIZ em voz alta que nao cruzou nada', () => {
    assert.match(
      ler(DO_WORKER),
      /match\.recompute_sem_motor/,
      'o ramo de `match.recompute` ficou silencioso. Concluir sem registrar e ' +
        'a mesma familia do `owner_notified: true` sobre aviso que nao saiu.',
    );
  });
});

void describe('a passada da fila DRENA, um trabalho por vez', () => {
  const worker = ler(DO_WORKER);

  void it('a passada e `drenarFila`, e a tomada e de UM trabalho', () => {
    assert.match(
      worker,
      /const TRABALHOS_POR_TOMADA = 1;/,
      'a tomada deixou de ser de UM trabalho. O 1 e a guarda de memoria do worker ' +
        '(uma decodificacao de imagem por vez, `compose.yaml`), e nao um ajuste de vazao.',
    );
    assert.match(
      worker,
      /drenarFila\(\{\s*tomar: \(\) => fila\.claim\(TRABALHOS_POR_TOMADA\),/,
      'a passada da fila nao chama mais `drenarFila` com `fila.claim(TRABALHOS_POR_TOMADA)`: ' +
        'ou voltou a um trabalho a cada 2 s, ou passou a reservar mais de um por vez.',
    );
    assert.equal(
      [...worker.matchAll(/fila\.claim\(/g)].length,
      1,
      'ha mais de um `fila.claim(` no worker: uma segunda tomada fora da drenagem ' +
        'escapa da guarda de um trabalho por vez.',
    );
  });

  void it('a drenagem continua DENTRO da passada sem reentrada', () => {
    assert.match(
      worker,
      /const passadaDaFila = criarPassadaSemReentrada\(rodarFila\);/,
      'a passada da fila saiu de `criarPassadaSemReentrada`: dois tiques do ' +
        'temporizador passam a drenar em paralelo, e duas decodificacoes ao mesmo ' +
        'tempo matam o processo por memoria.',
    );
  });

  void it('o sinal de parada chega a drenagem', () => {
    assert.match(
      worker,
      /deveParar: \(\) => vida\.estaEncerrando,/,
      'a drenagem nao le mais `vida.estaEncerrando`: com a fila cheia, o SIGTERM ' +
        'so seria atendido depois do teto de tempo.',
    );
  });

  void it('o teto de tempo e MENOR que a menor espera de retentativa da fila', () => {
    const teto = /const TETO_DE_TEMPO_DA_DRENAGEM_EM_MILISSEGUNDOS = ([0-9_]+);/.exec(worker);
    assert.ok(teto, 'o teto de tempo da drenagem sumiu do worker');
    const tetoEmMs = Number(teto[1]!.replaceAll('_', ''));

    const fila = ler('src/shared/queue/kysely-job-queue.ts');
    const espera = /return Math\.min\(([0-9_]+) \* 5 \*\* \(tentativas - 1\)/.exec(fila);
    assert.ok(
      espera,
      '`proximaTentativaEmMs` mudou de forma e este teste nao sabe mais ler a menor ' +
        'espera de retentativa. Um portao que nao le precisa reprovar.',
    );
    const menorEsperaEmMs = Number(espera[1]!.replaceAll('_', ''));

    assert.ok(tetoEmMs > 0);
    assert.ok(
      tetoEmMs < menorEsperaEmMs,
      `o teto da drenagem (${String(tetoEmMs)} ms) nao e menor que a menor espera de ` +
        `retentativa (${String(menorEsperaEmMs)} ms): um trabalho que falha pode ficar ` +
        'pronto de novo dentro da mesma passada.',
    );
  });
});
