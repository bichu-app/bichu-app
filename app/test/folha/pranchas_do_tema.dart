// AS PRANCHAS DO TEMA (17/12/2026): cor, tipo, medida, e as pecas do Material
// vestidas por `BichuTheme`.
//
// NAO e um arquivo de teste. Aqui mora SO a lista do que e pintado.
//
// As amostras de cor e de tipo sao as unicas pecas que a bancada compoe: nao
// existe no produto um widget "amostra de cor". Elas leem os tokens gerados
// (`bichu_tokens.g.dart`), nao uma copia dos valores, e por isso acompanham
// qualquer direcao que troque o token.

import 'package:bichu/telas/casca_com_abas.dart';
import 'package:bichu/theme/bichu_colors.dart';
import 'package:bichu/theme/bichu_tokens.g.dart';
import 'package:bichu/theme/direcao_de_previa.dart';
import 'package:bichu/theme/bichu_typography.dart';
import 'package:flutter/material.dart';

import 'bancada.dart';
import 'direcao.dart';

void _nada() {}

String _hex(Color cor) {
  final argb = cor.toARGB32();
  final rgb = (argb & 0xFFFFFF).toRadixString(16).padLeft(6, '0').toUpperCase();
  final alfa = (argb >> 24) & 0xFF;
  if (alfa == 0xFF) return '#$rgb';
  return '#$rgb com ${(alfa / 255 * 100).round()}% de opacidade';
}

// ===========================================================================
// CORES
// ===========================================================================

class _Papel {
  const _Papel(this.nome, this.cor, [this.sobre]);

  final String nome;
  final Color Function(BichuCores c) cor;

  /// A tinta que o sistema poe POR CIMA deste papel, quando ele e superficie.
  final Color Function(BichuCores c)? sobre;
}

class _Amostras extends StatelessWidget {
  const _Amostras(this.papeis);

