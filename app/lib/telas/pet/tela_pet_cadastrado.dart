import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../api/api_client.dart';
import '../../api/envio_de_foto.dart';
import '../../api/falhas.dart';
import '../../api/mensagens_de_erro.dart';
import '../../api/modelos_pet.dart';
import '../../dispositivo/oportunidades_de_aviso.dart';
import '../../escopo.dart';
import '../../roteamento/rotas.dart';
import '../../theme/bichu_colors.dart';
import '../../theme/bichu_tokens.g.dart';
import '../../widgets/barra_de_acao_fixa.dart';
import '../../widgets/botao_primario.dart';
import '../../widgets/faixa_de_aviso.dart';
import '../../widgets/saida_da_tela.dart';
import '../avisos/antessala_de_aviso.dart';
import '../avisos/pedido_de_aviso.dart';
import 'resultado_do_cadastro.dart';
import 'textos_do_cadastro.dart';

/// F1.6 — Pet cadastrado / tag emitida.
///
/// **A IMAGEM DO QR SAIU EM 16/12/2026**, por decisao do cliente: *"nao tem
/// mais qrcode e nem codigo para ele digitar, o que tem e NFC para o usuario
/// aproximar o celular da tag"*. `qr_png_url` continua chegando no contrato, so
/// que o app nao o pede mais.
///
/// **O CODIGO SAIU DA TELA EM 18/12/2026**, junto do `Copiar` e da linha que
/// falava do codigo impresso: ninguem digita, copia nem imprime codigo no
/// fluxo NFC. A emissao continua; ela e o que liga a plaquinha ao pet.
class TelaPetCadastrado extends StatefulWidget {
  const TelaPetCadastrado({required this.resultado, super.key});

  final ResultadoDoCadastro resultado;

  @override
  State<TelaPetCadastrado> createState() => _TelaPetCadastradoState();
}

class _TelaPetCadastradoState extends State<TelaPetCadastrado> {
  final String _chaveDeIdempotencia = ApiClient.novaChaveDeIdempotencia();

  bool _emitindo = true;
  MensagemDeErro? _faixa;

  late _EstadoDaFoto _estadoDaFoto = widget.resultado.fotoPendente == null
      ? _EstadoDaFoto.semFoto
      : _EstadoDaFoto.subindo;

  Pet get _pet => widget.resultado.pet;

