// AS PRANCHAS DOS WIDGETS COMPARTILHADOS (17/12/2026): `app/lib/widgets/`.
//
// NAO e um arquivo de teste. Aqui mora SO a lista do que e pintado: qual
// componente, em qual estado, com qual dado.
//
// O QUE FICOU FORA, E POR QUE, esta em `foraDaFolha`, no fim do arquivo. A
// regra foi uma so: componente que le o `Escopo` (36 dependencias obrigatorias)
// nao ganha bancada solta. Ele aparece nas TELAS, pintado pelo app inteiro.

import 'package:bichu/api/modelos_diretorio.dart';
import 'package:bichu/api/modelos_loja.dart';
import 'package:bichu/api/modelos_pet.dart';
import 'package:bichu/dispositivo/camera_e_galeria.dart';
import 'package:bichu/telas/casca_com_abas.dart';
import 'package:bichu/theme/bichu_colors.dart';
import 'package:bichu/theme/bichu_tokens.g.dart';
import 'package:bichu/theme/icones_da_barra.g.dart';
import 'package:bichu/widgets/acao_de_criar_flutuante.dart';
import 'package:bichu/widgets/acoes_de_criar_flutuantes.dart';
import 'package:bichu/widgets/acompanhamento_do_pedido.dart';
import 'package:bichu/widgets/alca_de_arraste.dart';
import 'package:bichu/widgets/barra_de_acao_fixa.dart';
import 'package:bichu/widgets/barra_de_listagem.dart';
import 'package:bichu/widgets/barra_do_teclado.dart';
import 'package:bichu/widgets/bloco_de_informacao.dart';
import 'package:bichu/widgets/botao_primario.dart';
import 'package:bichu/widgets/cabecalho_ilustrado.dart';
import 'package:bichu/widgets/carimbo_do_build.dart';
import 'package:bichu/widgets/carrossel_de_fotos.dart';
import 'package:bichu/widgets/cartao_de_pet.dart';
import 'package:bichu/widgets/casca_da_pagina_interna.dart';
import 'package:bichu/widgets/cidade_por_localizacao.dart';
import 'package:bichu/widgets/faixa_de_aviso.dart';
import 'package:bichu/widgets/faixa_de_imagens.dart';
import 'package:bichu/widgets/ficha_da_pessoa.dart';
import 'package:bichu/widgets/grupo_de_opcoes.dart';
import 'package:bichu/widgets/grupo_segmentado.dart';
import 'package:bichu/widgets/icone_da_barra.dart';
import 'package:bichu/widgets/icone_do_inscrito.dart';
import 'package:bichu/widgets/imagem_da_rede.dart';
import 'package:bichu/widgets/item_de_menu.dart';
import 'package:bichu/widgets/marca.dart';
import 'package:bichu/widgets/marca_da_pessoa.dart';
import 'package:bichu/widgets/moldura.dart';
import 'package:bichu/widgets/previa_da_foto.dart';
import 'package:bichu/widgets/qr_da_plaquinha.dart';
import 'package:bichu/widgets/qr_do_convite.dart';
import 'package:bichu/widgets/rodape_da_paginacao.dart';
import 'package:bichu/widgets/saida_da_tela.dart';
import 'package:bichu/widgets/seletor_de_lista.dart';
import 'package:bichu/widgets/selo_de_validado.dart';
import 'package:bichu/widgets/trilha_de_convites.dart';
import 'package:bichu/widgets/veu_do_autor_sobre_midia.dart';
import 'package:flutter/material.dart';

import 'apoio_de_previa.dart';
import 'bancada.dart';
import 'pranchas_do_tema.dart';

void _nada() {}

String _fimDaLista(int total) => 'Você viu os $total pets desta lista.';

TextEditingController _texto([String valor = '']) =>
    TextEditingController(text: valor);

// ===========================================================================
// A MASSA
// ===========================================================================

Pet petDaFolha({
  required String nome,
  String especie = 'dog',
  String status = 'active',
  String? raca = 'Vira-lata',
  String? porte = 'medium',
  String? arquivoDaFoto = 'quadrada-1.webp',
  int plaquinhas = 1,
}) => Pet.doJson(<String, dynamic>{
  'id': 'pet-$nome',
  'name': nome,
  'species': especie,
  'status': status,
  'size': porte,
  'breed_label': raca,
  'active_tag_count': plaquinhas,
  'open_case_id': status == 'lost' ? 'caso-$nome' : null,
  'photos': <dynamic>[
    if (arquivoDaFoto != null)
      <String, dynamic>{
        'id': 'foto-$nome',
        'status': 'ready',
        'is_primary': true,
        'thumb_url': foto(arquivoDaFoto),
        'card_url': foto(arquivoDaFoto),
      },
  ],
});

FotoLocal fotoLocalDaFolha(String arquivo) => FotoLocal(
  caminho: '$pastaDasFotos/$arquivo',
  tipoDeConteudo: 'image/webp',
  tamanhoEmBytes: 120000,
);

const List<OpcaoSegmentada<String>> _especies = <OpcaoSegmentada<String>>[
  OpcaoSegmentada<String>(valor: 'dog', rotulo: 'Cachorro'),
  OpcaoSegmentada<String>(valor: 'cat', rotulo: 'Gato'),
  OpcaoSegmentada<String>(valor: 'other', rotulo: 'Outro'),
];

const List<OpcaoDeLinha<String>> _portes = <OpcaoDeLinha<String>>[
  OpcaoDeLinha<String>(valor: 'small', rotulo: 'Pequeno', detalhe: 'até 10 kg'),
  OpcaoDeLinha<String>(valor: 'medium', rotulo: 'Médio', detalhe: '10 a 25 kg'),
  OpcaoDeLinha<String>(
    valor: 'large',
    rotulo: 'Grande',
    detalhe: 'mais de 25 kg',
  ),
];

const List<ItemDeLista> _racas = <ItemDeLista>[
  ItemDeLista(codigo: 'srd', rotulo: 'Vira-lata'),
  ItemDeLista(codigo: 'labrador', rotulo: 'Labrador'),
  ItemDeLista(codigo: 'poodle', rotulo: 'Poodle'),
  ItemDeLista(codigo: 'shih-tzu', rotulo: 'Shih-tzu'),
  ItemDeLista(codigo: 'golden', rotulo: 'Golden retriever'),
];