  final List<_Papel> papeis;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    return Column(
      children: <Widget>[
        for (final papel in papeis)
          Padding(
            padding: const EdgeInsets.only(bottom: BichuEspaco.e2),
            child: Row(
              children: <Widget>[
                Container(
                  width: 96,
                  height: 48,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: papel.cor(cores),
                    borderRadius: BorderRadius.circular(BichuRaio.sm),
                    border: Border.all(color: cores.outline),
                  ),
                  child: papel.sobre == null
                      ? null
                      : Text(
                          'Aa 123',
                          style: textos.labelLarge?.copyWith(
                            color: papel.sobre!(cores),
                          ),
                        ),
                ),
                const SizedBox(width: BichuEspaco.e3),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(papel.nome, style: textos.labelMedium),
                      Text(
                        _hex(papel.cor(cores)),
                        style: textos.bodySmall?.copyWith(
                          color: cores.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

Peca _grupoDeCor(String nome, String estado, List<_Papel> papeis) =>
    Peca(nome: nome, estado: estado, filho: (_) => _Amostras(papeis));

/// Os 38 papeis de `BichuCores`, na ordem do arquivo gerado.
final List<_Papel> _todosOsPapeis = <_Papel>[
  _Papel(
    'actionFill',
    (c) => c.actionFillRawDoNotUseAsText,
    (c) => c.onActionFill,
  ),
  _Papel(
    'actionFillPressed',
    (c) => c.actionFillPressedRawDoNotUseAsText,
    (c) => c.onActionFill,
  ),
  _Papel('onActionFill', (c) => c.onActionFill),
  _Papel(
    'communityFill',
    (c) => c.communityFillRawDoNotUseAsText,
    (c) => c.onCommunityFill,
  ),
  _Papel('onCommunityFill', (c) => c.onCommunityFill),
  _Papel(
    'accentFill',
    (c) => c.accentFillRawDoNotUseAsText,
    (c) => c.onAccentFill,
  ),
  _Papel('onAccentFill', (c) => c.onAccentFill),
  _Papel('primary', (c) => c.primary, (c) => c.onPrimary),
  _Papel('primaryPressed', (c) => c.primaryPressed, (c) => c.onPrimary),
  _Papel('onPrimary', (c) => c.onPrimary),
  _Papel(
    'primaryContainer',
    (c) => c.primaryContainer,
    (c) => c.onPrimaryContainer,
  ),
  _Papel('onPrimaryContainer', (c) => c.onPrimaryContainer),
  _Papel('surface', (c) => c.surface, (c) => c.textPrimary),
  _Papel('surfaceAlt', (c) => c.surfaceAlt, (c) => c.textPrimary),
  _Papel('surfaceSunken', (c) => c.surfaceSunken, (c) => c.textPrimary),
  _Papel('surfaceInverse', (c) => c.surfaceInverse, (c) => c.textOnInverse),
  _Papel('textPrimary', (c) => c.textPrimary),
  _Papel('textSecondary', (c) => c.textSecondary),
  _Papel('textMuted', (c) => c.textMuted),
  _Papel('textOnInverse', (c) => c.textOnInverse),
  _Papel('urgency', (c) => c.urgency, (c) => c.onUrgency),
  _Papel('onUrgency', (c) => c.onUrgency),
  _Papel(
    'urgencyContainer',
    (c) => c.urgencyContainer,
    (c) => c.onUrgencyContainer,
  ),
  _Papel('onUrgencyContainer', (c) => c.onUrgencyContainer),
  _Papel('error', (c) => c.error),
  _Papel('errorContainer', (c) => c.errorContainer, (c) => c.error),
  _Papel('success', (c) => c.success),
  _Papel('successContainer', (c) => c.successContainer, (c) => c.success),
  _Papel('warning', (c) => c.warning),
  _Papel('warningContainer', (c) => c.warningContainer, (c) => c.textPrimary),
  _Papel('info', (c) => c.info),
  _Papel('infoContainer', (c) => c.infoContainer, (c) => c.info),
  _Papel('outline', (c) => c.outline),
  _Papel('outlineControl', (c) => c.outlineControl),
  _Papel('focusRing', (c) => c.focusRing),
  _Papel('disabledSurface', (c) => c.disabledSurface, (c) => c.onDisabled),
  _Papel('onDisabled', (c) => c.onDisabled),
  _Papel('scrim', (c) => c.scrim),
];

List<_Papel> _papeis(int de, int ate) => _todosOsPapeis.sublist(de, ate);

Prancha pranchaDeCores() {
  if (_todosOsPapeis.length != 38) {
    throw StateError(
      'REPROVA: a prancha de cores lista ${_todosOsPapeis.length} papeis e o '
      'tema declara 38. Papel fora da prancha e papel que ninguem ve mudar.',
    );
  }
  return Prancha(
    arquivo: '01-cores',
    titulo: 'Paleta: os 38 papéis de cor',
    subtitulo: 'BichuCores.claro, de design/tokens.json',
    grupos: <Grupo>[
      Grupo('Preenchimentos da marca', <Peca>[
        _grupoDeCor(
          'Ação (manteiga)',
          'actionFill e a tinta sobre ele',
          _papeis(0, 3),
        ),
        _grupoDeCor('Comunidade (sálvia)', 'communityFill', _papeis(3, 5)),
        _grupoDeCor('Acento (rosa)', 'accentFill', _papeis(5, 7)),
        _grupoDeCor('Primária (bordô)', 'primary e container', _papeis(7, 12)),
      ]),
      Grupo('Superfícies e texto', <Peca>[
        _grupoDeCor(
          'Superfícies',
          'surface, alt, sunken, inverse',
          _papeis(12, 16),
        ),
        _grupoDeCor('Texto', 'primary, secondary, muted', _papeis(16, 20)),
      ]),
      Grupo('Estados', <Peca>[
        _grupoDeCor('Urgência', 'pet perdido', _papeis(20, 24)),
        _grupoDeCor('Erro', 'error e container', _papeis(24, 26)),
        _grupoDeCor('Sucesso', 'success e container', _papeis(26, 28)),
        _grupoDeCor('Aviso', 'warning e container', _papeis(28, 30)),
        _grupoDeCor('Informação', 'info e container', _papeis(30, 32)),
      ]),
      Grupo('Contorno, foco e desabilitado', <Peca>[
        _grupoDeCor(
          'Contornos',
          'outline, outlineControl, focusRing',
          _papeis(32, 35),
        ),
        _grupoDeCor('Desabilitado e véu', 'disabled e scrim', _papeis(35, 38)),
      ]),
    ],
  );
}

// ===========================================================================
// TIPOGRAFIA E MEDIDAS
// ===========================================================================

const List<String> _nomesDaEscala = <String>[
  'displayLg',
  'display',
  'headline',
  'titleLg',
  'title',
  'bodyLg',
  'body',
  'bodySm',
  'labelLg',
  'label',
  'caption',
  'overline',
];

String _fichaDoTipo(BichuTipo t) =>
    '${t.familia} ${t.peso}, ${t.tamanho.toStringAsFixed(0)}/'
    '${t.entrelinha.toStringAsFixed(0)}'
    '${t.espacejamentoEm == 0 ? '' : ', ${t.espacejamentoEm} em'}';

Peca _slotDoTema(String slot, TextStyle? Function(TextTheme t) qual) => Peca(
  nome: 'textTheme.$slot',
  estado: 'slot do Material',
  filho: (contexto) {
    final estilo = qual(Theme.of(contexto).textTheme);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text('Paçoca voltou para casa', style: estilo),
        Text(
          '${estilo?.fontFamily} ${estilo?.fontWeight?.value}, '
          '${estilo?.fontSize?.toStringAsFixed(0)}/'
          '${((estilo?.fontSize ?? 0) * (estilo?.height ?? 0)).toStringAsFixed(0)}',
          style: Theme.of(contexto).textTheme.bodySmall
              ?.copyWith(color: BichuColors.of(contexto).cores.textMuted),
        ),
      ],
    );
  },
);

class _Caixa extends StatelessWidget {
  const _Caixa({required this.rotulo, this.raio = 0, this.sombra, this.borda});

  final String rotulo;
  final double raio;
  final List<BoxShadow>? sombra;
  final double? borda;

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    return Container(
      width: 104,
      height: 64,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: sombra == null ? cores.surfaceSunken : cores.surface,
        borderRadius: BorderRadius.circular(raio),
        border: Border.all(
          color: borda == null ? cores.outline : cores.textPrimary,
          width: borda ?? BichuBorda.hairline,
        ),
        boxShadow: sombra,
      ),
      child: Text(rotulo, style: Theme.of(context).textTheme.bodySmall),
    );
  }
}

Prancha pranchaDeTipografia() {
  if (_nomesDaEscala.length != BichuEscalaDeTipo.todos.length) {
    throw StateError(
      'REPROVA: a prancha nomeia ${_nomesDaEscala.length} tipos e a escala '
      'tem ${BichuEscalaDeTipo.todos.length}.',
    );
  }
  return Prancha(
    arquivo: '02-tipografia-e-medidas',
    titulo: 'Tipografia e medidas',
    subtitulo: 'BichuEscalaDeTipo, BichuEspaco, BichuRaio, BichuSombra',
    grupos: <Grupo>[
      Grupo('A escala de tipo (12 entradas)', <Peca>[
        for (var i = 0; i < _nomesDaEscala.length; i++)
          Peca(
            nome: _nomesDaEscala[i],
            estado: _fichaDoTipo(BichuEscalaDeTipo.todos[i]),
            filho: (contexto) => Text(
              i < 3 ? 'Paçoca voltou' : 'Paçoca voltou para casa ontem',
              style: BichuTipografia.estilo(
                BichuEscalaDeTipo.todos[i],
                BichuColors.of(contexto).cores.textPrimary,
              ),
            ),
          ),
      ]),
      Grupo('O que o tema entrega em cada slot do Material', <Peca>[
        _slotDoTema('displayLarge', (t) => t.displayLarge),
        _slotDoTema('displayMedium', (t) => t.displayMedium),
        _slotDoTema('displaySmall', (t) => t.displaySmall),
        _slotDoTema('headlineLarge', (t) => t.headlineLarge),
        _slotDoTema('headlineMedium', (t) => t.headlineMedium),
        _slotDoTema('headlineSmall', (t) => t.headlineSmall),
        _slotDoTema('titleLarge', (t) => t.titleLarge),
        _slotDoTema('titleMedium', (t) => t.titleMedium),
        _slotDoTema('titleSmall', (t) => t.titleSmall),
        _slotDoTema('bodyLarge', (t) => t.bodyLarge),
        _slotDoTema('bodyMedium', (t) => t.bodyMedium),
        _slotDoTema('bodySmall', (t) => t.bodySmall),
        _slotDoTema('labelLarge', (t) => t.labelLarge),
        _slotDoTema('labelMedium', (t) => t.labelMedium),
        _slotDoTema('labelSmall', (t) => t.labelSmall),
      ]),
      Grupo('Espaço, raio, borda e sombra', <Peca>[
        Peca(
          nome: 'BichuEspaco',
          estado: 'e1 a e16 (4 a 64)',
          filho: (contexto) {
            final cores = BichuColors.of(contexto).cores;
            const passos = <double>[
              BichuEspaco.e1,
              BichuEspaco.e2,
              BichuEspaco.e3,
              BichuEspaco.e4,
              BichuEspaco.e5,
              BichuEspaco.e6,
              BichuEspaco.e8,
              BichuEspaco.e10,
              BichuEspaco.e12,
              BichuEspaco.e16,
            ];
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                for (final passo in passos)
                  Padding(
                    padding: const EdgeInsets.only(bottom: BichuEspaco.e1),
                    child: Row(
                      children: <Widget>[
                        SizedBox(
                          width: 32,
                          child: Text(
                            passo.toStringAsFixed(0),
                            style: Theme.of(contexto).textTheme.bodySmall,
                          ),
                        ),
                        Container(
                          width: passo,
                          height: 16,
                          color: cores.primary,
                        ),
                      ],
                    ),
                  ),
              ],
            );
          },
        ),
        Peca(
          nome: 'BichuRaio',
          estado: 'sm 8, md 12, lg 16, xl 24, full',
          filho: (_) => const Wrap(
            spacing: BichuEspaco.e3,
            runSpacing: BichuEspaco.e3,
            children: <Widget>[
              _Caixa(rotulo: 'sm 8', raio: BichuRaio.sm),
              _Caixa(rotulo: 'md 12', raio: BichuRaio.md),
              _Caixa(rotulo: 'lg 16', raio: BichuRaio.lg),
              _Caixa(rotulo: 'xl 24', raio: BichuRaio.xl),
              _Caixa(rotulo: 'full', raio: BichuRaio.full),
            ],
          ),
        ),
        Peca(
          nome: 'BichuBorda',
          estado: 'hairline 1, medium 2, thick 3',
          filho: (_) => const Wrap(
            spacing: BichuEspaco.e3,
            children: <Widget>[
              _Caixa(
                rotulo: 'hairline 1',
                raio: BichuRaio.md,
                borda: BichuBorda.hairline,
              ),
              _Caixa(
                rotulo: 'medium 2',
                raio: BichuRaio.md,
                borda: BichuBorda.medium,
              ),
              _Caixa(
                rotulo: 'thick 3',
                raio: BichuRaio.md,
                borda: BichuBorda.thick,
              ),
            ],
          ),
        ),
        Peca(
          nome: 'BichuSombra',
          estado: 'sm, md, lg',
          filho: (_) => const Padding(
            padding: EdgeInsets.symmetric(vertical: BichuEspaco.e4),
            child: Wrap(
              spacing: BichuEspaco.e4,
              children: <Widget>[
                _Caixa(
                  rotulo: 'sm',
                  raio: BichuRaio.md,
                  sombra: BichuSombra.sm,
                ),
                _Caixa(
                  rotulo: 'md',
                  raio: BichuRaio.md,
                  sombra: BichuSombra.md,
                ),
                _Caixa(
                  rotulo: 'lg',
                  raio: BichuRaio.md,
                  sombra: BichuSombra.lg,
                ),
              ],
            ),
          ),
        ),
      ]),
    ],
  );
}

// ===========================================================================
// SELECAO, CHIPS E CONTROLES DO TEMA
// ===========================================================================

Prancha pranchaDeControlesDoTema() => Prancha(
  arquivo: '06-controles-e-superficies-do-tema',
  titulo: 'Controles e superfícies do tema',
  subtitulo: 'Material vestido por BichuTheme; sem componente próprio',
  grupos: <Grupo>[
    Grupo('Chips (chipTheme)', <Peca>[
      Peca(
        nome: 'Chip',
        estado: 'repouso',
        nota: 'tema',
        filho: (_) => const Wrap(
          spacing: BichuEspaco.e2,
          children: <Widget>[
            Chip(label: Text('Cachorro')),
            Chip(label: Text('Porte médio')),
            Chip(
              avatar: Icon(Icons.place_outlined, size: 18),
              label: Text('Pinheiros'),
            ),
          ],
        ),
      ),
      Peca(
        nome: 'FilterChip',
        estado: 'solto e marcado',
        nota: 'tema',
        filho: (_) => Wrap(
          spacing: BichuEspaco.e2,
          children: <Widget>[
            FilterChip(
              label: const Text('Gatos'),
              selected: false,
              onSelected: (_) {},
            ),
            FilterChip(
              label: const Text('Cachorros'),
              selected: true,
              onSelected: (_) {},
            ),
            const FilterChip(
              label: Text('Desabilitado'),
              selected: false,
              onSelected: null,
            ),
          ],
        ),
      ),
      Peca(
        nome: 'ChoiceChip',
        estado: 'solto e escolhido',
        nota: 'tema',
        filho: (_) => Wrap(
          spacing: BichuEspaco.e2,
          children: <Widget>[
            ChoiceChip(
              label: const Text('Perto'),
              selected: true,
              onSelected: (_) {},
            ),
            ChoiceChip(
              label: const Text('Recentes'),
              selected: false,
              onSelected: (_) {},
            ),
          ],
        ),
      ),
      Peca(
        nome: 'InputChip',
        estado: 'com apagar',
        nota: 'tema',
        filho: (_) => Wrap(
          spacing: BichuEspaco.e2,
          children: <Widget>[
            InputChip(label: const Text('Veterinário'), onDeleted: _nada),
          ],
        ),
      ),
    ]),
    Grupo('Marcar e alternar (padrão do Material 3)', <Peca>[
      Peca(
        nome: 'Checkbox',
        estado: 'solto, marcado, desabilitado',
        nota: 'tema: sem checkboxTheme, sai do colorScheme',
        filho: (_) => Row(
          children: <Widget>[
            Checkbox(value: false, onChanged: (_) {}),
            Checkbox(value: true, onChanged: (_) {}),
            const Checkbox(value: false, onChanged: null),
            const Checkbox(value: true, onChanged: null),
          ],
        ),
      ),
      Peca(
        nome: 'CheckboxListTile',
        estado: 'marcado',
        nota: 'tema',
        sangra: true,
        filho: (_) => CheckboxListTile(
          value: true,
          onChanged: (_) {},
          controlAffinity: ListTileControlAffinity.leading,
          title: const Text('Li e aceito os termos de uso'),
        ),
      ),
      Peca(
        nome: 'Radio',
        estado: 'solto, escolhido, desabilitado',
        nota: 'tema: sem radioTheme',
        filho: (_) => RadioGroup<int>(
          groupValue: 1,
          onChanged: (_) {},
          child: const Row(
            children: <Widget>[
              Radio<int>(value: 0),
              Radio<int>(value: 1),
              Radio<int>(value: 2, enabled: false),
            ],
          ),
        ),
      ),
      Peca(
        nome: 'Switch',
        estado: 'desligado, ligado, desabilitado',
        nota: 'tema: sem switchTheme',
        filho: (_) => Row(
          children: <Widget>[
            Switch(value: false, onChanged: (_) {}),
            Switch(value: true, onChanged: (_) {}),
            const Switch(value: false, onChanged: null),
            const Switch(value: true, onChanged: null),
          ],
        ),
      ),
      Peca(
        nome: 'SwitchListTile',
        estado: 'ligado',
        nota: 'tema',
        sangra: true,
        filho: (_) => SwitchListTile(
          value: true,
          onChanged: (_) {},
          title: const Text('Avisos de pet perdido perto'),
          subtitle: const Text('Até 5 km de onde você está'),
        ),
      ),
    ]),
    Grupo('Superfícies', <Peca>[
      Peca(
        nome: 'Card',
        estado: 'repouso',
        nota: 'tema: cardTheme, raio lg, fio de 1',
        filho: (contexto) => Card(
          margin: EdgeInsets.zero,
          child: Padding(
            padding: const EdgeInsets.all(BichuEspaco.e4),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  'Feira de adoção na praça',
                  style: Theme.of(contexto).textTheme.titleMedium,
                ),
                const SizedBox(height: BichuEspaco.e1),
                Text(
                  'Sábado, 9h, Praça Benedito Calixto',
                  style: Theme.of(contexto).textTheme.bodyMedium,
                ),
              ],
            ),
          ),
        ),
      ),
      Peca(
        nome: 'ListTile',
        estado: 'uma e duas linhas',
        nota: 'tema: listTileTheme',
        sangra: true,
        filho: (_) => Column(
          children: <Widget>[
            ListTile(
              leading: const Icon(Icons.pets_outlined),
              title: const Text('Meus pets'),
              trailing: const Icon(Icons.chevron_right),
              onTap: _nada,
            ),
            ListTile(
              leading: const Icon(Icons.place_outlined),
              title: const Text('Clínica Vila Bichos'),
              subtitle: const Text('Rua dos Pinheiros, 410'),
              onTap: _nada,
            ),
          ],
        ),
      ),
      Peca(
        nome: 'Divider',
        estado: 'repouso',
        nota: 'tema: dividerTheme',
        filho: (_) => const Divider(),
      ),
    ]),
    Grupo('Progresso', <Peca>[
      Peca(
        nome: 'CircularProgressIndicator',
        estado: 'indeterminado',
        solta: true,
        nota: 'tema',
        filho: (_) => const SizedBox(
          height: 40,
          width: 40,
          child: CircularProgressIndicator(),
        ),
      ),
      Peca(
        nome: 'LinearProgressIndicator',
        estado: 'determinado, 60%',
        nota: 'tema',
        filho: (_) => const LinearProgressIndicator(value: 0.6),
      ),
    ]),
  ],
);

