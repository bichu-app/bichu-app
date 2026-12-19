import type { RouteObject } from 'react-router';

/** A rota das contas em exclusao (decisao do cliente de 19/12/2026). */
export const rotasDasContas: RouteObject[] = [
  { path: 'contas-em-exclusao', lazy: async () => ({ Component: (await import('./ContasEmExclusao.tsx')).default }) },
];
