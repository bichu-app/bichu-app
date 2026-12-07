import type { RouteObject } from 'react-router';

/** A rota dos recados do site (contato e interesse de estabelecimento). */
export const rotasDosRecados: RouteObject[] = [
  {
    path: 'recados',
    lazy: async () => ({ Component: (await import('./RecadosDoSite.tsx')).default }),
  },
];
