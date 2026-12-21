# Componentes do painel (visual de 19/12/2026)

O visual do backoffice vem do handoff aprovado pelo cliente em 19/12/2026
(`13-handoff-backoffice`). A fase 1 entregou a base, o login e a Loja; Rede,
Perto, Filas, Comunicados e Contas entram nas próximas frentes **reusando estas
peças**. Este guia diz qual peça usar e o que não mudar.

Regra da fase: muda só layout e estilo. Campo, filtro, status, texto de ajuda,
rota, permissão e chamada de API continuam como estão. Texto do protótipo só
entra quando diz a mesma coisa; na dúvida, fica o texto atual.

## Onde mora

| O quê | Arquivo |
| --- | --- |
| Tokens do painel (grupo `painel`, só aliases) | `design/tokens.json`, gerado em `src/theme/tokens.g.css` como `--bichu-painel-*` |
| Pares de contraste do painel | `design/contrast-pairs.json` (conferidos por `test/a11y/contraste_tokens_test.dart`) |
| Fontes (Inter 400 a 700, Plus Jakarta Sans 800, do próprio site) | `src/theme/fontes.ts` |
| Estilo de todas as peças | `src/theme/componentes.css` |
| Peças de página | `src/componentes/pagina.tsx` |
| Peças básicas (aviso vivo, selo, campo, vazio) | `src/componentes/basicos.tsx` |
| Barra de filtros | `src/componentes/BarraDeListagem.tsx` |
| Menu lateral | `src/casca/Casca.tsx` |
| Testes de acessibilidade da base | `test/pagina-base.test.tsx` |

O painel é só tema claro (`data-tema="claro"` nos dois `index.html`).

## Peças

**Menu lateral** (`Casca`). Fixo, 248 de largura, em três grupos: *Conteúdo do
app*, *Filas*, *Comunicação e contas*. Tela nova entra em `GRUPOS`, no grupo que
lhe cabe. O item ativo leva `aria-current="page"`. O contador de pendências só
usa contagem que a casca **já busca** (indicações, denúncias, dúvidas, recados):
o número visível é `aria-hidden` e o leitor ouve `Recados do site (3)`. Nada de
chamada nova só para pôr número no menu. Abaixo de 1024 o menu vira trilho de
ícones.

**Cabeçalho da página** (`CabecalhoDaPagina`). `titulo` (h1 carmim), `descricao`,
`acoes` à direita e, em formulário, `voltar={{ para, rotulo }}`.

**Barra de filtros** (`BarraDeListagem`). Busca, seletores, segmentado de pílulas
e `contagem` à direita do segmentado (o "Mostrando 6 de 20", em região viva).

**Tabela** (`Tabela`, ou a marcação `.tabwrap > table` direto). Todo `th` do
`thead` leva `scope="col"`, a legenda vai em `caption.sr` e a célula que nomeia a
linha é `<th scope="row">`. A primeira coluna usa `.prod` (miniatura de 44 e o
texto); sem imagem, `.thumb.iniciais` com `iniciais(nome)`.

**Selo de status** (`Selo` para os estados conhecidos, `SeloDeStatus` com `tom`
para os demais). Quatro tons: verde (publicado, no ar, ativo), manteiga
(agendado, na fila, preço vencido), goiaba (retirado, cancelado, recusado),
cinza (rascunho, inativo). O texto é o sinal; a cor só reforça.

**Botões**: `.btn.pri` (primário carmim), `.btn.sec` (contorno carmim),
`.btn.ghost` (contorno neutro), `.btn.danger` (contorno, texto carmim),
`.btn.aprovar` (verde), `.btn.sm` (34 de altura), `.ibtn` (ícone, 36). O
Voltar é `VoltarPara`, um link carmim.

**Cartão de seção** (`CartaoDeSecao`). Título, descrição e grade de duas
colunas (`.grade2`); o campo que ocupa a linha leva `.inteira`. É uma região
nomeada pelo título.

**Campo** (`CampoDeTexto` e a marcação `.field`). Rótulo 14/600, `Rotulo`
pinta o asterisco sem mudar o nome acessível (`Nome *`), dica embaixo e
contador à direita da dica (`.dica-linha`). O contorno do campo é
`painel.cor.controle` (4,01:1), mais escuro que o do protótipo, por causa do
critério 1.4.11.

**Opção em pílula** (`OpcaoEmPilula`, ou `label.check` em volta do `input`).
Caixa de marcar ou rádio; o `input` nativo continua lá.

**Upload** (`Galeria`, `.imgzone`). Zona tracejada com o ícone em quadro carmim
suave; sozinha, ocupa a linha inteira.

**Situação** (`CartaoSituacao`). Ao lado do formulário, dentro do `<form>`
(os botões continuam sendo do formulário). Recebe o selo, a lista `faltas` já
calculada pela tela (o cartão não decide o que falta), as ações e a nota. A
tela usa `.form-com-situacao` com as seções em `.form-secoes`.

**Aviso fixo** (`Aviso`, info ou atenção). Texto de apoio que nasce na tela, sem
região viva. O que aparece por causa de uma ação continua sendo `Banner`
(`role="status"` ou `alert`).

**Estado vazio** (`EstadoVazio`) e **Carregar mais** (`CarregarMais`).

## O que não fazer

- Cor fora de token: `test/sem-cor-a-mao.test.ts` reprova até em comentário.
  Cor nova entra em `design/tokens.json` como alias e ganha par em
  `design/contrast-pairs.json`.
- Tirar o contorno de foco sem devolver o anel no recipiente:
  `test/pagina-base.test.tsx` lista cada `outline: none` permitido.
- Copiar dado do protótipo (nomes, números, lojas) para o código ou para teste.
- Trocar texto atual por texto do protótipo que muda o sentido.
