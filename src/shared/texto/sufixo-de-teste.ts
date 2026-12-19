import { randomInt } from 'node:crypto';

/**
 * O SUFIXO ALEATORIO DOS TEXTOS DE TESTE.
 *
 * Teste que poe identificador sorteado em titulo, nome ou recado precisa que o
 * sorteio nunca pareca contato nem pagamento, porque o texto passa pelo
 * detector de D59 (`temContatoOuPagamento`) e pelo redator do canal mediado
 * (`redigirCanalMediado`). Em 19/12 o sufixo era `randomBytes(4).toString('hex')`:
 * oito caracteres hex saem TODOS em digito em (10/16)^8 = 2,3% dos sorteios, e
 * oito digitos sao CEP e telefone para o detector. Medido em 19/12, com o
 * detector real sobre `Isca do app no painel <sufixo>`: 486, 442 e 429 recusas
 * em tres rodadas de 20000 sorteios, e a esteira reprovou
 * `criado-no-app-aparece-no-painel` e `cidade-da-rede-sem-acento` por isso.
 *
 * Por construcao, e nao por sorte, o sufixo daqui nao casa nada:
 *
 *   - **sem digito**: nao ha telefone, CEP, CPF, CNPJ, agencia nem conta;
 *   - **sem vogal**: nao ha palavra de pagamento (`pix`, `nubank`...), de
 *     logradouro (`rua`, `travessa`...), numero por extenso nem palavra da
 *     lista de moderacao;
 *   - **sem `p` e sem `v`**: as duas unicas entradas da lista de moderacao sem
 *     vogal sao `pqp` e `vtnc`;
 *   - **sem `@`, `.` nem `/`**: nao ha e-mail, dominio, link nem perfil.
 *
 * 18 letras em 8 posicoes sao 1,1 x 10^10 valores, mais que os 4,3 x 10^9 dos
 * oito hex que ele substitui.
 */
export const LETRAS_DO_SUFIXO_DE_TESTE = 'bcdfghjklmnqrstwxz';

export function sufixoDeTeste(tamanho = 8): string {
  let sufixo = '';
  for (let i = 0; i < tamanho; i += 1) {
    sufixo += LETRAS_DO_SUFIXO_DE_TESTE[randomInt(LETRAS_DO_SUFIXO_DE_TESTE.length)];
  }
  return sufixo;
}
