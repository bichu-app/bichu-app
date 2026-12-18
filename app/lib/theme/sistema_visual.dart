import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'bichu_colors.dart';
import 'bichu_tokens.g.dart';

/// O VISUAL DO APP, aprovado pelo cliente em 17/12/2026: *"agora sim, ficou
/// maravilhoso, pode seguir"*.
///
/// Barra de topo carmim com tinta marfim (onda nas telas de aba, reta nas
/// internas), cena ilustrada de borda a borda com bainha em onda carmim,
/// pagina neutra, cartoes brancos de raio 16 com sombra, campo branco com
/// borda de 1 dp e rotulo carmim acima, foco carmim de 3 dp com anel
/// manteiga, uma so cor de acao principal (manteiga com tinta escura),
/// secundario contornado em carmim, erro em brasa.
///
/// COMO ELE CHEGA EM TODA TELA SEM TOCAR EM TODA TELA. As telas leem cor por
/// PAPEL (`cores.primary`, `cores.surface`, `cores.outlineControl`...). O
/// visual e, antes de tudo, OUTRA TABELA DE PAPEIS ([cores]): a superficie de
/// cartao, folha e campo vira o papel branco sobre uma pagina neutra, o cinza
/// de controle vira o carmim de estrutura e o cinza rebaixado vira o marfim.
/// Depois vem o que papel nenhum alcanca: os temas de componente ([tema]) e
/// os widgets que tem desenho proprio, que leem esta classe por
/// [SistemaVisual.de].
///
/// AS CORES. Os 38 papeis de `design/tokens.json` (`cor.claro`, `cor.escuro`)
/// sao lidos tambem pelo site e pelo painel e NAO mudam. O que so o app usa
/// mora no grupo `app.cor` ([BichuCoresDoApp]). Nenhum valor solto aqui.
///
/// O APP E SO CLARO. Decisao do cliente de 18/12/2026: *"nao vamos ter a
/// versao escura, force para ser sempre a versao clara"*. `app.dart` fixa
/// `ThemeMode.light` e nao passa `darkTheme`: o modo escuro do celular nao
/// chega a tela.
///
/// O TEMA ESCURO CONTINUA NO CODIGO, DESLIGADO. O portao de acessibilidade
/// (`test/a11y`, vindo da development) mede os widgets reais tambem sob
/// `BichuTheme.escuro`, e as iscas dele provam defeitos que so existem no
/// escuro. Tirar o tema seria tirar metade daquele portao. A contraparte
/// escura foi desenhada em 17/12/2026 pelas regras do guia (paragrafos 6.3,
/// 6.6 e 9.3) e nunca foi aprovada. O que muda nela, e por que:
///
/// 1. Sem sombra (paragrafo 9.3). O cartao se separa da pagina por uma borda
///    de 1 dp na linha (`outline`), como o cartao de hoje no escuro.
/// 2. A estrutura e o carmim claro `primary` do escuro (raspberry.300), e a
///    tinta sobre ele e escura (`on-primary`).
/// 3. A barra de topo e o carmim um degrau mais fundo (raspberry.800), com a
///    mesma tinta marfim.
/// 4. O icone da aba escolhida, dentro da pilula manteiga, vai para a tinta
///    escura `on-action-fill`: o carmim claro sobre a manteiga mede 1,15:1.
@immutable
class SistemaVisual {
  const SistemaVisual._({
    required this.escuro,
    required this.pagina,
    required this.papel,
    required this.suave,
    required this.linha,
    required this.estrutura,
    required this.sobreEstrutura,
    required this.barra,
    required this.sobreBarra,
    required this.fundoDaCena,
    required this.snackbar,
    required this.manteiga,
    required this.sobreManteiga,
    required this.carmim,
    required this.sobreCarmim,
    required this.carmimSuave,
    required this.sobreCarmimSuave,
    required this.iconeDaAbaEscolhida,
  });

