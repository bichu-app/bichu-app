import { expect, type APIRequestContext, type Page } from '@playwright/test';
export { CASOS, CODIGOS, TOKENS, SENHAS, DESAFIO } from '../mock/cenarios.mjs';

export const MOCK = 'http://127.0.0.1:4399';
/** O site com a chave de site do reCAPTCHA (ADR-0034 emenda 1). Ver `playwright.config.ts`. */
export const COM_DESAFIO = 'http://127.0.0.1:4324';

export type Pedido = { metodo: string; caminho: string; operacao: string | null; cabecalhos: Record<string, string>; corpo: unknown; erro?: string };

export async function limparPedidos(request: APIRequestContext) {
  await request.delete(`${MOCK}/__mock/pedidos`);
}
export async function pedidos(request: APIRequestContext): Promise<Pedido[]> {
  // `.json()` do Playwright devolve `Promise<any>`; a assercao e o unico lugar
  // onde a forma do que o mock registra e declarada.
  return (await request.get(`${MOCK}/__mock/pedidos`)).json() as Promise<Pedido[]>;
}

/** Nenhuma chamada do site saiu do contrato (o mock registra caminho fora do contrato como erro). */
export async function semChamadaForaDoContrato(request: APIRequestContext) {
  const fora = (await pedidos(request)).filter((p) => p.erro);
  expect(fora, 'o site chamou a API fora do contrato').toEqual([]);
}

export async function titulo(page: Page) {
  return (await page.locator('h1').first().textContent())?.trim();
}