List<ItemDeLista> get racasDaFolha => _racas;

ControleDeBusca _busca({String digitado = '', String? aplicado}) =>
    ControleDeBusca(
      controlador: _texto(digitado),
      aoAplicar: (_) {},
      alcance: AlcanceDaBusca.servidor,
      termoAplicado: aplicado,
    );

ControleDeFiltro filtroDaFolha({String? especie}) => ControleDeFiltro(
  grupos: <GrupoDeFiltro>[
    GrupoDeFiltro(
      chave: 'especie',
      titulo: 'Espécie',
      opcoes: const <OpcaoDeRecorte>[
        OpcaoDeRecorte(codigo: 'dog', rotulo: 'Cachorro'),
        OpcaoDeRecorte(codigo: 'cat', rotulo: 'Gato'),
        OpcaoDeRecorte(codigo: 'other', rotulo: 'Outro'),
      ],
      selecionado: especie,
    ),
    const GrupoDeFiltro(
      chave: 'porte',
      titulo: 'Porte',
      opcoes: <OpcaoDeRecorte>[
        OpcaoDeRecorte(codigo: 'small', rotulo: 'Pequeno'),
        OpcaoDeRecorte(codigo: 'medium', rotulo: 'Médio'),
        OpcaoDeRecorte(codigo: 'large', rotulo: 'Grande'),
      ],
      selecionado: null,
    ),
  ],
);

ControleDeOrdenacao ordenacaoDaFolha() => const ControleDeOrdenacao(
  opcoes: <OpcaoDeRecorte>[
    OpcaoDeRecorte(codigo: 'recent', rotulo: 'Mais recentes'),
    OpcaoDeRecorte(codigo: 'near', rotulo: 'Mais perto'),
  ],
  efetiva: 'recent',
);

PedidoDePlaquinha _pedido(String passo, {String status = 'approved'}) =>
    PedidoDePlaquinha(
      ref: 'BCH-2026-00412',
      status: status,
      solicitadoEm: DateTime(2026, 12, 9, 10),
      passoDaEntrega: passo,
      decididoEm: DateTime(2026, 12, 10, 9),
      codigoDeRastreio: passo == 'requested' ? null : 'QB123456789BR',
      despachadoEm: passo == 'requested' ? null : DateTime(2026, 12, 12, 14),
      entregueEm: passo == 'arrived' ? DateTime(2026, 12, 15, 11) : null,
    );

const TextosDaFaixaDeImagens _textosDaFaixa = TextosDaFaixaDeImagens(
  titulo: 'Fotos',
  ajuda: 'Até 6 fotos. A primeira é a capa.',
  tirarAFoto: 'Tirar foto',
  escolherDaGaleria: 'Escolher da galeria',
  cameraNosAjustes: 'A câmera está desligada para o Bichu.',
  abrirAjustes: 'Abrir ajustes',
);

Widget _fotoDeRede(String arquivo) => Image.network(
  foto(arquivo),
  fit: BoxFit.cover,
  width: double.infinity,
  height: double.infinity,
);

// ===========================================================================
// SELECAO
// ===========================================================================

Prancha pranchaDeSelecao() => Prancha(
  arquivo: '05-selecao',
  titulo: 'Seleção: segmentado, opções e seletor de lista',
  grupos: <Grupo>[
    Grupo('GrupoSegmentado (lib/widgets/grupo_segmentado.dart)', <Peca>[
      Peca(
        nome: 'GrupoSegmentado',
        estado: 'nada escolhido',
        filho: (_) => GrupoSegmentado<String>(
          rotulo: 'Espécie',
          opcoes: _especies,
          selecionado: null,
          aoSelecionar: (_) {},
        ),
      ),
      Peca(
        nome: 'GrupoSegmentado',
        estado: 'um escolhido',
        filho: (_) => GrupoSegmentado<String>(
          rotulo: 'Espécie',
          opcoes: _especies,
          selecionado: 'dog',
          aoSelecionar: (_) {},
        ),
      ),
      Peca(
        nome: 'GrupoSegmentado',
        estado: 'erro',
        filho: (_) => GrupoSegmentado<String>(
          rotulo: 'Espécie',
          opcoes: _especies,
          selecionado: null,
          aoSelecionar: (_) {},
          erro: 'Escolha a espécie.',
        ),
      ),
    ]),
    Grupo('GrupoDeOpcoes (lib/widgets/grupo_de_opcoes.dart)', <Peca>[
      Peca(
        nome: 'GrupoDeOpcoes',
        estado: 'um escolhido, com detalhe',
        filho: (_) => GrupoDeOpcoes<String>(
          rotulo: 'Porte',
          opcoes: _portes,
          selecionado: 'medium',
          aoSelecionar: (_) {},
        ),
      ),
      Peca(
        nome: 'GrupoDeOpcoes',
        estado: 'erro',
        filho: (_) => GrupoDeOpcoes<String>(
          rotulo: 'Porte',
          opcoes: _portes,
          selecionado: null,
          aoSelecionar: (_) {},
          erro: 'Escolha o porte.',
        ),
      ),
    ]),
    Grupo('SeletorDeLista (lib/widgets/seletor_de_lista.dart)', <Peca>[
      Peca(
        nome: 'SeletorDeLista',
        estado: 'nada escolhido',
        filho: (_) => SeletorDeLista(
          rotulo: 'Raça',
          itens: _racas,
          selecionado: null,
          aoSelecionar: (_) {},
        ),
      ),
      Peca(
        nome: 'SeletorDeLista',
        estado: 'escolhido',
        filho: (_) => SeletorDeLista(
          rotulo: 'Raça',
          itens: _racas,
          selecionado: 'labrador',
          aoSelecionar: (_) {},
        ),
      ),
      Peca(
        nome: 'SeletorDeLista',
        estado: 'com ajuda',
        filho: (_) => SeletorDeLista(
          rotulo: 'Raça',
          itens: _racas,
          selecionado: null,
          aoSelecionar: (_) {},
          ajuda: 'Se não souber, escolha Vira-lata.',
        ),
      ),
      Peca(
        nome: 'SeletorDeLista',
        estado: 'erro',
        filho: (_) => SeletorDeLista(
          rotulo: 'Raça',
          itens: _racas,
          selecionado: null,
          aoSelecionar: (_) {},
          erro: 'Escolha a raça.',
        ),
      ),
      Peca(
        nome: 'SeletorDeLista',
        estado: 'desabilitado',
        filho: (_) => SeletorDeLista(
          rotulo: 'Raça',
          itens: _racas,
          selecionado: 'srd',
          aoSelecionar: (_) {},
          habilitado: false,
        ),
      ),
    ]),
  ],
);

