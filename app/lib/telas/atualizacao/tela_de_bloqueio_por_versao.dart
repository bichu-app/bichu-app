import 'dart:async';

import 'package:flutter/material.dart';

import '../../dispositivo/atualizacao_pela_loja.dart';
import '../../dispositivo/saida_do_app.dart';
import '../abertura/recado_na_abertura.dart';
import 'textos_da_atualizacao.dart';

/// A TELA DE BLOQUEIO por versao minima.
class TelaDeBloqueioPorVersao extends StatelessWidget {
  const TelaDeBloqueioPorVersao({super.key, this.loja});

  /// Para onde o botao manda.
  final Uri? loja;

  @override
  Widget build(BuildContext context) {
    final destino = loja;

    return RecadoNaAbertura(
      icone: Icons.system_update_outlined,
      titulo: TextosDaAtualizacao.tituloDoBloqueio,
      corpo: TextosDaAtualizacao.corpoDoBloqueio,
      semantica: TextosDaAtualizacao.semanticaDoBloqueio,
      semAcao: destino == null
          ? TextosDaAtualizacao.comoAtualizarSemLoja
          : null,
      rotuloDaAcao: destino == null ? null : TextosDaAtualizacao.irParaALoja,
      aoTocarNaAcao: destino == null
          ? null
          : () => unawaited(atualizar(destino)),
    );
  }

  /// No Android instalado pela Play, a atualizacao IMEDIATA da propria Play;
  /// quando ela nao abre (iOS, fora da Play, falha), o link da loja.
  @visibleForTesting
  static Future<void> atualizar(Uri destino) async {
    if (await AtualizacaoPelaLoja.atual.atualizarAgora()) return;
    await SaidaDoApp.atual.abrirLink(destino);
  }
}
