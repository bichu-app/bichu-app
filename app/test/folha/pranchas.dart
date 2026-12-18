// AS PRANCHAS DA FOLHA DE COMPONENTES (17/12/2026).
//
// NAO e um arquivo de teste. Aqui mora SO a lista do que e pintado: qual
// componente, em qual estado, com qual dado. A bancada (`bancada.dart`) empilha
// e rotula; o componente vem de `app/lib` sem mudanca.
//
// Regra da casa: toda peca e um widget real do produto ou um widget do
// Material vestido pelo tema do produto (`BichuTheme`). Quando a peca e do
// Material, a nota diz "tema", para ninguem ler como componente do sistema.

import 'package:bichu/theme/bichu_colors.dart';
import 'package:bichu/widgets/bichu_field.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:bichu/widgets/requisitos_da_senha.dart';
import 'package:flutter/material.dart';

import 'bancada.dart';
import 'pranchas_do_tema.dart';
import 'pranchas_dos_widgets.dart';

const Key chaveDoBotaoEmFoco = ValueKey<String>('folha/botao-em-foco');
const Key chaveDoCampoEmFoco = ValueKey<String>('folha/campo-em-foco');

TextEditingController _texto([String valor = '']) =>
    TextEditingController(text: valor);

void _nada() {}

List<Prancha> todasAsPranchas() => <Prancha>[
  pranchaDeCores(),
  pranchaDeTipografia(),
  _botoes(),
  _campos(),
  pranchaDeSelecao(),
  pranchaDeControlesDoTema(),
  pranchaDeCartoesEListas(),
  pranchaDeAvisosEEstados(),
  pranchaDeAndamento(),
  pranchaDeMidia(),
  pranchaDeMarcaEIlustracao(),
  pranchaDeBarrasEAcoes(),
];

// ===========================================================================
// BOTOES
// ===========================================================================