// ===========================================================================
// CARTOES, LISTAS E PESSOAS
// ===========================================================================

Prancha pranchaDeCartoesEListas() => Prancha(
  arquivo: '07-cartoes-listas-e-pessoas',
  titulo: 'Cartões, listas e pessoas',
  grupos: <Grupo>[
    Grupo('CartaoDePet (lib/widgets/cartao_de_pet.dart)', <Peca>[
      Peca(
        nome: 'CartaoDePet',
        estado: 'com foto e plaquinha',
        filho: (_) => CartaoDePet(
          pet: petDaFolha(nome: 'Paçoca'),
          aoTocar: _nada,
        ),
      ),
      Peca(
        nome: 'CartaoDePet',
        estado: 'sem foto, sem plaquinha',
        filho: (_) => CartaoDePet(
          pet: petDaFolha(
            nome: 'Mingau',
            especie: 'cat',
            raca: 'Siamês',
            porte: 'small',
            arquivoDaFoto: null,
            plaquinhas: 0,
          ),
          aoTocar: _nada,
        ),
      ),
      Peca(
        nome: 'CartaoDePet',
        estado: 'perdido',
        filho: (_) => CartaoDePet(
          pet: petDaFolha(
            nome: 'Tobias',
            status: 'lost',
            raca: 'Labrador',
            porte: 'large',
            arquivoDaFoto: 'quadrada-3.webp',
          ),
          aoTocar: _nada,
        ),
      ),
      Peca(
        nome: 'CartaoDePet',
        estado: 'com linha de aviso',
        filho: (_) => CartaoDePet(
          pet: petDaFolha(
            nome: 'Amora',
            especie: 'cat',
            raca: 'Sem raça definida',
            porte: 'small',
            arquivoDaFoto: 'quadrada-2.webp',
          ),
          aoTocar: _nada,
          linhaDeAviso: 'A foto ainda está sendo conferida.',
        ),
      ),
    ]),
    Grupo('ItemDeMenu (lib/widgets/item_de_menu.dart)', <Peca>[
      Peca(
        nome: 'TituloDeGrupoDeMenu',
        estado: 'repouso',
        filho: (_) => const TituloDeGrupoDeMenu('Sua conta'),
      ),
      Peca(
        nome: 'ItemDeMenu',
        estado: 'repouso',
        filho: (_) =>
            const ItemDeMenu(rotulo: 'Dados pessoais', aoTocar: _nada),
      ),
      Peca(
        nome: 'ItemDeMenu',
        estado: 'com apoio',
        filho: (_) => const ItemDeMenu(
          rotulo: 'Endereço de entrega',
          apoio: 'Rua dos Pinheiros, 410, São Paulo',
          aoTocar: _nada,
        ),
      ),
      Peca(
        nome: 'ItemDeMenu',
        estado: 'com contador',
        filho: (_) => const ItemDeMenu(
          rotulo: 'Pedidos de conexão',
          contador: 3,
          rotuloDoContador: '3 pedidos novos',
          aoTocar: _nada,
        ),
      ),
      Peca(
        nome: 'ItemDeMenu',
        estado: 'crítico',
        filho: (_) => const ItemDeMenu(
          rotulo: 'Excluir a conta',
          critico: true,
          aoTocar: _nada,
        ),
      ),
    ]),
    Grupo('BlocoDeInformacao (lib/widgets/bloco_de_informacao.dart)', <Peca>[
      Peca(
        nome: 'BlocoDeInformacao',
        estado: 'título e três linhas',
        filho: (_) => const BlocoDeInformacao(
          titulo: 'O que acontece agora',
          linhas: <String>[
            'Quem está perto recebe o aviso.',
            'A página do Tobias fica pública até ele voltar.',
            'Você pode encerrar o aviso quando quiser.',
          ],
        ),
      ),
    ]),
    Grupo('Pessoas e selos', <Peca>[
      Peca(
        nome: 'FichaDaPessoa',
        estado: 'com foto e selo',
        nota: 'lib/widgets/ficha_da_pessoa.dart',
        filho: (_) => FichaDaPessoa(
          nome: 'Marina Duarte',
          urlDaFoto: foto('avatar-1.webp'),
          comSelo: true,
        ),
      ),
      Peca(
        nome: 'FichaDaPessoa',
        estado: 'sem foto, sem selo',
        filho: (_) => const FichaDaPessoa(
          nome: 'Rafael Antunes',
          urlDaFoto: null,
          comSelo: false,
        ),
      ),
      Peca(
        nome: 'MarcaDaPessoa',
        estado: 'foto, inicial, desligada',
        nota: 'lib/widgets/marca_da_pessoa.dart',
        filho: (_) => Row(
          children: <Widget>[
            MarcaDaPessoa(urlDoIcone: foto('avatar-2.webp'), inicial: 'M'),
            const SizedBox(width: BichuEspaco.e3),
            const MarcaDaPessoa(urlDoIcone: null, inicial: 'R'),
            const SizedBox(width: BichuEspaco.e3),
            const MarcaDaPessoa(
              urlDoIcone: null,
              inicial: 'C',
              desligada: true,
            ),
            const SizedBox(width: BichuEspaco.e3),
            const MarcaDaPessoa(urlDoIcone: null, inicial: 'A', lado: 64),
          ],
        ),
      ),
      Peca(
        nome: 'NomeComSelo',
        estado: 'com e sem selo',
        nota: 'lib/widgets/selo_de_validado.dart',
        filho: (_) => const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            NomeComSelo(nome: 'Clínica Vila Bichos', comSelo: true),
            SizedBox(height: BichuEspaco.e2),
            NomeComSelo(nome: 'Pet shop do bairro', comSelo: false),
          ],
        ),
      ),
      Peca(
        nome: 'SeloDeValidado',
        estado: 'repouso',
        solta: true,
        filho: (_) => const SeloDeValidado(),
      ),
      Peca(
        nome: 'IconeDoInscrito',
        estado: 'veterinário, banho e tosa, loja, ONG',
        nota: 'lib/widgets/icone_do_inscrito.dart',
        filho: (_) => const Row(
          children: <Widget>[
            IconeDoInscrito(
              atividade: AtividadeDoDiretorio.vet,
              tipoDeEntidade: TipoDeEntidade.profissional,
              largura: 64,
            ),
            SizedBox(width: BichuEspaco.e3),
            IconeDoInscrito(
              atividade: AtividadeDoDiretorio.groomer,
              tipoDeEntidade: TipoDeEntidade.profissional,
              largura: 64,
            ),
            SizedBox(width: BichuEspaco.e3),
            IconeDoInscrito(
              atividade: AtividadeDoDiretorio.store,
              tipoDeEntidade: TipoDeEntidade.profissional,
              largura: 64,
            ),
            SizedBox(width: BichuEspaco.e3),
            IconeDoInscrito(
              atividade: null,
              tipoDeEntidade: TipoDeEntidade.organizacao,
              largura: 64,
            ),
          ],
        ),
      ),
    ]),
  ],
);

