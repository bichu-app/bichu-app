import 'package:flutter/material.dart';

import 'bichu_colors.dart';
import 'bichu_tokens.g.dart';
import 'bichu_typography.dart';
import 'borda_com_halo.dart';
import 'direcao_de_previa.dart';
import 'estilo_da_bancada.dart';
import 'sistema_h.dart';

/// O tema do Bichu sobre o Material 3.
abstract final class BichuTheme {
  // BANCADA DE PREVIA: com a direcao `h` ligada (so os geradores de imagem
  // ligam), o tema claro e o do sistema H: outra tabela de papeis mais os
  // temas de componente de `sistema_h.dart`. No app, e o de sempre.
  static ThemeData get claro => SistemaH.ligado
      ? SistemaH.tema(_tema(SistemaH.bichu, Brightness.light))
      : _tema(BichuColors.claro, Brightness.light);

  static ThemeData get escuro =>
      _tema(BichuColors.temaEscuro, Brightness.dark);

  static ThemeData _tema(BichuColors bichu, Brightness brilho) {
    final c = bichu.cores;
    final esquema = _colorScheme(bichu, brilho);
    final textos = BichuTipografia.textTheme(c.textPrimary);

    // BANCADA DE PREVIA (17/12/2026): ver `direcao_de_previa.dart`. Com a
    // direcao em `hoje`, que e o padrao e o unico valor que o app usa, `t`
    // devolve os mesmos papeis que estavam escritos aqui e `previa` e falso.
    final t = TintasDaDirecao.para(
      c,
      brilho == Brightness.dark
          ? BichuCoresDoApp.escuro
          : BichuCoresDoApp.claro,
    );
    final previa = BancadaDePrevia.ligada;

    // RODADA 3 da bancada: o desenho das direcoes H, I e J mora em
    // `EstiloDaBancada`. Nulo no app, e nas direcoes de hoje, A, B e C.
    final estilo = BancadaDePrevia.comEstilo
        ? EstiloDaBancada.para(
            c,
            brilho == Brightness.dark
                ? BichuCoresDoApp.escuro
                : BichuCoresDoApp.claro,
          )
        : null;

    return ThemeData(
      useMaterial3: true,
      brightness: brilho,
      colorScheme: esquema,
      extensions: <ThemeExtension<dynamic>>[bichu],
      scaffoldBackgroundColor: estilo?.pagina ?? t.pagina,
      canvasColor: c.surface,
      textTheme: textos,
      fontFamily: 'Inter',
      splashFactory: InkSparkle.splashFactory,

      applyElevationOverlayColor: false,

      materialTapTargetSize: MaterialTapTargetSize.padded,
      visualDensity: VisualDensity.standard,

      appBarTheme: AppBarTheme(
        backgroundColor: estilo?.barraDeTopo ?? t.pagina,
        foregroundColor: estilo?.tintaDaBarra ?? c.textPrimary,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        // Na rodada 3 o titulo da barra e o `title` de 18/24 do paragrafo
        // 11.23 do guia, na tinta da barra.
        titleTextStyle: estilo != null
            ? textos.titleMedium?.copyWith(color: estilo.tintaDaBarra)
            : previa
                ? textos.headlineSmall?.copyWith(color: t.titulo)
                : textos.headlineSmall,
      ),

      filledButtonTheme: FilledButtonThemeData(
        style: bichu.filledButtonStyle,
      ),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: c.actionFillRawDoNotUseAsText,
        foregroundColor: c.onActionFill,
        elevation: 0,
        focusElevation: 0,
        hoverElevation: 0,
        highlightElevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.lg),
        ),
      ),

      outlinedButtonTheme: OutlinedButtonThemeData(
        style: ButtonStyle(
          foregroundColor: WidgetStateProperty.resolveWith((estados) {
            if (estados.contains(WidgetState.disabled)) return c.onDisabled;
            if (estados.contains(WidgetState.pressed)) return c.primaryPressed;
            return c.primary;
          }),
          side: WidgetStateProperty.resolveWith((estados) {
            if (estados.contains(WidgetState.disabled)) {
              return BorderSide(color: c.onDisabled, width: BichuBorda.medium);
            }
            if (estados.contains(WidgetState.focused)) {
              return BorderSide(
                color: c.focusRing,
                width: BichuBorda.focusWidth,
              );
            }
            return BorderSide(color: c.primary, width: BichuBorda.medium);
          }),
          minimumSize: WidgetStateProperty.all(
            const Size(double.infinity, BichuAlvoDeToque.min),
          ),
          shape: WidgetStateProperty.all(
            RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(BichuRaio.md),
            ),
          ),
          textStyle: WidgetStateProperty.all(textos.labelLarge),
        ),
      ),

      textButtonTheme: TextButtonThemeData(
        style: ButtonStyle(
          foregroundColor: WidgetStateProperty.resolveWith((estados) {
            if (estados.contains(WidgetState.disabled)) return c.onDisabled;
            if (estados.contains(WidgetState.pressed)) return c.primaryPressed;
            return c.primary;
          }),
          minimumSize: WidgetStateProperty.all(
            const Size(0, BichuAlvoDeToque.min),
          ),
          shape: WidgetStateProperty.all(
            RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(BichuRaio.sm),
            ),
          ),
          textStyle: WidgetStateProperty.all(textos.labelLarge),
        ),
      ),

      inputDecorationTheme: estilo != null
          ? _camposDaBancada(c, estilo, textos)
          : previa
          ? _camposDaPrevia(c, t, textos)
          : InputDecorationTheme(
              filled: true,
              fillColor: c.surface,
              isDense: false,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: BichuEspaco.e4,
                vertical: BichuEspaco.e3,
              ),
              hintStyle: textos.bodyLarge?.copyWith(color: c.textMuted),
              helperStyle: textos.bodyMedium?.copyWith(color: c.textSecondary),
              errorStyle: textos.bodyMedium?.copyWith(color: c.error),
              border: _borda(c.outlineControl, BichuBorda.hairline),
              enabledBorder: _borda(c.outlineControl, BichuBorda.hairline),
              focusedBorder: _borda(c.focusRing, BichuBorda.medium),
              errorBorder: _borda(c.error, BichuBorda.medium),
              focusedErrorBorder: _borda(c.error, BichuBorda.medium),
              disabledBorder: _borda(c.onDisabled, BichuBorda.hairline),
            ),

      cardTheme: CardThemeData(
        color: c.surface,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.lg),
          side: BorderSide(color: c.outline, width: BichuBorda.hairline),
        ),
      ),

      dividerTheme: DividerThemeData(
        color: c.outline,
        thickness: BichuBorda.hairline,
        space: BichuEspaco.e0,
      ),

      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: c.surface,
        surfaceTintColor: Colors.transparent,
        indicatorColor: c.primaryContainer,
        elevation: 0,
        height: 72,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        labelTextStyle: WidgetStateProperty.all(
          textos.labelMedium?.copyWith(color: c.textPrimary),
        ),
        iconTheme: WidgetStateProperty.resolveWith((estados) {
          final selecionado = estados.contains(WidgetState.selected);
          return IconThemeData(
            color: selecionado ? c.onPrimaryContainer : c.textSecondary,
            size: 24,
          );
        }),
      ),

      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: c.surface,
        surfaceTintColor: Colors.transparent,
        showDragHandle: true,
        dragHandleColor: c.outlineControl,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(BichuRaio.xl),
          ),
        ),
      ),

      snackBarTheme: SnackBarThemeData(
        backgroundColor: c.surfaceInverse,
        contentTextStyle: textos.bodyLarge?.copyWith(color: c.textOnInverse),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.md),
        ),
      ),

      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: c.primary,
        linearTrackColor: c.surfaceSunken,
        circularTrackColor: c.surfaceSunken,
      ),

      chipTheme: ChipThemeData(
        backgroundColor: c.surfaceSunken,
        labelStyle: textos.labelMedium?.copyWith(color: c.textPrimary),
        side: BorderSide(color: c.outline, width: BichuBorda.hairline),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.sm),
        ),
      ),

      listTileTheme: ListTileThemeData(
        titleTextStyle: textos.bodyLarge,
        subtitleTextStyle: textos.bodyMedium?.copyWith(color: c.textSecondary),
        iconColor: c.textSecondary,
        minTileHeight: BichuAlvoDeToque.min,
      ),
    );
  }

  static OutlineInputBorder _borda(Color cor, double largura) {
    return OutlineInputBorder(
      borderRadius: BorderRadius.circular(BichuRaio.md),
      borderSide: BorderSide(color: cor, width: largura),
    );
  }

  /// O campo das direcoes H, I e J (rodada 3 da bancada).
  ///
  /// E o campo em caixa do paragrafo 11.2 do guia (rotulo acima, 56 dp, raio
  /// 12, borda de 1 dp em repouso e de 2 dp em foco), com duas trocas pedidas
  /// pelo cliente: a borda de repouso sai do cinza `outline-control` e vai
  /// para a terra, e o foco ganha o anel de fora ([BordaComHalo]).
  ///
  /// O FOCO troca a borda, e nao o preenchimento (paragrafo 11.0).
  static InputDecorationTheme _camposDaBancada(
    BichuCores c,
    EstiloDaBancada e,
    TextTheme textos,
  ) {
    final raio = BorderRadius.circular(EstiloDaBancada.raioDoCampo);
    OutlineInputBorder borda(Color cor, double largura) {
      return OutlineInputBorder(
        borderRadius: raio,
        borderSide: BorderSide(color: cor, width: largura),
      );
    }

    // H CARMIM: a borda de repouso ja e carmim, entao o foco nao pode ser so
    // a troca de cor. A borda sobe para `focus-width` (3 dp), e o anel
    // manteiga continua por fora. Nas outras direcoes, 2 dp como antes.
    final larguraDoFoco = SistemaH.carmimNaEstrutura
        ? BichuBorda.focusWidth
        : BichuBorda.medium;

    BordaComHalo emFoco(Color cor) {
      return BordaComHalo(
        halo: e.haloDoFoco,
        borderRadius: raio,
        borderSide: BorderSide(color: cor, width: larguraDoFoco),
      );
    }

    return InputDecorationTheme(
      filled: true,
      fillColor: WidgetStateColor.resolveWith((estados) {
        if (estados.contains(WidgetState.disabled)) return c.disabledSurface;
        return e.fundoDoCampo;
      }),
      isDense: false,
      // 16 + 24 + 16 = 56, o tamanho `lg` do paragrafo 11.2 do guia.
      contentPadding: const EdgeInsets.all(BichuEspaco.e4),
      hintStyle: textos.bodyLarge?.copyWith(color: c.textMuted),
      helperStyle: textos.bodyMedium?.copyWith(color: c.textSecondary),
      errorStyle: textos.bodyMedium?.copyWith(color: c.error),
      border: borda(e.bordaDoCampo, BichuBorda.hairline),
      enabledBorder: borda(e.bordaDoCampo, BichuBorda.hairline),
      focusedBorder: emFoco(c.focusRing),
      errorBorder: borda(c.error, BichuBorda.medium),
      focusedErrorBorder: emFoco(c.error),
      disabledBorder: borda(c.onDisabled, BichuBorda.hairline),
    );
  }

  /// O campo das direcoes A, B e C da bancada de previa.
  ///
  /// O que muda contra o campo de hoje: o preenchimento deixa de ser o da
  /// pagina, o raio sobe de `md` para `lg`, e o foco troca o preenchimento
  /// alem da borda. Os 3:1 do criterio 1.4.11 continuam na BORDA
  /// (`outline-control`), porque nenhum par de preenchimento claro chega la.
  static InputDecorationTheme _camposDaPrevia(
    BichuCores c,
    TintasDaDirecao t,
    TextTheme textos,
  ) {
    OutlineInputBorder borda(Color cor, double largura) {
      return OutlineInputBorder(
        borderRadius: BorderRadius.circular(BichuRaio.lg),
        borderSide: BorderSide(color: cor, width: largura),
      );
    }

    return InputDecorationTheme(
      filled: true,
      fillColor: WidgetStateColor.resolveWith((estados) {
        if (estados.contains(WidgetState.disabled)) return t.campoDesabilitado;
        if (estados.contains(WidgetState.focused)) return t.campoEmFoco;
        return t.campo;
      }),
      isDense: false,
      contentPadding: const EdgeInsets.symmetric(
        horizontal: BichuEspaco.e4,
        vertical: BichuEspaco.e3,
      ),
      hintStyle: textos.bodyLarge?.copyWith(color: c.textMuted),
      helperStyle: textos.bodyMedium?.copyWith(color: c.textSecondary),
      errorStyle: textos.bodyMedium?.copyWith(color: c.error),
      border: borda(t.bordaDoCampo, BichuBorda.hairline),
      enabledBorder: borda(t.bordaDoCampo, BichuBorda.hairline),
      focusedBorder: borda(c.focusRing, BichuBorda.medium),
      errorBorder: borda(c.error, BichuBorda.medium),
      focusedErrorBorder: borda(c.error, BichuBorda.medium),
      disabledBorder: borda(t.bordaDoCampoDesabilitado, BichuBorda.hairline),
    );
  }

  static ColorScheme _colorScheme(BichuColors bichu, Brightness brilho) {
    final c = bichu.cores;
    return ColorScheme(
      brightness: brilho,

      primary: c.primary,
      onPrimary: c.onPrimary,
      primaryContainer: c.primaryContainer,
      onPrimaryContainer: c.onPrimaryContainer,

      secondary: c.primary,
      onSecondary: c.onPrimary,
      secondaryContainer: c.primaryContainer,
      onSecondaryContainer: c.onPrimaryContainer,
      tertiary: c.primary,
      onTertiary: c.onPrimary,
      tertiaryContainer: c.primaryContainer,
      onTertiaryContainer: c.onPrimaryContainer,

      error: c.error,
      onError: c.surface,
      errorContainer: c.errorContainer,
      onErrorContainer: c.error,

      surface: c.surface,
      onSurface: c.textPrimary,
      surfaceDim: c.surfaceSunken,
      surfaceBright: c.surface,
      surfaceContainerLowest: c.surface,
      surfaceContainerLow: c.surfaceAlt,
      surfaceContainer: c.surfaceAlt,
      surfaceContainerHigh: c.surfaceSunken,
      surfaceContainerHighest: c.surfaceSunken,
      onSurfaceVariant: c.textSecondary,

      outline: c.outlineControl,
      outlineVariant: c.outline,

      shadow: c.textPrimary,
      scrim: c.scrim,
      inverseSurface: c.surfaceInverse,
      onInverseSurface: c.textOnInverse,
      inversePrimary: c.primaryContainer,

      surfaceTint: Colors.transparent,
    );
  }
}
