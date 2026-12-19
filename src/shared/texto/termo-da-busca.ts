/**
 * O termo de busca das listas do painel: sem espaco nas pontas e sem o `@` com que
 * quem opera costuma digitar um apelido. Menos de dois simbolos e o mesmo que nao
 * buscar (o contrato declara `minLength: 2`, e o `@` sozinho passaria por ele).
 */
export function termoDaBusca(bruto: string | undefined): string | undefined {
  if (bruto === undefined) return undefined;
  const limpo = bruto.trim().replace(/^@+/, '').trim();
  return limpo.length < 2 ? undefined : limpo;
}