// ===========================================================================
// AVISOS, ESTADOS E ANDAMENTO
// ===========================================================================

Prancha pranchaDeAvisosEEstados() => Prancha(
  arquivo: '08-avisos-e-estados',
  titulo: 'Avisos e estados',
  grupos: <Grupo>[
    Grupo('FaixaDeAviso (lib/widgets/faixa_de_aviso.dart)', <Peca>[
      Peca(
        nome: 'FaixaDeAviso',
        estado: 'erro',
        filho: (_) => const FaixaDeAviso(
          texto: 'Não deu para salvar. Confira a conexão e tente de novo.',
        ),
      ),
      Peca(
        nome: 'FaixaDeAviso',
        estado: 'erro com ação',
        filho: (_) => const FaixaDeAviso(
          texto: 'Não deu para carregar os pets.',
          rotuloDaAcao: 'Tentar de novo',
          aoTocarNaAcao: _nada,
        ),
      ),
      Peca(
        nome: 'FaixaDeAviso',
        estado: 'informativo',
        filho: (_) => const FaixaDeAviso(
          peso: PesoDaFaixa.informativo,
          texto: 'A foto está sendo conferida e aparece em instantes.',
        ),
      ),
      Peca(
        nome: 'FaixaDeAviso',
        estado: 'informativo com ação',
        filho: (_) => const FaixaDeAviso(
          peso: PesoDaFaixa.informativo,
          texto: 'Os termos de uso mudaram.',
          rotuloDaAcao: 'Ler e aceitar',
          aoTocarNaAcao: _nada,
        ),
      ),
    ]),
    Grupo('EstadoVazio (lib/telas/casca_com_abas.dart)', <Peca>[
      Peca(
        nome: 'EstadoVazio',
        estado: 'sem ação',
        nota: 'mora em lib/telas, não em lib/widgets',
        filho: (_) => const EstadoVazio(
          titulo: 'Nenhum pet perdido por aqui',
          explicacao:
              'Quando alguém avisar que um pet sumiu perto de você, ele '
              'aparece nesta lista.',
        ),
      ),
      Peca(
        nome: 'EstadoVazio',
        estado: 'com ação',
        filho: (_) => const EstadoVazio(
          titulo: 'Você ainda não cadastrou um pet',
          explicacao:
              'O cadastro leva dois minutos e deixa a plaquinha pronta '
              'para pedir.',
          acao: BotaoPrimario(rotulo: 'Cadastrar pet', aoTocar: _nada),
        ),
      ),
    ]),
    Grupo('RodapeDaPaginacao (lib/widgets/rodape_da_paginacao.dart)', <Peca>[
      Peca(
        nome: 'RodapeDaPaginacao',
        estado: 'há mais para carregar',
        filho: (_) => RodapeDaPaginacao(
          carregados: 20,
          total: 57,
          aoPedirMais: _nada,
          fimDaLista: _fimDaLista,
        ),
      ),
      Peca(
        nome: 'RodapeDaPaginacao',
        estado: 'carregando',
        filho: (_) => RodapeDaPaginacao(
          carregados: 20,
          total: 57,
          aoPedirMais: _nada,
          fimDaLista: _fimDaLista,
          carregando: true,
        ),
      ),
      Peca(
        nome: 'RodapeDaPaginacao',
        estado: 'falha',
        filho: (_) => RodapeDaPaginacao(
          carregados: 20,
          total: 57,
          aoPedirMais: _nada,
          fimDaLista: _fimDaLista,
          textoDaFalha: 'Não deu para carregar mais.',
        ),
      ),
      Peca(
        nome: 'RodapeDaPaginacao',
        estado: 'fim da lista',
        filho: (_) => RodapeDaPaginacao(
          carregados: 57,
          total: 57,
          aoPedirMais: _nada,
          fimDaLista: _fimDaLista,
        ),
      ),
    ]),
    Grupo(
      'CaixaDeLocalizacao (lib/widgets/cidade_por_localizacao.dart)',
      <Peca>[
        Peca(
          nome: 'CaixaDeLocalizacao',
          estado: 'com cidade em uso',
          nota: 'não pinta nada: a caixa só aparece sem cidade',
          filho: (_) => const CaixaDeLocalizacao(
            cidadeEmUso: 'São Paulo',
            explicacao: 'Mostrando o que está perto de São Paulo.',
            podeOferecer: true,
            aviso: null,
            aoUsarLocalizacao: _nada,
          ),
        ),
        Peca(
          nome: 'CaixaDeLocalizacao',
          estado: 'sem cidade, pode oferecer',
          filho: (_) => const CaixaDeLocalizacao(
            cidadeEmUso: null,
            explicacao: 'Use a sua localização para ver o que está perto.',
            podeOferecer: true,
            aviso: null,
            aoUsarLocalizacao: _nada,
          ),
        ),
        Peca(
          nome: 'CaixaDeLocalizacao',
          estado: 'procurando',
          filho: (_) => const CaixaDeLocalizacao(
            cidadeEmUso: null,
            explicacao: 'Use a sua localização para ver o que está perto.',
            podeOferecer: true,
            aviso: AvisoDaCidadeDoAparelho.procurando,
            aoUsarLocalizacao: null,
          ),
        ),
        Peca(
          nome: 'CaixaDeLocalizacao',
          estado: 'sem permissão',
          filho: (_) => const CaixaDeLocalizacao(
            cidadeEmUso: null,
            explicacao: 'Use a sua localização para ver o que está perto.',
            podeOferecer: true,
            aviso: AvisoDaCidadeDoAparelho.semPermissao,
            aoUsarLocalizacao: _nada,
          ),
        ),
      ],
    ),
  ],
);