  factory SistemaVisual._para(
    BichuCores c,
    BichuCoresDoApp app, {
    required bool escuro,
  }) {
    return SistemaVisual._(
      escuro: escuro,
      pagina: app.pagina,
      papel: app.papel,
      suave: app.suave,
      linha: app.linha,
      estrutura: c.primary,
      sobreEstrutura: app.sobreEstrutura,
      barra: app.barra,
      sobreBarra: app.sobreBarra,
      fundoDaCena: app.fundoDaCena,
      snackbar: app.snackbar,
      manteiga: c.actionFillRawDoNotUseAsText,
      sobreManteiga: c.onActionFill,
      carmim: c.primary,
      sobreCarmim: c.onPrimary,
      carmimSuave: c.primaryContainer,
      sobreCarmimSuave: c.onPrimaryContainer,
      // No claro o carmim sobre a manteiga mede 4,45:1 (icone pede 3). No
      // escuro o carmim claro mede 1,15:1, e o icone vai para a tinta escura.
      iconeDaAbaEscolhida: escuro ? c.onActionFill : c.primary,
    );
  }

  static final SistemaVisual claro = SistemaVisual._para(
    BichuCores.claro,
    BichuCoresDoApp.claro,
    escuro: false,
  );

  static final SistemaVisual temaEscuro = SistemaVisual._para(
    BichuCores.escuro,
    BichuCoresDoApp.escuro,
    escuro: true,
  );

  /// O visual do tema em vigor no [context].
  static SistemaVisual de(BuildContext context) =>
      BichuColors.of(context).escuro ? temaEscuro : claro;

  /// Verdadeiro no tema escuro.
  final bool escuro;

  /// O fundo de pagina.
  final Color pagina;

  /// Cartao, folha, dialogo, campo, barra de baixo.
  final Color papel;

  /// O fundo suave: vaga de foto vazia, pastilha passiva, valor copiavel.
  final Color suave;

  /// A linha fina: divisoria, alca, contorno passivo, e a borda do cartao no
  /// escuro.
  final Color linha;

  /// A cor de ESTRUTURA: borda e rotulo de campo, secundario, link,
  /// escolhido, titulo do estado vazio.
  final Color estrutura;

  /// A tinta sobre a [estrutura] cheia.
  final Color sobreEstrutura;

  /// A barra de topo, a faixa da barra de status, a onda e a bainha.
  final Color barra;

  /// A tinta sobre a [barra].
  final Color sobreBarra;

  /// O que aparece atras da ilustracao onde o arquivo e transparente.
  final Color fundoDaCena;

  /// O fundo do snackbar.
  final Color snackbar;

  /// A acao principal, e o anel de fora do foco do campo.
  final Color manteiga;

  /// A tinta sobre a [manteiga].
  final Color sobreManteiga;

  /// O carmim cheio do contador de notificacao, do ponto de nao lida e do
  /// coracao curtido.
  final Color carmim;
  final Color sobreCarmim;

  /// O carmim suave do selo "Perdido".
  final Color carmimSuave;
  final Color sobreCarmimSuave;

  /// O icone da aba escolhida, dentro da pilula manteiga.
  final Color iconeDaAbaEscolhida;

  // -------------------------------------------------------------------------
  // A tabela de papeis.
  // -------------------------------------------------------------------------

  /// O conjunto de cores do tema claro do app.
  static BichuColors get bichuClaro => BichuColors(
    cores: cores(BichuCores.claro, BichuCoresDoApp.claro),
    escuro: false,
  );

  /// O conjunto de cores do tema escuro do app.
  static BichuColors get bichuEscuro => BichuColors(
    cores: cores(BichuCores.escuro, BichuCoresDoApp.escuro),
    escuro: true,
  );