  bool _iniciou = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_iniciou) return;
    _iniciou = true;
    _emitir();
    _enviarAFoto();
  }

  Future<void> _enviarAFoto() async {
    final foto = widget.resultado.fotoPendente;
    if (foto == null) return;

    final retomada = Escopo.of(context).retomadaDeFotos;

    if (mounted) setState(() => _estadoDaFoto = _EstadoDaFoto.subindo);

    final desfecho = await retomada.enviarDoPet(petId: _pet.id, foto: foto);
    if (!mounted) return;
    setState(() {
      _estadoDaFoto = switch (desfecho) {
        DesfechoDoEnvio.enviada => _EstadoDaFoto.enviada,
        DesfechoDoEnvio.semSinal => _EstadoDaFoto.semSinal,
        DesfechoDoEnvio.recusada => _EstadoDaFoto.recusada,
      };
    });
  }

  Future<void> _emitir() async {
    setState(() {
      _emitindo = true;
      _faixa = null;
    });
    try {
      await Escopo.of(context).pets.emitirTag(
            petId: _pet.id,
            idempotencyKey: _chaveDeIdempotencia,
          );
      if (!mounted) return;
      setState(() => _emitindo = false);
      if (!mounted) return;
      await _resolverAviso();
    } on FalhaDeChamada catch (falha) {
      if (!mounted) return;
      setState(() {
        _emitindo = false;
        _faixa = falha is FalhaDeConexao
            ? MensagemDeErro(
                texto: TextosDoCadastro.salvoNesteCelular(_pet.nome),
              )
            : MensagemDeErro(
                texto: TextosDoCadastro.tagNaoSaiu(_pet.nome),
                acao: MensagensDeErro.tentarDeNovo,
              );
      });
    } on Object catch (erro, pilha) {
      registrarFalhaInesperada(erro, pilha, onde: 'ao emitir a plaquinha');
      if (!mounted) return;
      setState(() {
        _emitindo = false;
        _faixa = MensagemDeErro(
          texto: TextosDoCadastro.tagNaoSaiu(_pet.nome),
          acao: MensagensDeErro.tentarDeNovo,
        );
      });
    }
  }

  Future<void> _resolverAviso() async {
    final desfecho = await PedidoDeAviso.oferecer(
      context,
      oportunidade: OportunidadeDeAviso.primeiroPetCadastrado,
      nomeDoPet: _pet.nome,
    );
    if (desfecho != DesfechoDoPedido.registroFalhou) return;
    if (!mounted) return;
    setState(() {
      _faixa = MensagemDeErro(
        texto: TextosDaAntessala.avisoNaoFicouLigado(_pet.nome),
      );
    });
  }

  List<Widget> _linhaDaFoto(TextTheme textos, BichuCores cores) {
    final discreto = textos.bodyMedium?.copyWith(color: cores.textSecondary);
    switch (_estadoDaFoto) {
      case _EstadoDaFoto.semFoto:
      case _EstadoDaFoto.enviada:
        return const <Widget>[];

      case _EstadoDaFoto.subindo:
        return <Widget>[
          const SizedBox(height: BichuEspaco.e1),
          Text(
            TextosDoCadastro.fotoAindaSubindo(_pet.nome),
            style: discreto,
          ),
        ];

      case _EstadoDaFoto.semSinal:
        return <Widget>[
          const SizedBox(height: BichuEspaco.e2),
          FaixaDeAviso(
            peso: PesoDaFaixa.informativo,
            texto: TextosDoCadastro.fotoNaoSubiuSemSinal(_pet.nome),
            rotuloDaAcao: TextosDoCadastro.tentarEnviarAgora,
            aoTocarNaAcao: _enviarAFoto,
          ),
        ];

      case _EstadoDaFoto.recusada:
        return <Widget>[
          const SizedBox(height: BichuEspaco.e2),
          FaixaDeAviso(
            peso: PesoDaFaixa.informativo,
            texto: TextosDoCadastro.fotoNaoSubiuRecusada(_pet.nome),
          ),
        ];
    }
  }

  @override
  Widget build(BuildContext context) {
    final cores = BichuColors.of(context).cores;
    final textos = Theme.of(context).textTheme;

    return Scaffold(
      appBar: const BarraDeConta(
        titulo: 'Pet cadastrado',
        saida: TipoDeSaida.fechar,
      ),
      bottomNavigationBar: BarraDeAcaoFixa(
        acoes: <Widget>[
          BotaoPrimario(
            rotulo: TextosDoCadastro.fazerATag,
            critico: true,
            aoTocar: () => context.push(Rotas.solicitarPlaquinha, extra: _pet.id),
          ),
          TextButton(
            onPressed: () => context.go(Rotas.perfil),
            child: const Text(TextosDoCadastro.depois),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(BichuEspaco.e4),
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(
                TextosDoCadastro.tituloPetCadastrado(_pet.nome),
                style: textos.headlineSmall?.copyWith(color: cores.primary),
              ),
            ),
            const SizedBox(height: BichuEspaco.e2),
            Text(_pet.nome, style: textos.titleLarge),
            ..._linhaDaFoto(textos, cores),
            const SizedBox(height: BichuEspaco.e4),
            Text(
              TextosDoCadastro.corpoPetCadastrado,
              style: textos.bodyLarge,
            ),
            const SizedBox(height: BichuEspaco.e6),
            // O BLOCO DO CODIGO SAIU EM 18/12/2026 (Trello, *"no final fala
            // do QR CODE e do codigo que fica impresso na tag"*). Com a
            // plaquinha so NFC, o codigo nao e digitado, copiado nem impresso
            // por ninguem: quem encontra encosta o celular. A emissao continua,
            // porque e ela que liga a plaquinha ao pet; a tela so nao mostra o
            // codigo nem o `Copiar`, que serviam ao fluxo antigo.
            if (_emitindo) const Center(child: CircularProgressIndicator()),
            if (_faixa != null) ...<Widget>[
              const SizedBox(height: BichuEspaco.e6),
              FaixaDeAviso(
                peso: PesoDaFaixa.informativo,
                texto: _faixa!.texto,
                rotuloDaAcao: _faixa!.acao,
                aoTocarNaAcao: _faixa!.acao == null ? null : _emitir,
              ),
            ],
            if (_pet.redacoesDeCuidados.isNotEmpty) ...<Widget>[
              const SizedBox(height: BichuEspaco.e6),
              FaixaDeAviso(
                peso: PesoDaFaixa.informativo,
                texto: TextosDoCadastro.redacaoDeCuidados(
                  _pet.redacoesDeCuidados
                      .map((r) => r.comoSeChama)
                      .toList(growable: false),
                  _pet.nome,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

enum _EstadoDaFoto {
  /// O cadastro veio sem foto.
  semFoto,

  /// Os bytes estao a caminho.
  subindo,

  /// Os bytes chegaram e a confirmacao saiu.
  enviada,

  /// Faltou rede. Faixa informativa **com** `Enviar a foto de novo`.
  semSinal,

  /// O servidor ou o armazenamento recusaram.
  recusada,
}