Prancha pranchaDeAndamento() => Prancha(
  arquivo: '09-andamento',
  titulo: 'Andamento: passos, pedido e trilha',
  grupos: <Grupo>[
    Grupo('Andamento', <Peca>[
      Peca(
        nome: 'IndicadorDePasso',
        estado: 'passo 2 de 4',
        nota: 'lib/widgets/barra_de_acao_fixa.dart',
        filho: (_) =>
            const IndicadorDePasso(passo: 2, total: 4, titulo: 'Como ele é'),
      ),
      Peca(
        nome: 'AcompanhamentoDoPedido',
        estado: 'em preparação',
        nota: 'lib/widgets/acompanhamento_do_pedido.dart',
        filho: (_) => AcompanhamentoDoPedido(pedido: _pedido('requested')),
      ),
      Peca(
        nome: 'AcompanhamentoDoPedido',
        estado: 'enviada, com rastreio',
        filho: (_) => AcompanhamentoDoPedido(pedido: _pedido('in_transit')),
      ),
      Peca(
        nome: 'AcompanhamentoDoPedido',
        estado: 'entregue',
        filho: (_) => AcompanhamentoDoPedido(pedido: _pedido('arrived')),
      ),
      Peca(
        nome: 'AcompanhamentoDoPedido',
        estado: 'recusado',
        filho: (_) => AcompanhamentoDoPedido(
          pedido: _pedido('requested', status: 'declined'),
        ),
      ),
      Peca(
        nome: 'TrilhaDeConvites',
        estado: 'nenhum convite',
        nota: 'lib/widgets/trilha_de_convites.dart',
        filho: (_) => const TrilhaDeConvites(quantos: 0),
      ),
      Peca(
        nome: 'TrilhaDeConvites',
        estado: 'três convites aceitos',
        filho: (_) => const TrilhaDeConvites(quantos: 3),
      ),
    ]),
  ],
);

// ===========================================================================
// MIDIA, MARCA E ILUSTRACAO
// ===========================================================================

