import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../acessibilidade/anunciar.dart';
import '../analytics/na_tela.dart';
import '../theme/bichu_colors.dart';
import '../theme/bichu_tokens.g.dart';
import '../theme/direcao_de_previa.dart';
import '../theme/estilo_da_bancada.dart';
import '../theme/sistema_h.dart';
import 'barra_do_teclado.dart';

/// O campo de formulario do Bichu.
///
/// **Medicao (GA4):** quando [erro] passa a valer uma mensagem, o campo
/// registra `validacao_campo {tela, campo, regra}` -- UMA vez por mensagem
/// nova, nunca por rebuild. E o ponto central: toda mensagem de validacao de
/// campo do app aparece por aqui, entao nenhum formulario precisou ser tocado.
/// Sem [Escopo] (teste isolado) o registro e no-op. A [regra] e o texto da
/// mensagem (sem PII), nunca o que a pessoa digitou.
class BichuField extends StatefulWidget {
  const BichuField({
    required this.rotulo,
    required this.controlador,
    super.key,
    this.ajuda,
    this.erro,
    this.opcional = false,
    this.rotuloVisivel = true,
    this.tipoDeTeclado,
    this.autofill = const <String>[],
    this.obscurecer = false,
    this.aoEnviar,
    this.aoMudar,
    this.habilitado = true,
    this.sufixo,
    this.foco,
    this.acaoDeTeclado,
    this.capitalizacao = TextCapitalization.none,
    this.correcaoAutomatica = true,
    this.limite,
    this.formatadores,
    this.linhas = 1,
    this.exemplo,
    this.aoPerderFoco,
  });

  final String rotulo;
  final TextEditingController controlador;

  /// O requisito, dito antes da tentativa.
  final String? ajuda;

  /// A mensagem de erro do campo.
  final String? erro;

  final bool opcional;

  /// Quando o rotulo e DESENHADO acima do campo.
  final bool rotuloVisivel;

  final TextInputType? tipoDeTeclado;
  final List<String> autofill;
  final bool obscurecer;
  final ValueChanged<String>? aoEnviar;
  final ValueChanged<String>? aoMudar;
  final bool habilitado;
  final Widget? sufixo;
  final FocusNode? foco;
  final TextInputAction? acaoDeTeclado;
  final TextCapitalization capitalizacao;
  final bool correcaoAutomatica;

  /// O teto de caracteres do contrato, com contador visivel.
  final int? limite;

  /// Formatadores aplicados a cada toque.
  final List<TextInputFormatter>? formatadores;

  /// Quantas linhas o campo mostra.
  final int linhas;

  /// Um exemplo dentro do campo.
  final String? exemplo;

  /// Chamado quando o foco **sai** do campo.
  final VoidCallback? aoPerderFoco;

  @override
  State<BichuField> createState() => _BichuFieldState();
}

class _BichuFieldState extends State<BichuField> {
  /// A ultima mensagem de erro JA registrada, para medir so a transicao: erro
  /// novo mede uma vez; erro que some zera o registro; o mesmo erro reaparecer
  /// depois de sumir mede de novo (foi exibido de novo).
  String? _erroRegistrado;

  void _talvezRegistrar() {
    final erro = widget.erro;
    if (erro == null || erro.isEmpty) {
      _erroRegistrado = null;
      return;
    }
    if (erro == _erroRegistrado) return;
    _erroRegistrado = erro;
    final campo = widget.rotulo;
    // Depois do frame: evita tocar `Escopo`/rota durante didUpdateWidget.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      registrarValidacaoDeCampo(context, campo: campo, regra: erro);
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _talvezRegistrar();
  }