  /// Os 38 papeis, com os que mudam comentados. Os outros passam como estao.
  static BichuCores cores(BichuCores c, BichuCoresDoApp app) {
    return BichuCores(
      actionFillRawDoNotUseAsText: c.actionFillRawDoNotUseAsText,
      actionFillPressedRawDoNotUseAsText: c.actionFillPressedRawDoNotUseAsText,
      onActionFill: c.onActionFill,
      communityFillRawDoNotUseAsText: c.communityFillRawDoNotUseAsText,
      onCommunityFill: c.onCommunityFill,
      accentFillRawDoNotUseAsText: c.accentFillRawDoNotUseAsText,
      onAccentFill: c.onAccentFill,
      // A cor de marca em link, secundario, selecao e andamento: o carmim.
      primary: c.primary,
      primaryPressed: c.primaryPressed,
      onPrimary: app.sobreEstrutura,
      // O fundo suave que acompanhava o carmim vira o par suave e carmim. O
      // carmim suave de verdade continua em [carmimSuave].
      primaryContainer: app.suave,
      onPrimaryContainer: c.primary,
      // Cartao, folha, barra de baixo e campo: o PAPEL. A pagina fica em
      // [pagina].
      surface: app.papel,
      // O rebaixado e o alternativo eram cinza: o fundo SUAVE.
      surfaceAlt: app.suave,
      surfaceSunken: app.suave,
      surfaceInverse: c.surfaceInverse,
      textPrimary: c.textPrimary,
      textSecondary: c.textSecondary,
      textMuted: c.textMuted,
      textOnInverse: c.textOnInverse,
      urgency: c.urgency,
      onUrgency: c.onUrgency,
      urgencyContainer: c.urgencyContainer,
      onUrgencyContainer: c.onUrgencyContainer,
      error: c.error,
      errorContainer: c.errorContainer,
      success: c.success,
      successContainer: c.successContainer,
      warning: c.warning,
      warningContainer: app.suave,
      info: c.info,
      // O fundo informativo tambem e o SUAVE: e o mesmo papel da faixa
      // informativa (`FaixaDeAviso`), e o azul frio do guia era a unica cor
      // fria da tela da conversa. O `info` (a tinta) continua o do guia.
      infoContainer: app.suave,
      // A linha fina (divisoria, contorno passivo, alca).
      outline: app.linha,
      // A borda de controle (campo, seletor, ladrilho, caixa de marcar): o
      // CARMIM de estrutura.
      outlineControl: c.primary,
      focusRing: c.focusRing,
      // O desabilitado e o neutro do guia, nos dois temas.
      disabledSurface: c.disabledSurface,
      onDisabled: c.onDisabled,
      scrim: c.scrim,
    );
  }

  // -------------------------------------------------------------------------
  // Peca por peca.
  // -------------------------------------------------------------------------

  /// A sombra `sm` do cartao, ou nulo no escuro (paragrafo 9.3 do guia).
  List<BoxShadow>? get sombraDeCartaoOuNada => escuro ? null : BichuSombra.sm;

  /// A borda do cartao: nula no claro (quem separa e a sombra), a linha de
  /// 1 dp no escuro.
  BoxBorder? get bordaDeCartao =>
      escuro ? Border.all(color: linha, width: BichuBorda.hairline) : null;

  /// A BARRA DE NAVEGACAO DO SISTEMA (Android), embaixo da tela: no papel da
  /// barra de baixo, com os icones escuros. Fixa, e nao lida do modo do
  /// celular: o app e so claro (decisao de 18/12/2026).
  ///
  /// So os campos da barra de NAVEGACAO: os da barra de STATUS ficam nulos,
  /// porque quem os decide e a barra de topo de cada tela (o `AppBar` carmim
  /// pede icone claro), e um valor aqui valeria tambem para a tela sem barra
  /// de topo, como o leitor de QR.
  SystemUiOverlayStyle get barraDeNavegacaoDoSistema => SystemUiOverlayStyle(
    systemNavigationBarColor: papel,
    systemNavigationBarIconBrightness: Brightness.dark,
  );

  /// A sombra `md` do token virada PARA CIMA: a da barra de baixo. Nula no
  /// escuro, onde a barra leva uma linha em cima.
  List<BoxShadow>? get sombraParaCima => escuro
      ? null
      : <BoxShadow>[
          for (final s in BichuSombra.md)
            BoxShadow(
              color: s.color,
              blurRadius: s.blurRadius,
              spreadRadius: s.spreadRadius,
              offset: Offset(s.offset.dx, -s.offset.dy),
            ),
        ];