// ===========================================================================
// BARRAS DO TEMA
// ===========================================================================

Widget _barraDeBaixo(
  int selecionado, {
  bool comDistintivos = false,
  bool daMarca = false,
}) {
  final visiveis = CascaComAbas.visiveisEm(CascaComAbas.configuracao);
  int? naoLidas(DestinoDeNavegacao d) {
    if (!comDistintivos) return null;
    switch (d.campoSemantico) {
      case CampoSemantico.animal:
        return 2;
      case CampoSemantico.conversa:
        return 12;
      case CampoSemantico.comunidade:
      case CampoSemantico.publicacao:
      case CampoSemantico.compra:
      case CampoSemantico.conta:
        return null;
    }
  }

  return NavigationBar(
    selectedIndex: selecionado,
    onDestinationSelected: (_) {},
    destinations: <Widget>[
      for (final destino in visiveis)
        NavigationDestination(
          icon: DistintivoDaAba(
            glifo: daMarca
                ? _arteDaMarca(destino, selecionado: false)
                : Icon(destino.icone),
            naoLidas: naoLidas(destino),
          ),
          selectedIcon: DistintivoDaAba(
            glifo: daMarca
                ? _arteDaMarca(destino, selecionado: true)
                : Icon(destino.iconeSelecionado),
            naoLidas: naoLidas(destino),
          ),
          label: destino.rotulo,
        ),
    ],
  );
}

