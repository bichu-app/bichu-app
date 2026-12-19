/**
 * O texto de lugar (cidade, bairro, estado) como ele entra no banco e como ele
 * entra num filtro: em NFC e sem espaço nas pontas.
 *
 * POR QUE NFC: "São Paulo" tem duas grafias em Unicode. A composta tem o "ã"
 * como um ponto de código (U+00E3); a decomposta (NFD) tem "a" seguido do til
 * combinante (U+0303). As duas desenham igual e não são iguais para o banco:
 * `=`, `lower()` e índice B-tree comparam pontos de código. Teclado de celular
 * e texto colado de outro aplicativo produzem as duas, e em 18/12/2026 havia
 * encontro gravado em NFD. Normalizar na escrita e no parâmetro do filtro faz
 * as duas grafias virarem uma só antes de chegar ao SQL.
 *
 * A comparação continua sendo a do banco (`texto_para_busca`, sem acento e sem
 * caixa); isto só garante que os dois lados falam a mesma forma Unicode.
 */
export function textoDeLugar(texto: string): string {
  return texto.normalize('NFC').trim();
}

/** O mesmo, para campo opcional: `undefined` e `null` passam como vieram. */
export function textoDeLugarOpcional<T extends string | null | undefined>(texto: T): T {
  return (typeof texto === 'string' ? textoDeLugar(texto) : texto) as T;
}
