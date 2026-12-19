import 'package:flutter/material.dart';

import 'bichu_colors.dart';
import 'bichu_tokens.g.dart';
import 'bichu_typography.dart';
import 'borda_com_halo.dart';
import 'sistema_visual.dart';

/// O tema do Bichu sobre o Material 3.
abstract final class BichuTheme {
  // O visual aprovado em 17/12/2026 (`sistema_visual.dart`): outra tabela de
  // papeis mais os temas de componente que papel nenhum alcanca. O app so
  // instala o claro (decisao de 18/12/2026, ver `app.dart`). O escuro fica
  // DESLIGADO: so o portao de acessibilidade (`test/a11y`) o monta.
  static ThemeData get claro => SistemaVisual.claro.tema(
        _tema(SistemaVisual.bichuClaro, Brightness.light, SistemaVisual.claro),
      );

  static ThemeData get escuro => SistemaVisual.temaEscuro.tema(
        _tema(
          SistemaVisual.bichuEscuro,
          Brightness.dark,
          SistemaVisual.temaEscuro,
        ),
      );

  static ThemeData _tema(
    BichuColors bichu,
    Brightness brilho,
    SistemaVisual visual,
  ) {
    final c = bichu.cores;
    final esquema = _colorScheme(bichu, brilho);
    final textos = BichuTipografia.textTheme(c.textPrimary);

    return ThemeData(
      useMaterial3: true,
      brightness: brilho,
      colorScheme: esquema,
      extensions: <ThemeExtension<dynamic>>[bichu],
      scaffoldBackgroundColor: visual.pagina,
      canvasColor: c.surface,
      textTheme: textos,
      fontFamily: 'Inter',
      splashFactory: InkSparkle.splashFactory,

      applyElevationOverlayColor: false,

      materialTapTargetSize: MaterialTapTargetSize.padded,
      visualDensity: VisualDensity.standard,

      appBarTheme: AppBarTheme(
        backgroundColor: visual.barra,
        foregroundColor: visual.sobreBarra,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        // O titulo da barra e o `title` de 18/24 do paragrafo 11.23 do guia,
        // na tinta da barra.
        titleTextStyle: textos.titleMedium?.copyWith(color: visual.sobreBarra),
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

      inputDecorationTheme: _campos(c, visual, textos),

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

  /// O campo do app.
  ///
  /// E o campo em caixa do paragrafo 11.2 do guia (rotulo acima, 56 dp, raio
  /// 12, borda de 1 dp em repouso), com as trocas aprovadas em 17/12/2026: a
  /// borda de repouso sai do cinza `outline-control` e vai para o carmim de
  /// estrutura, e o FOCO sobe a borda para `focus-width` (3 dp) e ganha o
  /// anel manteiga por fora ([BordaComHalo]). Como a borda de repouso ja e
  /// carmim, so a troca de cor nao marcaria o foco.
  ///
  /// O FOCO troca a borda, e nao o preenchimento (paragrafo 11.0).
  static InputDecorationTheme _campos(
    BichuCores c,
    SistemaVisual visual,
    TextTheme textos,
  ) {
    final raio = BorderRadius.circular(BichuRaio.md);
    OutlineInputBorder borda(Color cor, double largura) {
      return OutlineInputBorder(
        borderRadius: raio,
        borderSide: BorderSide(color: cor, width: largura),
      );
    }

    BordaComHalo emFoco(Color cor) {
      return BordaComHalo(
        halo: visual.manteiga,
        borderRadius: raio,
        borderSide: BorderSide(color: cor, width: BichuBorda.focusWidth),
      );
    }

    return InputDecorationTheme(
      filled: true,
      fillColor: WidgetStateColor.resolveWith((estados) {
        if (estados.contains(WidgetState.disabled)) return c.disabledSurface;
        return visual.papel;
      }),
      isDense: false,
      // 16 + 24 + 16 = 56, o tamanho `lg` do paragrafo 11.2 do guia.
      contentPadding: const EdgeInsets.all(BichuEspaco.e4),
      hintStyle: textos.bodyLarge?.copyWith(color: c.textMuted),
      helperStyle: textos.bodyMedium?.copyWith(color: c.textSecondary),
      errorStyle: textos.bodyMedium?.copyWith(color: c.error),
      // Sem isto o erro do campo cabe em UMA linha e termina em reticencias:
      // a recusa do apelido em uso perdia as tres sugestoes ("Tente ...").
      errorMaxLines: 4,
      border: borda(visual.estrutura, BichuBorda.hairline),
      enabledBorder: borda(visual.estrutura, BichuBorda.hairline),
      focusedBorder: emFoco(c.focusRing),
      errorBorder: borda(c.error, BichuBorda.medium),
      focusedErrorBorder: emFoco(c.error),
      disabledBorder: borda(c.onDisabled, BichuBorda.hairline),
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
