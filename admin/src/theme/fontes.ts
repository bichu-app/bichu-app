/**
 * As fontes do painel, servidas do proprio dominio (skin de 19/12/2026).
 *
 * Mesmo caminho do site (`web/`): `@fontsource`, auto-hospedado. A CSP da
 * borda para o painel e para `/entrar/` tem `font-src 'self'`, entao nada vem
 * do Google Fonts. So o recorte `latin` (o portugues cabe nele inteiro) e so
 * os pesos que o handoff usa: Inter 400 a 700 na interface e Plus Jakarta Sans
 * 800 nos titulos. Fonte nao entra no orcamento do painel, que mede JavaScript.
 */
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