  @override
  void didUpdateWidget(BichuField oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.erro != widget.erro) _talvezRegistrar();
  }

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;
    final temErro = widget.erro != null && widget.erro!.isNotEmpty;

    // BANCADA DE PREVIA (17/12/2026), direcoes A, B e C: o contador sobe para a
    // linha do rotulo, a direita. Ele continua existindo, com o mesmo texto e
    // o mesmo nome acessivel; o que muda e que ele deixa de ocupar uma linha
    // propria embaixo de cada campo. Com o rotulo escondido nao ha linha para
    // onde subir, e ele fica embaixo como hoje.
    // RODADA 3 da bancada: o rotulo continua ACIMA e sempre visivel, e o
    // contador embaixo a direita, como o paragrafo 11.2 do guia manda.
    final estilo =
        BancadaDePrevia.comEstilo ? EstiloDaBancada.de(context) : null;
    final contadorNoRotulo =
        BancadaDePrevia.ligada &&
        widget.rotuloVisivel &&
        widget.limite != null;
    // H CARMIM: o rotulo e carmim, e o paragrafo 6.4.1 (item 3) do guia nao
    // deixa carmim dentro do campo em erro. Com erro, o rotulo vai para
    // `error`. Nas outras direcoes, como antes.
    final corDoRotulo = temErro && SistemaH.carmimNaEstrutura
        ? cores.error
        : estilo?.rotulo ??
            (BancadaDePrevia.ligada
                ? TintasDaDirecao.de(context).rotulo
                : cores.textPrimary);
    final estiloDoRotulo = textos.labelLarge;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (widget.rotuloVisivel && contadorNoRotulo) ...<Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: <Widget>[
              Expanded(
                child: Text(
                  widget.opcional
                      ? '${widget.rotulo} (opcional)'
                      : widget.rotulo,
                  style: estiloDoRotulo?.copyWith(color: corDoRotulo),
                ),
              ),
              const SizedBox(width: BichuEspaco.e2),
              _contador(textos, cores),
            ],
          ),
          const SizedBox(height: BichuEspaco.e2),
        ] else if (widget.rotuloVisivel) ...<Widget>[
          Text(
            widget.opcional ? '${widget.rotulo} (opcional)' : widget.rotulo,
            style: estiloDoRotulo?.copyWith(color: corDoRotulo),
          ),
          SizedBox(
            height: BancadaDePrevia.ligada || estilo != null
                ? BichuEspaco.e2
                : BichuEspaco.e1,
          ),
        ],
        if (widget.ajuda != null) ...<Widget>[
          Text(
            widget.ajuda!,
            style: textos.bodyMedium?.copyWith(color: cores.textSecondary),
          ),
          const SizedBox(height: BichuEspaco.e2),
        ],
        _comAvisoDePerdaDeFoco(
          aoPerderFoco: widget.aoPerderFoco,
          filho: _comNomeAcessivel(
            rotulo: widget.rotulo,
            visivel: widget.rotuloVisivel,
            filho: _comBarraDoTeclado(
              textoCorrido: widget.linhas > 1 && !widget.obscurecer,
              filho: TextField(
            controller: widget.controlador,
            focusNode: widget.foco,
            enabled: widget.habilitado,
            maxLength: widget.limite,
            inputFormatters: widget.formatadores,
            maxLines: widget.obscurecer ? 1 : widget.linhas,
            minLines: widget.obscurecer ? 1 : widget.linhas,
            keyboardType: widget.tipoDeTeclado,
            autofillHints: widget.autofill,
            obscureText: widget.obscurecer,
            enableInteractiveSelection: true,
            autocorrect: widget.correcaoAutomatica,
            textCapitalization: widget.capitalizacao,
            textInputAction: widget.acaoDeTeclado,
            onTapOutside: (PointerDownEvent _) =>
                FocusManager.instance.primaryFocus?.unfocus(),
            onSubmitted: widget.aoEnviar,
            onChanged: widget.aoMudar,
            style: textos.bodyLarge?.copyWith(color: cores.textPrimary),
            decoration: InputDecoration(
              suffixIcon: widget.sufixo,
              errorText: temErro ? widget.erro : null,
              hintText: widget.exemplo,
              labelText: null,
              counterText: '',
            ),
            ),
            ),
          ),
        ),
        if (widget.limite != null && !contadorNoRotulo) ...<Widget>[
          const SizedBox(height: BichuEspaco.e1),
          Align(
            alignment: Alignment.centerRight,
            child: _contador(textos, cores),
          ),
        ],
      ],
    );
  }

  /// O contador de caracteres. Um widget so, desenhado embaixo do campo (hoje)
  /// ou na linha do rotulo (bancada de previa).
  Widget _contador(TextTheme textos, BichuCores cores) {
    return ValueListenableBuilder<TextEditingValue>(
      valueListenable: widget.controlador,
      builder: (context, valor, _) {
        return Semantics(
          label:
              '${valor.text.characters.length} de ${widget.limite} '
              'caracteres',
          excludeSemantics: true,
          child: Text(
            '${valor.text.characters.length}/${widget.limite}',
            style: textos.bodySmall?.copyWith(color: cores.textMuted),
          ),
        );
      },
    );
  }
}

Widget _comBarraDoTeclado({required bool textoCorrido, required Widget filho}) {
  if (!textoCorrido) return filho;
  return AcessorioDeTextoCorrido(child: filho);
}

Widget _comNomeAcessivel({
  required String rotulo,
  required bool visivel,
  required Widget filho,
}) {
  if (visivel) return filho;
  return MergeSemantics(
    child: Semantics(label: rotulo, textField: true, child: filho),
  );
}

Widget _comAvisoDePerdaDeFoco({
  required Widget filho,
  VoidCallback? aoPerderFoco,
}) {
  if (aoPerderFoco == null) return filho;
  return Focus(
    canRequestFocus: false,
    skipTraversal: true,
    onFocusChange: (tem) {
      if (!tem) aoPerderFoco();
    },
    child: filho,
  );
}

/// O olho que revela a senha, com o estado anunciado.
class BotaoRevelarSenha extends StatelessWidget {
  const BotaoRevelarSenha({
    required this.visivel,
    required this.aoAlternar,
    super.key,
  });

  final bool visivel;
  final VoidCallback aoAlternar;

  @override
  Widget build(BuildContext context) {
    final rotulo = visivel ? 'senha visível' : 'senha oculta';
    return IconButton(
      onPressed: () {
        aoAlternar();
        anunciar(context, visivel ? 'senha oculta' : 'senha visível');
      },
      tooltip: visivel ? 'Ocultar a senha' : 'Mostrar a senha',
      icon: Icon(
        BancadaDePrevia.comEstilo
            ? (visivel
                ? Icons.visibility_off_rounded
                : Icons.visibility_rounded)
            : (visivel ? Icons.visibility_off : Icons.visibility),
      ),
      iconSize: 24,
      constraints: const BoxConstraints(
        minWidth: BichuAlvoDeToque.min,
        minHeight: BichuAlvoDeToque.min,
      ),
      color: BichuColors.of(context).cores.textSecondary,
      selectedIcon: null,
      isSelected: visivel,
      autofocus: false,
      focusColor: BichuColors.of(context).cores.focusRing,
      padding: EdgeInsets.zero,
      style: IconButton.styleFrom(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BichuRaio.sm),
        ),
      ),
      key: ValueKey<String>('revelar-senha:$rotulo'),
    );
  }
}