Prancha _botoes() => Prancha(
  arquivo: '03-botoes',
  titulo: 'Botões',
  aposMontar: (tester) => focarEm(tester, chaveDoBotaoEmFoco, Text),
  grupos: <Grupo>[
    Grupo('BotaoPrimario (lib/widgets/botao_primario.dart)', <Peca>[
      Peca(
        nome: 'BotaoPrimario',
        estado: 'repouso',
        filho: (_) => const BotaoPrimario(rotulo: 'Salvar', aoTocar: _nada),
      ),
      Peca(
        nome: 'BotaoPrimario',
        estado: 'foco de teclado',
        chave: chaveDoBotaoEmFoco,
        filho: (_) => const BotaoPrimario(rotulo: 'Salvar', aoTocar: _nada),
      ),
      Peca(
        nome: 'BotaoPrimario',
        estado: 'desabilitado',
        filho: (_) => const BotaoPrimario(rotulo: 'Salvar', aoTocar: null),
      ),
      Peca(
        nome: 'BotaoPrimario',
        estado: 'carregando',
        filho: (_) => const BotaoPrimario(
          rotulo: 'Salvando',
          aoTocar: _nada,
          carregando: true,
        ),
      ),
      Peca(
        nome: 'BotaoPrimario',
        estado: 'com ícone',
        filho: (_) => const BotaoPrimario(
          rotulo: 'Cadastrar pet',
          aoTocar: _nada,
          icone: Icons.add,
        ),
      ),
      Peca(
        nome: 'BotaoPrimario',
        estado: 'crítico (alvo de 64)',
        nota: 'critico: true. É o alvo maior, não uma cor de perigo.',
        filho: (_) => const BotaoPrimario(
          rotulo: 'Avisar que sumiu',
          aoTocar: _nada,
          critico: true,
        ),
      ),
      Peca(
        nome: 'BotaoPrimario',
        estado: 'rótulo longo',
        filho: (_) => const BotaoPrimario(
          rotulo: 'Confirmar o endereço de entrega da plaquinha',
          aoTocar: _nada,
        ),
      ),
    ]),
    Grupo('BotaoSecundario (lib/widgets/botao_primario.dart)', <Peca>[
      Peca(
        nome: 'BotaoSecundario',
        estado: 'repouso',
        filho: (_) => const BotaoSecundario(rotulo: 'Cancelar', aoTocar: _nada),
      ),
      Peca(
        nome: 'BotaoSecundario',
        estado: 'desabilitado',
        filho: (_) => const BotaoSecundario(rotulo: 'Cancelar', aoTocar: null),
      ),
      Peca(
        nome: 'BotaoSecundario',
        estado: 'carregando',
        filho: (_) => const BotaoSecundario(
          rotulo: 'Enviando',
          aoTocar: _nada,
          carregando: true,
        ),
      ),
    ]),
    Grupo('Botões do tema (Material vestido por BichuTheme)', <Peca>[
      Peca(
        nome: 'FilledButton',
        estado: 'repouso',
        nota: 'tema: filledButtonTheme, sem o BotaoPrimario',
        filho: (_) =>
            FilledButton(onPressed: _nada, child: const Text('Entrar')),
      ),
      Peca(
        nome: 'FilledButton',
        estado: 'desabilitado',
        nota: 'tema',
        filho: (_) =>
            const FilledButton(onPressed: null, child: Text('Entrar')),
      ),
      Peca(
        nome: 'OutlinedButton',
        estado: 'repouso',
        nota: 'tema',
        filho: (_) =>
            OutlinedButton(onPressed: _nada, child: const Text('Ver detalhes')),
      ),
      Peca(
        nome: 'OutlinedButton',
        estado: 'desabilitado',
        nota: 'tema',
        filho: (_) =>
            const OutlinedButton(onPressed: null, child: Text('Ver detalhes')),
      ),
      Peca(
        nome: 'TextButton',
        estado: 'repouso',
        solta: true,
        nota: 'tema',
        filho: (_) =>
            TextButton(onPressed: _nada, child: const Text('Esqueci a senha')),
      ),
      Peca(
        nome: 'TextButton',
        estado: 'desabilitado',
        solta: true,
        nota: 'tema',
        filho: (_) =>
            const TextButton(onPressed: null, child: Text('Esqueci a senha')),
      ),
      Peca(
        nome: 'TextButton',
        estado: 'ação destrutiva',
        solta: true,
        nota: 'tema, com foregroundColor: error como as telas fazem',
        filho: (contexto) => TextButton(
          onPressed: _nada,
          style: TextButton.styleFrom(
            foregroundColor: BichuColors.of(contexto).cores.error,
          ),
          child: const Text('Excluir a conta'),
        ),
      ),
      Peca(
        nome: 'IconButton',
        estado: 'repouso e desabilitado',
        nota: 'tema',
        filho: (_) => Row(
          children: <Widget>[
            IconButton(onPressed: _nada, icon: const Icon(Icons.more_vert)),
            const IconButton(onPressed: null, icon: Icon(Icons.more_vert)),
            IconButton(
              onPressed: _nada,
              icon: const Icon(Icons.favorite_border),
            ),
            IconButton(
              onPressed: _nada,
              icon: const Icon(Icons.share_outlined),
            ),
          ],
        ),
      ),
      Peca(
        nome: 'FloatingActionButton',
        estado: 'repouso',
        solta: true,
        nota: 'tema',
        filho: (_) => FloatingActionButton(
          heroTag: null,
          onPressed: _nada,
          child: const Icon(Icons.add),
        ),
      ),
    ]),
  ],
);

// ===========================================================================
// CAMPOS
// ===========================================================================