/// A arte da marca de um slot, pela MESMA funcao que a `BarraDeBaixo` usa
/// quando a bancada liga `iconesDaMarcaNaBarra`. A chave fica ligada so
/// enquanto esta funcao roda.
Widget _arteDaMarca(DestinoDeNavegacao destino, {required bool selecionado}) {
  final antes = BancadaDePrevia.iconesDaMarcaNaBarra;
  BancadaDePrevia.iconesDaMarcaNaBarra = true;
  try {
    return BarraDeBaixo.arteDaAba(destino, selecionado: selecionado);
  } finally {
    BancadaDePrevia.iconesDaMarcaNaBarra = antes;
  }
}

List<Peca> pecasDasBarrasDoTema() {
  final visiveis = CascaComAbas.visiveisEm(CascaComAbas.configuracao);
  return <Peca>[
    Peca(
      nome: 'AppBar',
      estado: 'título e voltar',
      nota: 'tema: appBarTheme',
      sangra: true,
      altura: 56,
      filho: (_) => AppBar(
        automaticallyImplyLeading: false,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: _nada,
        ),
        title: const Text('Dados do pet'),
      ),
    ),
    Peca(
      nome: 'AppBar',
      estado: 'título e ações',
      nota: 'tema: appBarTheme',
      sangra: true,
      altura: 56,
      filho: (_) => AppBar(
        automaticallyImplyLeading: false,
        title: const Text('Mural'),
        actions: <Widget>[
          IconButton(
            icon: const Icon(Icons.notifications_outlined),
            onPressed: _nada,
          ),
        ],
      ),
    ),
    for (var i = 0; i < visiveis.length; i++)
      Peca(
        nome: 'NavigationBar',
        estado: '${visiveis[i].rotulo} selecionada',
        nota: i == 0
            ? 'tema: navigationBarTheme, com os destinos e os glifos de '
                  'CascaComAbas.destinos. A BarraDeBaixo real (que lê o Escopo) '
                  'está nas telas.'
            : null,
        sangra: true,
        filho: (_) => _barraDeBaixo(i),
      ),
    Peca(
      nome: 'NavigationBar',
      estado: 'com DistintivoDaAba (2 e 9+)',
      nota: 'DistintivoDaAba de lib/telas/casca_com_abas.dart',
      sangra: true,
      filho: (_) => _barraDeBaixo(2, comDistintivos: true),
    ),
    // SO NA DIRECAO NOVA: a mesma barra com os cinco icones da marca, para o
    // cliente comparar com a de glifos. O retrato `hoje` nao ganha peca.
    if (direcaoPedida != 'hoje') ...<Peca>[
      for (var i = 0; i < visiveis.length; i++)
        Peca(
          nome: 'NavigationBar, ícones da marca',
          estado: '${visiveis[i].rotulo} selecionada',
          nota: i == 0
              ? 'COMPARAÇÃO: a mesma barra com IconeDaBarra no lugar do glifo '
                    'do Material. Não é a barra das telas.'
              : null,
          sangra: true,
          filho: (_) => _barraDeBaixo(i, daMarca: true),
        ),
      Peca(
        nome: 'NavigationBar, ícones da marca',
        estado: 'com DistintivoDaAba (2 e 9+)',
        sangra: true,
        filho: (_) => _barraDeBaixo(2, comDistintivos: true, daMarca: true),
      ),
    ],
  ];
}
