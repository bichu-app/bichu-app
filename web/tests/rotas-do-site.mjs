// TODA ROTA DO SITE, por arquivo de `src/pages`: as URLs que exercitam cada
// pagina, um estado por URL nas rotas do servidor (contra o mock do contrato).
//
// Fonte unica de dois portoes, e os dois reprovam pagina que nao esteja aqui:
//   - `scripts/orcamento.mjs` (o peso por rota);
//   - `tests/e2e/sem-imagem-em-tempo-de-execucao.spec.ts` (nenhum HTML cita
//     `/_image`).
//
// Item e uma URL (GET) ou `[metodo, url, corpo]`.
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASOS, CODIGOS, ENCONTROS, SENHAS, TOKENS } from './mock/cenarios.mjs';

const PAGINAS = resolve(dirname(fileURLToPath(import.meta.url)), '../src/pages');

export const ROTAS_POR_PAGINA = {
  'index.astro': ['/'],
  'sobre.astro': ['/sobre'],
  'recursos.astro': ['/recursos'],
  'estabelecimentos.astro': ['/estabelecimentos'],
  'contato.astro': ['/contato'],
  'termos.astro': ['/termos'],
  'privacidade.astro': ['/privacidade'],
  'seguranca-infantil.astro': ['/seguranca-infantil'],
  '404.astro': ['/nao-existe'],
  '500.astro': ['/500.html'],
  't/index.astro': ['/t'],
  't/[code].astro': [
    `/t/${CODIGOS.perdido}`,
    `/t/${CODIGOS.semFoto}`,
    `/t/${CODIGOS.malformado}`,
    `/t/${CODIGOS.inexistente}`,
    `/t/${CODIGOS.desativada}`,
    `/t/${CODIGOS.muitasTentativas}`,
    `/t/${CODIGOS.lento}`,
    `/t/${CODIGOS.foraDoAr}`,
    `/t/${CODIGOS.tipoInesperado}`,
    ['POST', `/t/${CODIGOS.perdido}`],
    ['POST', `/t/${CODIGOS.avisoLento}`],
  ],
  'verificar-email.astro': [`/verificar-email?token=${TOKENS.emailValido}`, ['POST', '/verificar-email', `token=${TOKENS.emailVencido}`]],
  'redefinir-senha.astro': [
    `/redefinir-senha?token=${TOKENS.senhaValido}`,
    `/redefinir-senha?token=${TOKENS.senhaVencido}`,
    // A tela de sucesso, destino do 303 depois de salvar: um GET sem token.
    '/redefinir-senha?feito=1',
    // A senha vem da fixture do mock (SENHAS.vazada), fonte unica: e o valor que
    // faz o mock responder 422 `weak-password`, o estado que esta rota mede. Nao
    // repetir o literal aqui tambem evita que o gitleaks o leia como segredo.
    ['POST', '/redefinir-senha', `token=${TOKENS.senhaValido}&new_password=${SENHAS.vazada}`],
  ],
  // `/encontro/{slug}`: a nona rota publica (emenda 4 do ADR-0017). Um estado
  // por tela renderizada; as seis situacoes sem encontro desenham a mesma.
  'encontro/[slug].astro': [
    `/encontro/${ENCONTROS.publicado}`,
    `/encontro/${ENCONTROS.indisponivel}`,
    `/encontro/${ENCONTROS.muitasTentativas}`,
    `/encontro/${ENCONTROS.foraDoAr}`,
    `/encontro/${ENCONTROS.lento}`,
    `/encontro/${ENCONTROS.tipoInesperado}`,
  ],
  // `/p/{shareToken}`: a pagina publica do caso de pet perdido (18/12/2026).
  // Um estado por tela renderizada; o 400 do token curto desenha a do encerrado.
  'p/[token].astro': [
    `/p/${CASOS.aberto}`,
    `/p/${CASOS.semFoto}`,
    `/p/${CASOS.reencontrado}`,
    `/p/${CASOS.encerrado}`,
    `/p/${CASOS.muitasTentativas}`,
    `/p/${CASOS.foraDoAr}`,
    `/p/${CASOS.lento}`,
    `/p/${CASOS.tipoInesperado}`,
  ],
  'robots.txt.ts': ['/robots.txt'],
  'sitemap.xml.ts': ['/sitemap.xml'],
};

function paginas(dir, base = dir) {
  return readdirSync(dir).flatMap((n) => {
    const c = join(dir, n);
    return statSync(c).isDirectory() ? paginas(c, base) : [relative(base, c)];
  });
}

/** Os arquivos de `src/pages` que a tabela nao cobre. Tem de ser vazio. */
export function paginasSemRota() {
  return paginas(PAGINAS).filter((p) => !ROTAS_POR_PAGINA[p]?.length);
}