  /// O aro do contador da barra de baixo: o glifo da aba escolhida e o
  /// contador colavam, e um aro de 2 dp no papel da barra separa. Pintado
  /// por fora (sombra sem desfoque), nao muda a medida do contador.
  List<BoxShadow> get aroDoContador => <BoxShadow>[
    BoxShadow(color: papel, spreadRadius: BichuBorda.medium),
  ];

  /// O CARTAO DO SISTEMA, a partir da decoracao que a tela desenhava antes.
  ///
  /// Devolve o mesmo retangulo no PAPEL, sem o contorno de antes: no claro
  /// com a sombra `sm`, no escuro com a linha de 1 dp.
  ///
  /// [manterCor] guarda a cor de antes quando ela diz alguma coisa (a
  /// avaliacao que e minha, o fundo branco do QR). [semSombra] serve para o
  /// retangulo que mora DENTRO de um recorte, onde a sombra seria cortada:
  /// quem pinta a sombra e [sombraDeCartao], por fora.
  BoxDecoration cartaoDe(
    BoxDecoration antes, {
    bool manterCor = false,
    bool semSombra = false,
  }) {
    return BoxDecoration(
      color: manterCor || semSombra ? antes.color : papel,
      image: antes.image,
      gradient: antes.gradient,
      shape: antes.shape,
      borderRadius: antes.borderRadius,
      border: bordaDeCartao,
      boxShadow: semSombra ? null : sombraDeCartaoOuNada,
    );
  }

  /// O FUNDO SUAVE DO SISTEMA, a partir da decoracao de antes: o mesmo
  /// retangulo no [suave] e sem contorno.
  BoxDecoration suaveDe(BoxDecoration antes) {
    return BoxDecoration(
      color: suave,
      shape: antes.shape,
      borderRadius: antes.borderRadius,
    );
  }

