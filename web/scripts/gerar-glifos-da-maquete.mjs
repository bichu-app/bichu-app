#!/usr/bin/env node
// OS GLIFOS DAS MAQUETES SAO OS DO APLICATIVO, e nao desenho do site.
//
// As maquetes da home copiam telas de `app/lib/telas/`, e as telas usam
// `Icons.*` do Flutter, que e a fonte Material Icons embarcada no SDK. Ate
// 03/12/2026 os glifos das maquetes eram desenhados a mao (lupa, coracao,
// telefone, sino, as abas), e o cliente reparou: "porque nao esta
// reaproveitando os icones oficiais que estao no app?".
//
// Este script tira cada glifo DA MESMA FONTE que o aplicativo embarca, pelo
// mesmo ponto de codigo que `Icons.<nome>` declara em
// `packages/flutter/lib/src/material/icons.dart`, e grava um SVG por glifo em
// `src/assets/maquete/`. Nada e redesenhado e nada e baixado: a fonte ja esta
// no SDK do Flutter desta maquina (Apache-2.0).
//
// CADA NOME ABAIXO TEM DE ONDE SAIU, e e a tela que diz qual e o glifo:
//
//   search                      widgets/barra_de_listagem.dart (a busca das listas)
//   notifications_outlined      telas/casca_com_abas.dart (o sino da barra de topo)
//   event_outlined              telas/rede/secao_da_rede.dart (aba Eventos)
//   place_outlined              secao_da_rede.dart (aba Comunidade) e perto/lista_do_diretorio.dart (bairro)
//   person_search_outlined      secao_da_rede.dart (aba Usuarios)
//   star                        perto/lista_do_diretorio.dart (a nota)
//   call_outlined               perto/lista_do_diretorio.dart ("Ligar")
//   local_hospital_outlined     widgets/icone_do_inscrito.dart (clinica sem imagem)
//   shower_outlined             widgets/icone_do_inscrito.dart (banho e tosa sem imagem)
//   school_outlined             widgets/icone_do_inscrito.dart (adestrador sem imagem)
//   person_add_alt_1_outlined   telas/rede/cartao_de_pessoa_encontrada.dart ("Pedir conexao")
//   favorite_border, favorite   telas/mural/tela_do_mural.dart (curtir)
//   mode_comment_outlined       telas/mural/tela_do_mural.dart (comentar)
//   check_circle                a pagina `/t/` deste site, que a demonstracao da plaquinha copia
//
// Uso (precisa do SDK do Flutter; a esteira NAO roda isto, os SVG sao versionados):
//   node scripts/gerar-glifos-da-maquete.mjs [raiz-do-flutter]
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { create } from 'fontkitten';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GLIFOS = [
  'search', 'notifications_outlined', 'event_outlined', 'place_outlined', 'person_search_outlined', 'star', 'call_outlined',
  'local_hospital_outlined', 'shower_outlined', 'school_outlined', 'person_add_alt_1_outlined', 'favorite_border', 'favorite',
  'mode_comment_outlined', 'check_circle',
];

const flutter = process.argv[2] ?? resolve(dirname(realpathSync(execFileSync('which', ['flutter'], { encoding: 'utf8' }).trim())), '..');
const tabela = readFileSync(resolve(flutter, 'packages/flutter/lib/src/material/icons.dart'), 'utf8');
const fonte = create(readFileSync(resolve(flutter, 'bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf')));
const em = fonte.unitsPerEm;

for (const nome of GLIFOS) {
  const ponto = new RegExp(`static const IconData ${nome} = IconData\\((0x[0-9a-f]+),`).exec(tabela)?.[1];
  if (!ponto) throw new Error(`Icons.${nome} nao esta em icons.dart: o nome mudou no SDK?`);
  const caminho = fonte.glyphForCodePoint(Number(ponto)).path.toSVG();
  if (!caminho) throw new Error(`Icons.${nome} (${ponto}) saiu sem contorno da fonte.`);
  // A fonte desenha com o eixo Y para cima; o SVG, para baixo.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${em} ${em}"><path transform="matrix(1 0 0 -1 0 ${em})" d="${caminho}"/></svg>\n`;
  writeFileSync(resolve(WEB, 'src/assets/maquete', `${nome}.svg`), svg);
  console.log(`${nome} ${ponto} ${svg.length} B`);
}
