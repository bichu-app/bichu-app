/// AS FORMAS DA MARCA, para a bancada de previa (rodada 3, 17/12/2026).
///
/// **NAO HA DESENHO NOVO AQUI.** Cada forma e a transcricao, numero por
/// numero, de um arquivo de `03-formas/` do handoff da marca de 05/12:
///
/// - [BainhaEmOnda]: `onda-1.svg` e `onda-2.svg` (viewBox 0 0 1440 64);
/// - [SublinhadoDaMarca]: `sublinhado.svg` (viewBox 0 0 200 24, traco 7);
/// - [BrilhoDaMarca]: `brilho.svg` (viewBox 0 0 60 60, dois tracos de 7).
///
/// A tinta chega por parametro; nenhuma cor mora neste arquivo. Todas sao
/// DECORATIVAS e ficam fora da semantica.
library;

import 'package:flutter/material.dart';

/// O sublinhado a mao da marca, na proporcao do arquivo (200 por 24).
class SublinhadoDaMarca extends StatelessWidget {
  const SublinhadoDaMarca({required this.cor, required this.largura, super.key});

  final Color cor;
  final double largura;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: SizedBox(
        width: largura,
        height: largura * 24 / 200,
        child: CustomPaint(painter: _PintorDoSublinhado(cor)),
      ),
    );
  }
}

class _PintorDoSublinhado extends CustomPainter {
  const _PintorDoSublinhado(this.cor);

  final Color cor;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 200, size.height / 24);
    // <path d="M6 17C50 9 110 5 194 7" stroke-width="7" round/>
    canvas.drawPath(
      Path()
        ..moveTo(6, 17)
        ..cubicTo(50, 9, 110, 5, 194, 7),
      Paint()
        ..color = cor
        ..style = PaintingStyle.stroke
        ..strokeWidth = 7
        ..strokeCap = StrokeCap.round
        ..isAntiAlias = true,
    );
  }

  @override
  bool shouldRepaint(_PintorDoSublinhado antigo) => antigo.cor != cor;
}

/// O brilho da marca (dois tracos), quadrado como o arquivo.
class BrilhoDaMarca extends StatelessWidget {
  const BrilhoDaMarca({required this.cor, required this.tamanho, super.key});

  final Color cor;
  final double tamanho;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: SizedBox.square(
        dimension: tamanho,
        child: CustomPaint(painter: _PintorDoBrilho(cor)),
      ),
    );
  }
}

class _PintorDoBrilho extends CustomPainter {
  const _PintorDoBrilho(this.cor);

  final Color cor;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 60, size.height / 60);
    final tinta = Paint()
      ..color = cor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 7
      ..strokeCap = StrokeCap.round
      ..isAntiAlias = true;
    // <path d="M14 30C18 20 24 12 32 6"/> e <path d="M28 44C36 38 44 34 54 32"/>
    canvas
      ..drawPath(
        Path()
          ..moveTo(14, 30)
          ..cubicTo(18, 20, 24, 12, 32, 6),
        tinta,
      )
      ..drawPath(
        Path()
          ..moveTo(28, 44)
          ..cubicTo(36, 38, 44, 34, 54, 32),
        tinta,
      );
  }

  @override
  bool shouldRepaint(_PintorDoBrilho antigo) => antigo.cor != cor;
}

/// Uma faixa de [altura] dp na cor [cor], com a pagina subindo por cima dela
/// no contorno de uma das ondas da marca.
///
/// O arquivo da onda e a area ABAIXO da curva (`...V64H0Z`), com
/// `preserveAspectRatio="none"`: ele foi feito para esticar na largura.
/// Aqui essa area e pintada em [pagina] por cima da faixa.
class BainhaEmOnda extends StatelessWidget {
  const BainhaEmOnda({
    required this.cor,
    required this.pagina,
    required this.segunda,
    required this.altura,
    super.key,
  });

  final Color cor;
  final Color pagina;

  /// `onda-2.svg` em vez de `onda-1.svg`.
  final bool segunda;
  final double altura;

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: SizedBox(
        width: double.infinity,
        height: altura,
        child: CustomPaint(painter: _PintorDaBainha(cor, pagina, segunda)),
      ),
    );
  }
}

class _PintorDaBainha extends CustomPainter {
  const _PintorDaBainha(this.cor, this.pagina, this.segunda);

  final Color cor;
  final Color pagina;
  final bool segunda;

  @override
  void paint(Canvas canvas, Size size) {
    canvas
      ..drawRect(Offset.zero & size, Paint()..color = cor)
      ..scale(size.width / 1440, size.height / 64);
    final onda = Path();
    if (segunda) {
      // M0 20C160 52 300 58 460 40C620 22 700 8 860 18C1020 28 1140 56 1280 50
      // C1360 46 1410 34 1440 28V64H0Z
      onda
        ..moveTo(0, 20)
        ..cubicTo(160, 52, 300, 58, 460, 40)
        ..cubicTo(620, 22, 700, 8, 860, 18)
        ..cubicTo(1020, 28, 1140, 56, 1280, 50)
        ..cubicTo(1360, 46, 1410, 34, 1440, 28);
    } else {
      // M0 34C120 10 240 8 360 26C480 44 600 60 720 46C840 32 960 6 1080 12
      // C1200 18 1320 46 1440 38V64H0Z
      onda
        ..moveTo(0, 34)
        ..cubicTo(120, 10, 240, 8, 360, 26)
        ..cubicTo(480, 44, 600, 60, 720, 46)
        ..cubicTo(840, 32, 960, 6, 1080, 12)
        ..cubicTo(1200, 18, 1320, 46, 1440, 38);
    }
    onda
      ..lineTo(1440, 64)
      ..lineTo(0, 64)
      ..close();
    canvas.drawPath(
      onda,
      Paint()
        ..color = pagina
        ..style = PaintingStyle.fill
        ..isAntiAlias = true,
    );
  }

  @override
  bool shouldRepaint(_PintorDaBainha antigo) =>
      antigo.cor != cor || antigo.pagina != pagina || antigo.segunda != segunda;
}