  /// A sombra `sm` do cartao, pintada POR FORA de um filho que se recorta
  /// (`ClipRRect`, `Material` com `clipBehavior`). No escuro devolve o filho:
  /// a borda vem de [cartaoDe], por dentro.
  Widget sombraDeCartao(Widget filho, {double raio = BichuRaio.lg}) {
    if (escuro) return filho;
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(raio),
        boxShadow: BichuSombra.sm,
      ),
      child: filho,
    );
  }

  /// A sombra `md` do botao flutuante: ele passa por cima de cartao branco,
  /// e sem sombra a manteiga parece colada no cartao. No escuro a manteiga
  /// ja se separa do papel (9,14:1) e a sombra nao entra.
  Widget sombraDeFlutuante(Widget filho) {
    if (escuro) return filho;
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(BichuRaio.lg),
        boxShadow: BichuSombra.md,
      ),
      child: filho,
    );
  }

  /// A ACAO COMPACTA de um cartao de aviso: o botao de texto alinhado a
  /// esquerda com o texto do cartao, sem o recuo lateral do `TextButton`, com
  /// um icone na frente quando ha um. O alvo de toque continua em 48 dp.
  static Widget acaoCompacta({
    required String rotulo,
    required VoidCallback? aoTocar,
    IconData? icone,
  }) {
    final estilo = TextButton.styleFrom(
      padding: EdgeInsets.zero,
      minimumSize: const Size(0, BichuAlvoDeToque.min),
      alignment: Alignment.centerLeft,
    );
    if (icone == null) {
      return TextButton(onPressed: aoTocar, style: estilo, child: Text(rotulo));
    }
    return TextButton.icon(
      onPressed: aoTocar,
      icon: Icon(icone, size: BichuEspaco.e5),
      label: Text(rotulo),
      style: estilo,
    );
  }

  // -------------------------------------------------------------------------
  // Os temas de componente que papel nenhum alcanca.
  // -------------------------------------------------------------------------

  /// O tema do app, a partir do tema montado com a tabela de [cores].
  ThemeData tema(ThemeData base) {
    final c = base.extension<BichuColors>()!.cores;
    final textos = base.textTheme;

    // A forma de tudo que se escolhe dentro do calendario e do relogio: o
    // raio `md`, o mesmo do campo, do chip e do ladrilho.
    final formaDoDia = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(BichuRaio.md),
    );
    // Os dois botoes de baixo do calendario e do relogio. O Material os monta
    // como `TextButton`; aqui eles recebem o desenho do secundario e do
    // primario do sistema. A faixa de acoes do calendario tem 52 dp e nao
    // estica: o DESENHO do botao fica com 40 dp para sobrar respiro ate a
    // borda do dialogo, e o ALVO de toque continua em 48 dp
    // (`MaterialTapTargetSize.padded`).
    final baseDeFolha = ButtonStyle(
      textStyle: WidgetStatePropertyAll<TextStyle?>(textos.labelLarge),
      tapTargetSize: MaterialTapTargetSize.padded,
      minimumSize: const WidgetStatePropertyAll<Size>(
        Size(BichuEspaco.e16 + BichuEspaco.e6, BichuEspaco.e8 + BichuEspaco.e2),
      ),
      padding: const WidgetStatePropertyAll<EdgeInsetsGeometry>(
        EdgeInsets.symmetric(horizontal: BichuEspaco.e5),
      ),
      shape: WidgetStatePropertyAll<OutlinedBorder>(formaDoDia),
    );
    final secundarioDeFolha = baseDeFolha.copyWith(
      foregroundColor: WidgetStatePropertyAll<Color>(estrutura),
      backgroundColor: WidgetStatePropertyAll<Color>(papel),
      side: WidgetStatePropertyAll<BorderSide>(
        BorderSide(color: estrutura, width: BichuBorda.medium),
      ),
    );
    final primarioDeFolha = baseDeFolha.copyWith(
      foregroundColor: WidgetStatePropertyAll<Color>(sobreManteiga),
      backgroundColor: WidgetStatePropertyAll<Color>(manteiga),
    );

    // Folha, dialogo e menu: no claro o papel se separa pela sombra que o
    // Material ja pinta; no escuro leva a linha de 1 dp.
    final ladoDaPeca = escuro
        ? BorderSide(color: linha, width: BichuBorda.hairline)
        : BorderSide.none;

    return base.copyWith(
      // O cursor e as alcas de selecao fazem parte do FOCO: carmim.
      textSelectionTheme: TextSelectionThemeData(
        cursorColor: c.focusRing,
        selectionHandleColor: c.focusRing,
        selectionColor: manteiga,
      ),

      // Cartao de papel, raio 16, sem contorno no claro. A sombra `sm` nao
      // cabe no `CardTheme` (ele so conhece a elevacao do Material); quem
      // desenha cartao no app usa `BoxDecoration`, e pega a sombra de
      // [cartaoDe].
      cardTheme: base.cardTheme.copyWith(
        color: papel,
        // Para quem usar o `Card` do Material, a elevacao 1 com a tinta da
        // sombra do token e o mais perto da sombra `sm` que o tema alcanca.
        // No escuro, sem sombra e com a linha.
        elevation: escuro ? 0 : 1,
        shadowColor: c.textPrimary,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.lg),
          side: ladoDaPeca,
        ),
      ),

      // Barra de baixo: papel, pilula manteiga no escolhido, rotulo do
      // escolhido em carmim, os outros na tinta secundaria.
      navigationBarTheme: base.navigationBarTheme.copyWith(
        backgroundColor: papel,
        indicatorColor: manteiga,
        labelTextStyle: WidgetStateProperty.resolveWith((estados) {
          final escolhido = estados.contains(WidgetState.selected);
          return textos.labelMedium?.copyWith(
            color: escolhido ? estrutura : c.textSecondary,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((estados) {
          final escolhido = estados.contains(WidgetState.selected);
          return IconThemeData(
            color: escolhido ? iconeDaAbaEscolhida : c.textSecondary,
            size: 24,
          );
        }),
      ),

      // Folha: papel, cantos de 24, UMA alca, na cor da linha (paragrafo
      // 11.9 do guia).
      bottomSheetTheme: base.bottomSheetTheme.copyWith(
        backgroundColor: papel,
        dragHandleColor: linha,
        dragHandleSize: const Size(
          BichuEspaco.e8 + BichuEspaco.e1,
          BichuEspaco.e1,
        ),
      ),

      dialogTheme: DialogThemeData(
        backgroundColor: papel,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.lg),
          side: ladoDaPeca,
        ),
        // O titulo de tudo que abre por cima (folha e dialogo) e o mesmo:
        // `title-large` na tinta de texto.
        titleTextStyle: textos.titleLarge,
        contentTextStyle: textos.bodyLarge?.copyWith(color: c.textSecondary),
      ),

      popupMenuTheme: PopupMenuThemeData(
        color: papel,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.md),
          side: ladoDaPeca,
        ),
        textStyle: textos.bodyLarge,
      ),

      // Snackbar: fundo carmim pressionado (raspberry.800) com tinta marfim,
      // mensagem e acao. A acao NAO e manteiga: manteiga e so preenchimento
      // (paragrafo 6.3 do guia, `nunca-texto` em tokens.json), e texto
      // manteiga e o erro que a trava A existe para impedir.
      snackBarTheme: base.snackBarTheme.copyWith(
        backgroundColor: snackbar,
        contentTextStyle: textos.bodyLarge?.copyWith(color: sobreBarra),
        actionTextColor: sobreBarra,
        closeIconColor: sobreBarra,
      ),

      // Chip: nao escolhido no papel com borda carmim; escolhido cheio de
      // carmim, com a tinta sobre ele e o conferido.
      chipTheme: base.chipTheme.copyWith(
        backgroundColor: papel,
        selectedColor: estrutura,
        checkmarkColor: sobreEstrutura,
        showCheckmark: true,
        // A tinta do rotulo segue o ESTADO: `FilterChip` marcado le
        // `labelStyle`, e nao `secondaryLabelStyle`.
        labelStyle: textos.labelMedium?.copyWith(
          color: WidgetStateColor.resolveWith((estados) {
            if (estados.contains(WidgetState.disabled)) return c.onDisabled;
            return estados.contains(WidgetState.selected)
                ? sobreEstrutura
                : estrutura;
          }),
        ),
        secondaryLabelStyle: textos.labelMedium?.copyWith(
          color: sobreEstrutura,
        ),
        side: BorderSide(color: estrutura, width: BichuBorda.hairline),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.md),
        ),
      ),

      // Calendario e relogio, vestidos por inteiro: papel, raio 16,
      // cabecalho carmim, dia e hora escolhidos em carmim com a tinta sobre
      // ele, a forma dos dias no raio `md` dos controles (e nao o disco do
      // Material), dias fora do intervalo na tinta de desabilitado e os dois
      // botoes de baixo no sistema: secundario contornado e primario
      // manteiga.
      datePickerTheme: DatePickerThemeData(
        backgroundColor: papel,
        surfaceTintColor: Colors.transparent,
        headerBackgroundColor: barra,
        headerForegroundColor: sobreBarra,
        headerHelpStyle: textos.labelLarge,
        weekdayStyle: textos.labelMedium?.copyWith(color: c.textSecondary),
        dayStyle: textos.bodyLarge,
        dayShape: WidgetStatePropertyAll<OutlinedBorder>(formaDoDia),
        dayForegroundColor: WidgetStateProperty.resolveWith((estados) {
          if (estados.contains(WidgetState.selected)) return sobreEstrutura;
          if (estados.contains(WidgetState.disabled)) return c.onDisabled;
          return c.textPrimary;
        }),
        dayBackgroundColor: WidgetStateProperty.resolveWith((estados) {
          return estados.contains(WidgetState.selected)
              ? estrutura
              : Colors.transparent;
        }),
        todayForegroundColor: WidgetStateProperty.resolveWith((estados) {
          return estados.contains(WidgetState.selected)
              ? sobreEstrutura
              : estrutura;
        }),
        todayBackgroundColor: WidgetStateProperty.resolveWith((estados) {
          return estados.contains(WidgetState.selected)
              ? estrutura
              : Colors.transparent;
        }),
        todayBorder: BorderSide(color: estrutura, width: BichuBorda.medium),
        yearStyle: textos.bodyLarge,
        yearForegroundColor: WidgetStateProperty.resolveWith((estados) {
          if (estados.contains(WidgetState.selected)) return sobreEstrutura;
          if (estados.contains(WidgetState.disabled)) return c.onDisabled;
          return c.textPrimary;
        }),
        yearBackgroundColor: WidgetStateProperty.resolveWith((estados) {
          return estados.contains(WidgetState.selected)
              ? estrutura
              : Colors.transparent;
        }),
        dividerColor: linha,
        cancelButtonStyle: secundarioDeFolha,
        confirmButtonStyle: primarioDeFolha,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.lg),
          side: ladoDaPeca,
        ),
      ),
      timePickerTheme: TimePickerThemeData(
        backgroundColor: papel,
        helpTextStyle: textos.labelLarge?.copyWith(color: c.textSecondary),
        hourMinuteShape: formaDoDia,
        hourMinuteColor: WidgetStateColor.resolveWith((estados) {
          return estados.contains(WidgetState.selected) ? estrutura : suave;
        }),
        hourMinuteTextColor: WidgetStateColor.resolveWith((estados) {
          return estados.contains(WidgetState.selected)
              ? sobreEstrutura
              : estrutura;
        }),
        timeSelectorSeparatorColor: WidgetStatePropertyAll<Color>(estrutura),
        dialBackgroundColor: suave,
        dialHandColor: estrutura,
        dialTextStyle: textos.bodyLarge,
        dialTextColor: WidgetStateColor.resolveWith((estados) {
          return estados.contains(WidgetState.selected)
              ? sobreEstrutura
              : c.textPrimary;
        }),
        entryModeIconColor: estrutura,
        cancelButtonStyle: secundarioDeFolha,
        confirmButtonStyle: primarioDeFolha,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.lg),
          side: ladoDaPeca,
        ),
      ),

      // Caixa de marcar, botao de radio e chave: o estado LIGADO e carmim,
      // com o conferido na tinta sobre ele; o desligado e contorno carmim.
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((estados) {
          if (estados.contains(WidgetState.disabled)) return c.disabledSurface;
          return estados.contains(WidgetState.selected) ? estrutura : papel;
        }),
        checkColor: WidgetStateProperty.all(sobreEstrutura),
        side: WidgetStateBorderSide.resolveWith((estados) {
          return BorderSide(
            color: estados.contains(WidgetState.disabled)
                ? c.onDisabled
                : estrutura,
            width: BichuBorda.medium,
          );
        }),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuEspaco.e1),
        ),
      ),
      radioTheme: RadioThemeData(
        fillColor: WidgetStateProperty.resolveWith((estados) {
          return estados.contains(WidgetState.disabled)
              ? c.onDisabled
              : estrutura;
        }),
      ),
      switchTheme: SwitchThemeData(
        trackColor: WidgetStateProperty.resolveWith((estados) {
          if (estados.contains(WidgetState.disabled)) return c.disabledSurface;
          // Desligado: trilho SUAVE com contorno e polegar carmim. O papel
          // fica para o que e caixa de preencher (campo, caixa de marcar).
          return estados.contains(WidgetState.selected) ? estrutura : suave;
        }),
        thumbColor: WidgetStateProperty.resolveWith((estados) {
          if (estados.contains(WidgetState.disabled)) return c.onDisabled;
          return estados.contains(WidgetState.selected)
              ? sobreEstrutura
              : estrutura;
        }),
        trackOutlineColor: WidgetStateProperty.resolveWith((estados) {
          return estados.contains(WidgetState.disabled)
              ? c.onDisabled
              : estrutura;
        }),
      ),

      tabBarTheme: TabBarThemeData(
        labelColor: estrutura,
        unselectedLabelColor: c.textSecondary,
        indicatorColor: estrutura,
        dividerColor: linha,
        labelStyle: textos.labelLarge,
        unselectedLabelStyle: textos.labelLarge,
      ),
    );
  }
}