Prancha pranchaDeMidia() => Prancha(
  arquivo: '10-midia',
  titulo: 'Mídia: moldura, imagem e fotos',
  grupos: <Grupo>[
    Grupo('Moldura (lib/widgets/moldura.dart)', <Peca>[
      Peca(
        nome: 'Moldura',
        estado: 'vazia, carregando, com foto (56)',
        nota: 'larguraFotoSm 56, proporção 1,1',
        filho: (_) => Row(
          children: <Widget>[
            const Moldura(largura: BichuMoldura.larguraFotoSm),
            const SizedBox(width: BichuEspaco.e4),
            const Moldura(
              largura: BichuMoldura.larguraFotoSm,
              estado: EstadoDaMoldura.carregando,
            ),
            const SizedBox(width: BichuEspaco.e4),
            Moldura(
              largura: BichuMoldura.larguraFotoSm,
              estado: EstadoDaMoldura.repouso,
              filho: _fotoDeRede('quadrada-1.webp'),
            ),
          ],
        ),
      ),
      Peca(
        nome: 'Moldura',
        estado: 'vazia e com foto (160)',
        nota: 'larguraFotoLg 160',
        filho: (_) => Row(
          children: <Widget>[
            const Moldura(largura: BichuMoldura.larguraFotoLg),
            const SizedBox(width: BichuEspaco.e4),
            Moldura(
              largura: BichuMoldura.larguraFotoLg,
              estado: EstadoDaMoldura.repouso,
              filho: _fotoDeRede('quadrada-4.webp'),
            ),
          ],
        ),
      ),
    ]),
    Grupo('Imagem', <Peca>[
      Peca(
        nome: 'ImagemDaRede',
        estado: 'carregada, 16:9',
        nota: 'lib/widgets/imagem_da_rede.dart',
        filho: (_) => ImagemDaRede(
          url: foto('encontro-na-praca.webp'),
          descricao: 'Encontro na praça',
          proporcao: 16 / 9,
        ),
      ),
      Peca(
        nome: 'ImagemDaRede',
        estado: 'falha',
        filho: (_) => ImagemDaRede(
          url: foto('arquivo-que-nao-existe.webp'),
          descricao: 'Foto que não carregou',
          proporcao: 16 / 9,
        ),
      ),
      Peca(
        nome: 'ImagemDaRede',
        estado: 'falha com tentar de novo',
        filho: (_) => ImagemDaRede(
          url: foto('outro-arquivo-que-nao-existe.webp'),
          descricao: 'Foto que não carregou',
          proporcao: 16 / 9,
          aoTocarNaFalha: _nada,
          textoDaFalha: 'A foto não carregou. Toque para tentar de novo.',
        ),
      ),
      Peca(
        nome: 'CarrosselDeFotos',
        estado: 'três fotos, na primeira',
        nota: 'lib/widgets/carrossel_de_fotos.dart',
        sangra: true,
        filho: (_) => CarrosselDeFotos(
          titulo: 'Bebedouro de passeio',
          altura: 260,
          fotos: <ImagemDoProduto>[
            ImagemDoProduto(
              url: foto('quadrada-5.webp'),
              textoAlternativo: 'Dois cachorros bebendo água no bebedouro',
            ),
            ImagemDoProduto(
              url: foto('quadrada-6.webp'),
              textoAlternativo: null,
            ),
            ImagemDoProduto(
              url: foto('quadrada-2.webp'),
              textoAlternativo: null,
            ),
          ],
        ),
      ),
      Peca(
        nome: 'VeuDoAutorSobreMidia',
        estado: 'faixa no topo de uma foto',
        nota:
            'lib/widgets/veu_do_autor_sobre_midia.dart. Posicionado '
            'como o Mural posiciona; o cartão inteiro está nas telas.',
        sangra: true,
        filho: (contexto) => SizedBox(
          height: 200,
          child: Stack(
            fit: StackFit.expand,
            children: <Widget>[
              _fotoDeRede('post-mural-1.webp'),
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                child: VeuDoAutorSobreMidia(
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: Text(
                      'Marina Duarte',
                      style: Theme.of(contexto).textTheme.labelLarge?.copyWith(
                        color: BichuColors.of(contexto).cores.textOnInverse,
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
      Peca(
        nome: 'PreviaDaFoto',
        estado: 'vazia',
        nota: 'lib/widgets/previa_da_foto.dart',
        filho: (_) => const PreviaDaFoto(
          foto: null,
          descricao: 'Foto do pet',
          altura: 160,
          vazio: 'Nenhuma foto escolhida ainda.',
        ),
      ),
      Peca(
        nome: 'PreviaDaFoto',
        estado: 'com foto do aparelho',
        filho: (_) => PreviaDaFoto(
          foto: fotoLocalDaFolha('quadrada-3.webp'),
          descricao: 'Foto do pet',
          altura: 200,
        ),
      ),
      Peca(
        nome: 'FaixaDeImagens',
        estado: 'vazia',
        nota: 'lib/widgets/faixa_de_imagens.dart',
        filho: (_) => FaixaDeImagens(
          imagens: const <FotoLocal>[],
          enviando: false,
          permissao: EstadoDaPermissao.concedida,
          textos: _textosDaFaixa,
          aoTirar: _nada,
          aoEscolher: _nada,
          aoAbrirAjustes: _nada,
          aoMover: (_, _) {},
          aoRemover: (_) {},
        ),
      ),
      Peca(
        nome: 'FaixaDeImagens',
        estado: 'duas fotos',
        filho: (_) => FaixaDeImagens(
          imagens: <FotoLocal>[
            fotoLocalDaFolha('quadrada-1.webp'),
            fotoLocalDaFolha('quadrada-2.webp'),
          ],
          enviando: false,
          permissao: EstadoDaPermissao.concedida,
          textos: _textosDaFaixa,
          aoTirar: _nada,
          aoEscolher: _nada,
          aoAbrirAjustes: _nada,
          aoMover: (_, _) {},
          aoRemover: (_) {},
        ),
      ),
      Peca(
        nome: 'FaixaDeImagens',
        estado: 'câmera negada para sempre',
        filho: (_) => FaixaDeImagens(
          imagens: const <FotoLocal>[],
          enviando: false,
          permissao: EstadoDaPermissao.negadaPermanentemente,
          textos: _textosDaFaixa,
          aoTirar: _nada,
          aoEscolher: _nada,
          aoAbrirAjustes: _nada,
          aoMover: (_, _) {},
          aoRemover: (_) {},
        ),
      ),
    ]),
  ],
);

Prancha pranchaDeMarcaEIlustracao() => Prancha(
  arquivo: '11-marca-ilustracao-e-qr',
  titulo: 'Marca, ilustração e QR',
  grupos: <Grupo>[
    Grupo('Marca e ilustração', <Peca>[
      Peca(
        nome: 'MarcaSimbolo',
        estado: 'altura 48 e 24',
        nota: 'lib/widgets/marca.dart',
        filho: (_) => const Row(
          children: <Widget>[
            MarcaSimbolo(altura: 48),
            SizedBox(width: BichuEspaco.e6),
            MarcaSimbolo(altura: 24),
          ],
        ),
      ),
      Peca(
        nome: 'MarcaLockup',
        estado: 'largura 200 e 120',
        filho: (_) => const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            MarcaLockup(largura: 200),
            SizedBox(height: BichuEspaco.e4),
            MarcaLockup(largura: 120),
          ],
        ),
      ),
      Peca(
        nome: 'CabecalhoIlustrado',
        estado: 'cadastro de pet',
        nota:
            'lib/widgets/cabecalho_ilustrado.dart. As oito '
            'ilustrações dos formulários seguem abaixo.',
        filho: (_) => const Center(
          child: CabecalhoIlustrado(
            caminho: IlustracoesDosFormularios.cadastroDePet,
            alturaDaTela: alturaDoCelular,
          ),
        ),
      ),
      for (final ilustracao in const <(String, String)>[
        ('plaquinha', IlustracoesDosFormularios.plaquinha),
        ('endereço de entrega', IlustracoesDosFormularios.enderecoDeEntrega),
        ('criar conta', IlustracoesDosFormularios.criarConta),
        ('dados pessoais', IlustracoesDosFormularios.dadosPessoais),
        ('publicar no Mural', IlustracoesDosFormularios.publicarNoMural),
        ('criar encontro', IlustracoesDosFormularios.criarEncontro),
        ('sugerir profissional', IlustracoesDosFormularios.sugerirProfissional),
      ])
        Peca(
          nome: 'CabecalhoIlustrado',
          estado: ilustracao.$1,
          filho: (_) => Center(
            child: CabecalhoIlustrado(
              caminho: ilustracao.$2,
              alturaDaTela: alturaDoCelular,
            ),
          ),
        ),
      Peca(
        nome: 'IconeDaBarra',
        estado: 'os dez desenhos: repouso e selecionado',
        nota:
            'lib/widgets/icone_da_barra.dart. Existem no código e a '
            'barra de baixo HOJE pinta glifo do Material '
            '(fonteAtivaDaBarra).',
        filho: (contexto) {
          final cores = BichuColors.of(contexto).cores;
          const pares = <(String, DesenhoDoIcone, DesenhoDoIcone)>[
            ('Pets', IconesDaBarra.pets, IconesDaBarra.petsSelecionado),
            ('Rede', IconesDaBarra.rede, IconesDaBarra.redeSelecionado),
            ('Mural', IconesDaBarra.mural, IconesDaBarra.muralSelecionado),
            ('Loja', IconesDaBarra.loja, IconesDaBarra.lojaSelecionado),
            ('AuAu', IconesDaBarra.auau, IconesDaBarra.auauSelecionado),
          ];
          return Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: <Widget>[
              for (final par in pares)
                Column(
                  children: <Widget>[
                    IconTheme(
                      data: IconThemeData(color: cores.textSecondary, size: 24),
                      child: IconeDaBarra(par.$2),
                    ),
                    const SizedBox(height: BichuEspaco.e2),
                    IconTheme(
                      data: IconThemeData(
                        color: cores.onPrimaryContainer,
                        size: 24,
                      ),
                      child: IconeDaBarra(par.$3),
                    ),
                    const SizedBox(height: BichuEspaco.e1),
                    Text(
                      par.$1,
                      style: Theme.of(contexto).textTheme.labelMedium,
                    ),
                  ],
                ),
            ],
          );
        },
      ),
    ]),
    Grupo('QR', <Peca>[
      Peca(
        nome: 'QrDoConvite',
        estado: 'com token',
        solta: true,
        nota: 'lib/widgets/qr_do_convite.dart',
        filho: (_) => const QrDoConvite(
          token: 'https://bichu.app/c/previa-da-folha-17-12',
        ),
      ),
      Peca(
        nome: 'QrDaPlaquinha',
        estado: 'sem plaquinha',
        nota: 'lib/widgets/qr_da_plaquinha.dart',
        filho: (_) => const QrDaPlaquinha(
          estado: EstadoDoQrDaPlaquinha.semTag,
          provedor: null,
          sufixo: '',
          nomeDoPet: 'Paçoca',
          aoTentarDeNovo: _nada,
        ),
      ),
      Peca(
        nome: 'QrDaPlaquinha',
        estado: 'carregando',
        filho: (_) => const QrDaPlaquinha(
          estado: EstadoDoQrDaPlaquinha.carregando,
          provedor: null,
          sufixo: 'A7K2',
          nomeDoPet: 'Paçoca',
          aoTentarDeNovo: _nada,
        ),
      ),
      Peca(
        nome: 'QrDaPlaquinha',
        estado: 'falhou',
        filho: (_) => const QrDaPlaquinha(
          estado: EstadoDoQrDaPlaquinha.falhou,
          provedor: null,
          sufixo: 'A7K2',
          nomeDoPet: 'Paçoca',
          aoTentarDeNovo: _nada,
        ),
      ),
    ]),
  ],
);

// ===========================================================================
// BARRAS E ACOES
// ===========================================================================

Prancha pranchaDeBarrasEAcoes() => Prancha(
  arquivo: '12-barras-e-acoes',
  titulo: 'Barras, navegação e ações fixas',
  grupos: <Grupo>[
    Grupo(
      'Barras do tema (appBarTheme e navigationBarTheme)',
      pecasDasBarrasDoTema(),
    ),
    Grupo('Barra de topo do sistema (lib/widgets/saida_da_tela.dart)', <Peca>[
      Peca(
        nome: 'BarraDeConta',
        estado: 'saída de voltar',
        sangra: true,
        altura: BichuAlvoDeToque.critico,
        filho: (_) => const BarraDeConta(
          titulo: 'Dados pessoais',
          saida: TipoDeSaida.voltar,
        ),
      ),
      Peca(
        nome: 'BarraDeConta',
        estado: 'saída de fechar',
        sangra: true,
        altura: BichuAlvoDeToque.critico,
        filho: (_) => const BarraDeConta(
          titulo: 'Cadastrar pet',
          saida: TipoDeSaida.fechar,
        ),
      ),
      Peca(
        nome: 'SaidaDaTela',
        estado: 'voltar e fechar',
        filho: (_) => const Row(
          children: <Widget>[
            SaidaDaTela(tipo: TipoDeSaida.voltar),
            SaidaDaTela(tipo: TipoDeSaida.fechar),
          ],
        ),
      ),
      Peca(
        nome: 'BotaoVoltarNaBarra',
        estado: 'repouso',
        nota: 'lib/widgets/casca_da_pagina_interna.dart',
        filho: (_) =>
            const Row(children: <Widget>[BotaoVoltarNaBarra(aoTocar: _nada)]),
      ),
      Peca(
        nome: 'BotaoVoltarSobreMidia',
        estado: 'sobre uma foto',
        sangra: true,
        filho: (_) => SizedBox(
          height: 120,
          child: Stack(
            fit: StackFit.expand,
            children: <Widget>[
              _fotoDeRede('vizinhos-no-passeio.webp'),
              const Positioned(
                left: BichuEspaco.e2,
                top: BichuEspaco.e2,
                child: BotaoVoltarSobreMidia(aoTocar: _nada),
              ),
            ],
          ),
        ),
      ),
    ]),
    Grupo('BarraDeListagem (lib/widgets/barra_de_listagem.dart)', <Peca>[
      Peca(
        nome: 'BarraDeListagem',
        estado: 'só filtro e ordenação',
        filho: (_) => BarraDeListagem(
          total: 57,
          filtro: filtroDaFolha(),
          ordenacao: ordenacaoDaFolha(),
          aoAplicar: (_) {},
        ),
      ),
      Peca(
        nome: 'BarraDeListagem',
        estado: 'busca, filtro e ordenação',
        filho: (_) => BarraDeListagem(
          total: 57,
          busca: _busca(),
          filtro: filtroDaFolha(),
          ordenacao: ordenacaoDaFolha(),
          aoAplicar: (_) {},
        ),
      ),
      Peca(
        nome: 'BarraDeListagem',
        estado: 'busca aplicada e um filtro ativo',
        filho: (_) => BarraDeListagem(
          total: 4,
          busca: _busca(digitado: 'labrador', aplicado: 'labrador'),
          filtro: filtroDaFolha(especie: 'dog'),
          ordenacao: ordenacaoDaFolha(),
          aoAplicar: (_) {},
          substantivo: const SubstantivoDaListagem(
            singular: 'pet',
            plural: 'pets',
          ),
        ),
      ),
      Peca(
        nome: 'LinhaDeBuscaDaListagem',
        estado: 'busca com filtro ao lado',
        filho: (_) => LinhaDeBuscaDaListagem(
          total: 57,
          busca: _busca(),
          filtro: filtroDaFolha(),
          ordenacao: ordenacaoDaFolha(),
          aoAplicar: (_) {},
        ),
      ),
      Peca(
        nome: 'CampoDeBuscaDaListagem',
        estado: 'vazio',
        filho: (_) => CampoDeBuscaDaListagem(busca: _busca()),
      ),
      Peca(
        nome: 'CampoDeBuscaDaListagem',
        estado: 'digitado',
        filho: (_) =>
            CampoDeBuscaDaListagem(busca: _busca(digitado: 'clínica')),
      ),
      Peca(
        nome: 'BotaoDeAcaoDaListagem',
        estado: 'sem e com distintivo',
        filho: (_) => Row(
          children: <Widget>[
            BotaoDeAcaoDaListagem(
              acao: AcaoDeListagem(rotulo: 'Filtrar', aoTocar: _nada),
            ),
            const SizedBox(width: BichuEspaco.e4),
            BotaoDeAcaoDaListagem(
              acao: AcaoDeListagem(
                rotulo: 'Filtrar',
                aoTocar: _nada,
                distintivo: '2',
              ),
            ),
          ],
        ),
      ),
      Peca(
        nome: 'GatilhoDeRecorteNoCorpo',
        estado: 'repouso',
        filho: (_) => GatilhoDeRecorteNoCorpo(
          acao: AcaoDeListagem(rotulo: 'Filtrar e ordenar', aoTocar: _nada),
        ),
      ),
    ]),
    Grupo('Ações fixas e flutuantes', <Peca>[
      Peca(
        nome: 'BarraDeAcaoFixa',
        estado: 'uma ação',
        nota: 'lib/widgets/barra_de_acao_fixa.dart',
        sangra: true,
        filho: (_) => const BarraDeAcaoFixa(
          acoes: <Widget>[BotaoPrimario(rotulo: 'Continuar', aoTocar: _nada)],
        ),
      ),
      Peca(
        nome: 'BarraDeAcaoFixa',
        estado: 'duas ações',
        sangra: true,
        filho: (_) => const BarraDeAcaoFixa(
          acoes: <Widget>[
            BotaoPrimario(rotulo: 'Salvar', aoTocar: _nada),
            BotaoSecundario(rotulo: 'Cancelar', aoTocar: _nada),
          ],
        ),
      ),
      Peca(
        nome: 'BarraDoTeclado',
        estado: 'repouso',
        nota: 'lib/widgets/barra_do_teclado.dart',
        sangra: true,
        filho: (_) => const BarraDoTeclado(aoConcluir: _nada),
      ),
      Peca(
        nome: 'AcaoDeCriarFlutuante',
        estado: 'repouso',
        nota: 'lib/widgets/acao_de_criar_flutuante.dart',
        filho: (_) => const Align(
          alignment: Alignment.centerRight,
          child: AcaoDeCriarFlutuante(
            icone: Icons.add,
            rotulo: 'Publicar',
            aoTocar: _nada,
          ),
        ),
      ),
      Peca(
        nome: 'AcoesDeCriarFlutuantes',
        estado: 'principal e mais opções',
        nota: 'lib/widgets/acoes_de_criar_flutuantes.dart',
        filho: (_) => Align(
          alignment: Alignment.centerRight,
          child: AcoesDeCriarFlutuantes(
            principal: OpcaoDeCriar(
              icone: Icons.campaign_outlined,
              rotulo: 'Avisar que sumiu',
              aoTocar: _nada,
            ),
            rotuloDasOutras: 'Mais opções',
            tituloDaFolha: 'O que você quer fazer',
            outras: <OpcaoDeCriar>[
              OpcaoDeCriar(
                icone: Icons.visibility_outlined,
                rotulo: 'Avisar que achei um pet',
                aoTocar: _nada,
              ),
              OpcaoDeCriar(
                icone: Icons.pets_outlined,
                rotulo: 'Cadastrar pet',
                aoTocar: _nada,
              ),
            ],
          ),
        ),
      ),
      Peca(
        nome: 'AlcaDeArraste',
        estado: 'repouso',
        nota: 'lib/widgets/alca_de_arraste.dart',
        filho: (_) => const Center(child: AlcaDeArraste()),
      ),
      Peca(
        nome: 'CarimboDoBuild',
        estado: 'versão e commit',
        nota: 'lib/widgets/carimbo_do_build.dart',
        filho: (_) => const Center(child: CarimboDoBuild()),
      ),
    ]),
  ],
);

// ===========================================================================
// O QUE FICOU FORA DA FOLHA
// ===========================================================================

/// Os arquivos de `lib/widgets/` que NAO viraram peca de prancha, e o motivo.
/// O gerador imprime esta lista; o LEVANTAMENTO a repete.
const Map<String, String> foraDaFolha = <String, String>{
  'aviso_que_chegou.dart':
      'Lê Escopo.avisosRecebidos. Aparece na casca quando um aviso chega com '
      'o app aberto.',
  'convite_de_passkey.dart':
      'Lê Escopo.passkeyNesteAparelho e a sessão. Folha do fim do cadastro.',
  'convite_para_entrar.dart':
      'Lê Escopo.sessao e Escopo.guarda. Está nas telas: é o corpo das abas '
      'para quem não entrou.',
  'arrastar_para_atualizar.dart':
      'Comportamento (gesto de puxar), sem aparência em repouso.',
  'listagem_preservada.dart':
      'Comportamento (guarda a rolagem), sem aparência.',
  'imagem_em_cache.dart': 'Provedor de imagem, sem aparência própria.',
};
