import type { RouteObject } from 'react-router';

/** As rotas de perdidos e achados. */
export const rotasDosPerdidos: RouteObject[] = [
  { path: 'perdidos', lazy: async () => ({ Component: (await import('./PerdidosEAchados.tsx')).default }) },
];