Prancha _campos() => Prancha(
  arquivo: '04-campos',
  titulo: 'Campos de texto',
  aposMontar: (tester) => focarEm(tester, chaveDoCampoEmFoco, EditableText),
  grupos: <Grupo>[
    Grupo('BichuField (lib/widgets/bichu_field.dart)', <Peca>[
      Peca(
        nome: 'BichuField',
        estado: 'repouso, vazio',
        filho: (_) => BichuField(rotulo: 'Nome', controlador: _texto()),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'foco',
        chave: chaveDoCampoEmFoco,
        filho: (_) => BichuField(rotulo: 'Nome', controlador: _texto()),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'preenchido',
        filho: (_) =>
            BichuField(rotulo: 'Nome', controlador: _texto('Marina Duarte')),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'com ajuda',
        filho: (_) => BichuField(
          rotulo: 'E-mail',
          controlador: _texto(),
          ajuda: 'Você usa este e-mail para entrar.',
        ),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'com exemplo',
        filho: (_) => BichuField(
          rotulo: 'Celular',
          controlador: _texto(),
          exemplo: '(11) 91234-5678',
        ),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'opcional',
        filho: (_) => BichuField(
          rotulo: 'Apelido',
          controlador: _texto(),
          opcional: true,
        ),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'erro',
        filho: (_) => BichuField(
          rotulo: 'E-mail',
          controlador: _texto('marina@'),
          erro: 'Confira o e-mail: falta o que vem depois do @.',
        ),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'erro com ajuda',
        filho: (_) => BichuField(
          rotulo: 'E-mail',
          controlador: _texto('marina@'),
          ajuda: 'Você usa este e-mail para entrar.',
          erro: 'Confira o e-mail: falta o que vem depois do @.',
        ),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'desabilitado',
        filho: (_) => BichuField(
          rotulo: 'CPF',
          controlador: _texto('123.456.789-09'),
          habilitado: false,
        ),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'com contador',
        filho: (_) => BichuField(
          rotulo: 'Nome do pet',
          controlador: _texto('Paçoca'),
          limite: 40,
        ),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'várias linhas, com contador',
        filho: (_) => BichuField(
          rotulo: 'Sinais que ajudam a reconhecer',
          controlador: _texto(
            'Mancha branca no peito e a ponta da orelha esquerda dobrada.',
          ),
          linhas: 4,
          limite: 280,
        ),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'senha oculta',
        filho: (_) => BichuField(
          rotulo: 'Senha',
          controlador: _texto('segredo-de-teste'),
          obscurecer: true,
          sufixo: BotaoRevelarSenha(visivel: false, aoAlternar: _nada),
        ),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'senha visível',
        filho: (_) => BichuField(
          rotulo: 'Senha',
          controlador: _texto('segredo-de-teste'),
          sufixo: BotaoRevelarSenha(visivel: true, aoAlternar: _nada),
        ),
      ),
      Peca(
        nome: 'BichuField',
        estado: 'rótulo oculto (busca)',
        nota: 'rotuloVisivel: false',
        filho: (_) => BichuField(
          rotulo: 'Buscar',
          controlador: _texto(),
          rotuloVisivel: false,
          exemplo: 'Buscar por nome',
        ),
      ),
    ]),
    Grupo('RequisitosDaSenha (lib/widgets/requisitos_da_senha.dart)', <Peca>[
      Peca(
        nome: 'RequisitosDaSenha',
        estado: 'senha vazia',
        filho: (_) => RequisitosDaSenha(
          senha: _texto(''),
          email: _texto('marina@exemplo.com'),
          nome: _texto('Marina'),
        ),
      ),
      Peca(
        nome: 'RequisitosDaSenha',
        estado: 'parcial',
        filho: (_) => RequisitosDaSenha(
          senha: _texto('abc12'),
          email: _texto('marina@exemplo.com'),
          nome: _texto('Marina'),
        ),
      ),
      Peca(
        nome: 'RequisitosDaSenha',
        estado: 'cumprida',
        filho: (_) => RequisitosDaSenha(
          senha: _texto('Paineira-2026-azul'),
          email: _texto('marina@exemplo.com'),
          nome: _texto('Marina'),
        ),
      ),
    ]),
    Grupo('TextField do tema (Material vestido por BichuTheme)', <Peca>[
      Peca(
        nome: 'TextField',
        estado: 'repouso',
        nota: 'tema: inputDecorationTheme',
        filho: (_) => const TextField(
          decoration: InputDecoration(hintText: 'Digite aqui'),
        ),
      ),
      Peca(
        nome: 'TextField',
        estado: 'erro',
        nota: 'tema: errorText do Material',
        filho: (_) => TextField(
          controller: _texto('abc'),
          decoration: const InputDecoration(errorText: 'Texto de erro'),
        ),
      ),
      Peca(
        nome: 'TextField',
        estado: 'desabilitado',
        nota: 'tema',
        filho: (_) =>
            TextField(enabled: false, controller: _texto('Sem edição')),
      ),
    ]),
  ],
);
