import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { drenarFila, type DependenciasDaDrenagem } from './drenar-fila.js';

interface Trabalho {
  readonly id: number;
}

const SEM_TETO = { tetoDeTempoEmMs: Number.MAX_SAFE_INTEGER };

/** Uma fila em memória que entrega UM por tomada, como `claim(1)`. */
function filaCom(quantos: number): {
  readonly restantes: Trabalho[];
  readonly tomadas: number[];
  tomar: () => Promise<readonly Trabalho[]>;
} {
  const restantes = Array.from({ length: quantos }, (_, i) => ({ id: i + 1 }));
  const tomadas: number[] = [];
  return {
    restantes,
    tomadas,
    tomar: () => {
      const proximo = restantes.shift();
      tomadas.push(proximo === undefined ? 0 : 1);
      return Promise.resolve(proximo === undefined ? [] : [proximo]);
    },
  };
}

function dependencias(
  parcial: Partial<DependenciasDaDrenagem<Trabalho>> &
    Pick<DependenciasDaDrenagem<Trabalho>, 'tomar' | 'tratar'>,
): DependenciasDaDrenagem<Trabalho> {
  return {
    deveParar: () => false,
    agora: () => 0,
    limites: SEM_TETO,
    ...parcial,
  };
}

void describe('drenagem da fila', () => {
  void it('fila com N trabalhos esvazia numa passada só, na ordem', async () => {
    const fila = filaCom(5);
    const tratados: number[] = [];

    const desfecho = await drenarFila(
      dependencias({
        tomar: fila.tomar,
        tratar: (t) => {
          tratados.push(t.id);
          return Promise.resolve();
        },
      }),
    );

    assert.deepEqual(desfecho, { tratados: 5, motivo: 'fila_vazia' });
    assert.deepEqual(tratados, [1, 2, 3, 4, 5]);
    assert.deepEqual(
      fila.tomadas,
      [1, 1, 1, 1, 1, 0],
      'cinco tomadas de UM trabalho e a sexta, vazia, que encerra a passada',
    );
  });

  void it('fila vazia termina na primeira tomada, sem tratar nada', async () => {
    const fila = filaCom(0);
    const desfecho = await drenarFila(
      dependencias({
        tomar: fila.tomar,
        tratar: () => assert.fail('não havia trabalho para tratar'),
      }),
    );
    assert.deepEqual(desfecho, { tratados: 0, motivo: 'fila_vazia' });
    assert.deepEqual(fila.tomadas, [0]);
  });

  void it('UM trabalho por vez: o seguinte só é tomado depois que o anterior terminou', async () => {
    const fila = filaCom(6);
    let emCurso = 0;
    let picoEmCurso = 0;
    let tomadaComTrabalhoEmCurso = false;

    await drenarFila(
      dependencias({
        tomar: () => {
          if (emCurso > 0) tomadaComTrabalhoEmCurso = true;
          return fila.tomar();
        },
        tratar: async () => {
          emCurso += 1;
          picoEmCurso = Math.max(picoEmCurso, emCurso);
          // Um trabalho de verdade atravessa o laço de eventos (banco, rede,
          // decodificação). É nessa janela que duas execuções se cruzariam.
          await new Promise<void>((seguir) => setImmediate(seguir));
          emCurso -= 1;
        },
      }),
    );

    assert.equal(picoEmCurso, 1, 'duas decodificações ao mesmo tempo matam o worker por memória');
    assert.equal(tomadaComTrabalhoEmCurso, false, 'a fila foi consultada com trabalho ainda em curso');
  });

  void describe('sinal de parada', () => {
    void it('interrompe ENTRE trabalhos: termina o que está em curso e não toma o seguinte', async () => {
      const fila = filaCom(5);
      const tratados: number[] = [];
      let parar = false;

      const desfecho = await drenarFila(
        dependencias({
          tomar: fila.tomar,
          tratar: (t) => {
            tratados.push(t.id);
            // O sinal chega NO MEIO do segundo trabalho.
            if (t.id === 2) parar = true;
            return Promise.resolve();
          },
          deveParar: () => parar,
        }),
      );

      assert.deepEqual(desfecho, { tratados: 2, motivo: 'parada' });
      assert.deepEqual(tratados, [1, 2], 'o trabalho em curso foi até o fim');
      assert.deepEqual(
        fila.tomadas,
        [1, 1],
        'depois do sinal NADA é reservado: reservar e sair deixaria a linha em `running`',
      );
      assert.equal(fila.restantes.length, 3, 'o resto fica na fila, para o próximo processo');
    });

    void it('sinal que já chegou antes da passada: nenhuma tomada', async () => {
      const fila = filaCom(3);
      const desfecho = await drenarFila(
        dependencias({
          tomar: fila.tomar,
          tratar: () => assert.fail('o processo está encerrando'),
          deveParar: () => true,
        }),
      );
      assert.deepEqual(desfecho, { tratados: 0, motivo: 'parada' });
      assert.deepEqual(fila.tomadas, []);
    });
  });

  void describe('teto de tempo', () => {
    void it('para de tomar quando o teto vence, mesmo com a fila cheia', async () => {
      const fila = filaCom(10);
      let relogio = 1_000;

      const desfecho = await drenarFila(
        dependencias({
          tomar: fila.tomar,
          tratar: () => {
            relogio += 10_000; // cada trabalho custa 10 s
            return Promise.resolve();
          },
          agora: () => relogio,
          limites: { tetoDeTempoEmMs: 30_000 },
        }),
      );

      assert.deepEqual(desfecho, { tratados: 3, motivo: 'teto_de_tempo' });
      assert.equal(fila.restantes.length, 7, 'o que sobrou espera a próxima passada');
      assert.deepEqual(fila.tomadas, [1, 1, 1], 'vencido o teto, a fila não é mais consultada');
    });

    void it('o teto não interrompe o trabalho em curso: a passada passa dele por UM trabalho', async () => {
      const fila = filaCom(4);
      let relogio = 0;

      const desfecho = await drenarFila(
        dependencias({
          tomar: fila.tomar,
          tratar: () => {
            relogio += 29_999; // o primeiro termina a 1 ms do teto
            return Promise.resolve();
          },
          agora: () => relogio,
          limites: { tetoDeTempoEmMs: 30_000 },
        }),
      );

      assert.deepEqual(desfecho, { tratados: 2, motivo: 'teto_de_tempo' });
      assert.equal(relogio, 59_998);
    });

    void describe('trabalho que FALHA e a espera de retentativa', () => {
      // A fila de verdade devolve o trabalho que falhou com `run_after` 60 s à
      // frente e só entrega `run_after <= now()`. Esta imita as duas regras, com
      // 40 trabalhos de 4 s: 160 s de fila, mais que a espera de retentativa.
      const ESPERA_DE_RETENTATIVA = 60_000;

      async function vezesQueOQueFalhaFoiTratado(tetoDeTempoEmMs: number): Promise<number> {
        let relogio = 0;
        let vezes = 0;
        const linhas = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, prontoEm: 0, feito: false }));

        await drenarFila<Trabalho>({
          tomar: () => {
            const pronta = linhas.find((l) => !l.feito && l.prontoEm <= relogio);
            return Promise.resolve(pronta === undefined ? [] : [{ id: pronta.id }]);
          },
          tratar: (t) => {
            relogio += 4_000;
            const linha = linhas.find((l) => l.id === t.id)!;
            if (t.id === 1) {
              vezes += 1;
              linha.prontoEm = relogio + ESPERA_DE_RETENTATIVA; // sempre falha
            } else {
              linha.feito = true;
            }
            return Promise.resolve();
          },
          deveParar: () => false,
          agora: () => relogio,
          limites: { tetoDeTempoEmMs },
        });
        return vezes;
      }

      void it('com o teto ABAIXO da espera (30 s), ele é tratado UMA vez por passada', async () => {
        assert.equal(await vezesQueOQueFalhaFoiTratado(30_000), 1);
      });

      void it('controle: com o teto ACIMA da espera, o mesmo trabalho volta na mesma passada', async () => {
        assert.ok(
          (await vezesQueOQueFalhaFoiTratado(10 * 60_000)) > 1,
          'a fila de mentira deixou de devolver o trabalho que falhou: o caso de cima passou a aprovar por vacuidade',
        );
      });
    });
  });

  void it('erro que escapa do tratador ENCERRA a drenagem e sobe, sem nova tomada', async () => {
    const fila = filaCom(4);

    await assert.rejects(
      () =>
        drenarFila(
          dependencias({
            tomar: fila.tomar,
            tratar: (t) =>
              t.id === 2 ? Promise.reject(new Error('banco fora do ar')) : Promise.resolve(),
          }),
        ),
      /banco fora do ar/,
    );

    assert.deepEqual(fila.tomadas, [1, 1], 'depois do erro a fila não é mais consultada');
    assert.equal(fila.restantes.length, 2);
  });

  void describe('os outros temporizadores do processo não passam fome', () => {
    void it('cede o laço de eventos entre um trabalho e o seguinte', async () => {
      const fila = filaCom(4);
      const eventos: string[] = [];

      await drenarFila(
        dependencias({
          tomar: fila.tomar,
          tratar: (t) => {
            eventos.push(`trabalho ${String(t.id)}`);
            return Promise.resolve();
          },
          ceder: () => {
            eventos.push('cede');
            return Promise.resolve();
          },
        }),
      );

      assert.deepEqual(eventos, [
        'trabalho 1',
        'cede',
        'trabalho 2',
        'cede',
        'trabalho 3',
        'cede',
        'trabalho 4',
        'cede',
      ]);
    });

    void it('fila que NUNCA esvazia e tratador instantâneo: um temporizador ainda consegue rodar e parar a passada', async () => {
      // Tudo aqui resolve em microtarefa. Sem ceder o laço de eventos, o
      // `setTimeout` abaixo nunca rodaria, e quem encerraria a passada seria o
      // teto de 2 s de relógio de parede, com o motivo errado.
      let parar = false;
      let tomadas = 0;
      const temporizador = setTimeout(() => {
        parar = true;
      }, 5);

      try {
        const desfecho = await drenarFila<Trabalho>({
          tomar: () => {
            tomadas += 1;
            return Promise.resolve([{ id: tomadas }]);
          },
          tratar: () => Promise.resolve(),
          deveParar: () => parar,
          agora: () => Date.now(),
          limites: { tetoDeTempoEmMs: 2_000 },
        });

        assert.equal(
          desfecho.motivo,
          'parada',
          'a drenagem segurou o laço de eventos: o temporizador só rodou depois do teto',
        );
        assert.ok(desfecho.tratados > 0);
      } finally {
        clearTimeout(temporizador);
      }
    });
  });
});
