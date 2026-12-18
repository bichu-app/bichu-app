// A MASSA DOS RETRATOS DO APP (17/12/2026).
//
// NAO e um arquivo de teste. E o complemento de `massa_da_casca.dart` para o
// gerador `gerar_retratos_do_app.dart`: as telas internas (detalhe de evento,
// conversa, conexoes, perfil de pessoa, achado, caso publico...) pedem
// enderecos que a casca nao precisava. Cada resposta segue o formato do
// contrato (`openapi.yaml`) e o modelo que a le em `lib/api/`, com dado
// plausivel do mesmo bairro da casca e as mesmas fotos do repositorio.
//
// O QUE ESTA MASSA NAO RESPONDE cai na rede da casca, que devolve 404 e anota
// o pedido em `pedidosSemResposta`: a regra de "a rede nao inventa silencio"
// continua valendo.
//
// Os `extra` das rotas que so existem no meio de um fluxo (escolher o pet
// perdido, onde e quando, alcance, caso aberto, pet cadastrado, achado
// registrado, encontrei este pet, pet da tag) tambem moram aqui: sao montados
// pelos MESMOS `doJson` que o app usa ao ler a resposta do servidor.

import 'dart:convert';

import 'package:bichu/api/modelos_achado.dart';
import 'package:bichu/api/modelos_caso.dart';
import 'package:bichu/api/modelos_perdido.dart';
import 'package:bichu/api/modelos_pet.dart';
import 'package:bichu/perdido/quando_foi_visto.dart';
import 'package:bichu/perdido/rascunho_do_caso.dart';
import 'package:bichu/telas/achado/resultado_do_achado.dart';
import 'package:bichu/telas/perdido/resultado_da_abertura.dart';
import 'package:bichu/telas/pet/resultado_do_cadastro.dart';
import 'package:http/http.dart' as http;

import '../rede/fixtures_da_rede.dart'
    show encontroPublico, imagem, localizacao;
import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';
import 'massa_da_casca.dart';

/// O id da conversa aberta no retrato 31, o mesmo da primeira linha da lista.
const String idDaConversa = 'c-1';

/// O id da CONVERSA ENTRE CONEXOES (18/12/2026), aberta no retrato 39.
const String idDaConversaDeConexao = 'c-conexao';

/// Os recortes dos retratos da conversa entre conexoes. O gerador os poe de
/// volta no padrao antes de cada retrato.
///
/// [retratoSemConexoes]: `GET /v1/connections` vazio (a escolha sem ninguem).
/// [retratoListaComConexao]: a lista de conversas com a de conexao no topo.
bool retratoSemConexoes = false;
bool retratoListaComConexao = false;

/// Os recortes da escolha do apelido (apelido obrigatorio, 18/12/2026).
///
/// [retratoSemApelido]: a conta da massa sem apelido, na sessao E em
/// `GET /v1/me` (senao a tela le o servidor e libera a pessoa).
/// [retratoApelidoTomado]: `PATCH /v1/me` recusa o apelido como em uso, com o
/// mesmo corpo que o servidor monta em `recusaDeApelidoTomado`.
bool retratoSemApelido = false;
bool retratoApelidoTomado = false;

/// O e-mail da conta da massa, para a tela de verificacao.
const String emailDaConta = 'marina@exemplo.com.br';

// ---------------------------------------------------------------------------
// Os pets como o app os le
// ---------------------------------------------------------------------------

/// A Amora PERDIDA: o mesmo pet da casca, com o caso aberto.
Map<String, dynamic> amoraPerdida() => <String, dynamic>{
  ...meusPets().last,
  'status': 'lost',
  'open_case_id': 'caso-amora',
};

Pet petDaMassa() => Pet.doJson(meusPets().first);

List<Pet> petsDaMassa() => meusPets().map(Pet.doJson).toList(growable: false);

Map<String, dynamic> _casoDaAmora() => <String, dynamic>{
  'id': 'caso-amora',
  'pet_id': idDoPetPerdido,
  'status': 'open',
  'opened_at': '2026-12-16T21:10:00Z',
  'last_seen_at': '2026-12-16T19:30:00Z',
  'area_label': 'Pinheiros, São Paulo',
  'has_location': true,
  'description':
      'Saiu pelo portão da garagem. Atende pelo nome e tem medo de '
      'moto.',
  'alert': <String, dynamic>{
    'reach_status': 'computed',
    'recipients_total': 38,
    'radius_m': 5000,
  },
  'share_url': 'https://bichu.app/p/tok-amora',
};

// ---------------------------------------------------------------------------
// Os extras dos fluxos
// ---------------------------------------------------------------------------

/// F3.1: o rascunho de quem acabou de escolher o pet.
RascunhoDoCaso rascunhoDoCaso() => RascunhoDoCaso(
  pet: petDaMassa(),
  quando: QuandoFoiVisto.hojeMaisCedo,
  bairro: 'Pinheiros',
  cidade: 'São Paulo',
  uf: 'SP',
  descricao: 'Saiu pelo portão da garagem, assustado com fogos.',
);

/// F3.3: o caso aberto, com o alcance calculado.
ResultadoDaAbertura casoAbertoDaMassa() => ResultadoDaAbertura.aberto(
  pet: petDaMassa(),
  caso: CasoDePerdido.doJson(<String, dynamic>{
    ..._casoDaAmora(),
    'id': 'caso-pacoca',
    'pet_id': idDoPet,
  }),
);

/// F1.6: o pet que acabou de ser cadastrado.
ResultadoDoCadastro petCadastradoDaMassa() =>
    ResultadoDoCadastro(pet: petDaMassa());

Map<String, dynamic> _achado() => <String, dynamic>{
  'id': 'achado-1',
  'origin': 'stray_report',
  'status': 'matched',
  'area_label': 'Vila Madalena, São Paulo',
  'found_at': '2026-12-17T09:40:00Z',
  'created_at': '2026-12-17T09:45:00Z',
  'photo_url': foto('achado-na-calcada.webp'),
  'notes': 'Estava na calçada da padaria, sem coleira, bem manso.',
  'conversation_id': idDaConversa,
  'matched_pet': <String, dynamic>{
    'display_name': 'Tobias',
    'photo_url': foto('quadrada-3.webp'),
  },
};

/// F4.3: o achado registrado.
ResultadoDoAchado achadoRegistradoDaMassa() =>
    ResultadoDoAchado.registrado(achado: AchadoRegistrado.doJson(_achado()));

Map<String, dynamic> _perdidoDoTobias() => <String, dynamic>{
  ...perdidos()['items'][0] as Map<String, dynamic>,
};

/// F4.1: o perdido da lista publica que a pessoa reconheceu.
PerdidoPublico perdidoDaMassa() => PerdidoPublico.doJson(_perdidoDoTobias());

/// A pagina do pet pela plaquinha, como o servidor resolve o codigo.
TagResolvida tagDaMassa() => TagResolvida.doJson(<String, dynamic>{
  'viewer': 'anonymous',
  'pet': <String, dynamic>{
    'display_name': 'Paçoca',
    'species': 'dog',
    'breed_label': 'Vira-lata',
    'size': 'M',
    'primary_color': 'Caramelo',
    'distinctive_marks':
        'Mancha branca no peito e a ponta da orelha esquerda dobrada.',
    'care_notes': 'Toma remédio para o coração de manhã.',
    'photo_url': foto('quadrada-1.webp'),
  },
  'lost': <String, dynamic>{'is_lost': false},
  'already_notified': false,
});

// ---------------------------------------------------------------------------
// As respostas
// ---------------------------------------------------------------------------

Map<String, dynamic> _participante(
  String papel,
  String nome, {
  String? apelido,
  String? avatar,
}) => <String, dynamic>{
  'role': papel,
  'display_name': nome,
  'handle': apelido,
  'photo_icon_url': avatar == null ? null : foto(avatar),
};

Map<String, dynamic> _mensagem(
  String id,
  String papel,
  String corpo,
  String quando, {
  String? arquivo,
}) => <String, dynamic>{
  'id': id,
  'sender_role': papel,
  'body': corpo,
  'redactions': <dynamic>[],
  'photo_url': arquivo == null ? null : foto(arquivo),
  'created_at': quando,
};

Map<String, dynamic> _conversa() => <String, dynamic>{
  'id': idDaConversa,
  'case_id': 'caso-tobias',
  'pet_display_name': 'Tobias',
  'status': 'open',
  'viewer_role': 'tutor',
  'participants': <Map<String, dynamic>>[
    _participante('tutor', 'Marina Duarte'),
    _participante(
      'finder',
      'Rafael Antunes',
      apelido: 'rafa-antunes',
      avatar: 'avatar-2.webp',
    ),
  ],
  'messages': <Map<String, dynamic>>[
    _mensagem(
      'm-1',
      'system',
      'Esta conversa é mediada pelo Bichu. Não passe endereço nem telefone '
          'antes de conferir o pet.',
      '2026-12-17T13:30:00Z',
    ),
    _mensagem(
      'm-2',
      'finder',
      'Oi, Marina! Acho que vi o Tobias perto da padaria da Teodoro agora há '
          'pouco.',
      '2026-12-17T13:38:00Z',
      arquivo: 'achado-na-calcada.webp',
    ),
    _mensagem(
      'm-3',
      'tutor',
      'Nossa, obrigada! Ele estava de coleira azul?',
      '2026-12-17T13:40:00Z',
    ),
    _mensagem(
      'm-4',
      'finder',
      'Estava sim, com a plaquinha. Fiquei com ele aqui na frente da padaria.',
      '2026-12-17T13:42:00Z',
    ),
  ],
  'unread': false,
  'last_message_preview':
      'Estava sim, com a plaquinha. Fiquei com ele aqui na frente da padaria.',
  'last_message_at': '2026-12-17T13:42:00Z',
  'next_cursor': null,
};

Map<String, dynamic> _avaliacao(
  String ref,
  int nota,
  String texto,
  String autor,
  String quando,
) => <String, dynamic>{
  'ref': ref,
  'rating': nota,
  'body': texto,
  'author_display_name': autor,
  'created_at': quando,
  'mine': false,
};

Map<String, dynamic> _detalheDoLocal() => <String, dynamic>{
  'slug': 'clinica-vila-bichos',
  'kind': 'clinic',
  'kinds': <String>['clinic', 'vet'],
  'entity_kind': 'professional',
  'display_name': 'Clínica Vila Bichos',
  'city': 'São Paulo',
  'state': 'SP',
  'neighborhood': 'Pinheiros',
  'about':
      'Clínica geral, vacinas e exames no mesmo dia. Atende cão e gato, '
      'com horário estendido aos sábados.',
  'phone_e164': null,
  'verification': <String, dynamic>{
    'level': 'document_verified',
    'evidence_kinds': <String>['cnpj', 'crmv'],
  },
  'rating': <String, dynamic>{
    'count': 37,
    'average': 4.8,
    'histogram': <String, int>{'1': 0, '2': 1, '3': 1, '4': 5, '5': 30},
  },
  'can_review': true,
  'review_blocked_reason': null,
  'my_review_ref': null,
  'distance_m': 450,
  'photo_url': foto('veterinaria.webp'),
  'logo_url': foto('veterinaria.webp'),
};

Map<String, dynamic> _avaliacoes() => <String, dynamic>{
  'items': <Map<String, dynamic>>[
    _avaliacao(
      'av-1',
      5,
      'Atenderam a Amora no mesmo dia e explicaram tudo com calma.',
      'Luana Prado',
      '2026-12-10T15:00:00Z',
    ),
    _avaliacao(
      'av-2',
      4,
      'Equipe cuidadosa. A espera no sábado foi um pouco longa.',
      'Rafael Antunes',
      '2026-12-02T18:20:00Z',
    ),
  ],
  'page': 1,
  'limit': 10,
  'total': 2,
};

Map<String, dynamic> _indicacao({
  required String ref,
  required String nome,
  required String atividade,
  required String estado,
  required String criadaEm,
  String? decididaEm,
  String? motivo,
  String? slug,
}) => <String, dynamic>{
  'reference': ref,
  'display_name': nome,
  'kind': atividade,
  'entity_kind': 'professional',
  'city': 'São Paulo',
  'state': 'SP',
  'neighborhood': 'Pinheiros',
  'public_contact': <String, dynamic>{
    'kind': 'instagram',
    'value': '@${ref.replaceAll('-', '')}',
  },
  'review_status': estado,
  'created_at': criadaEm,
  'decided_at': decididaEm,
  'decline_reason': motivo,
  'entry_slug': slug,
};

Map<String, dynamic> _indicacoes() => <String, dynamic>{
  'items': <Map<String, dynamic>>[
    _indicacao(
      ref: 'banho-da-lu',
      nome: 'Banho da Lu',
      atividade: 'groomer',
      estado: 'approved',
      criadaEm: '2026-12-01T12:00:00Z',
      decididaEm: '2026-12-03T10:00:00Z',
      slug: 'banho-da-lu',
    ),
    _indicacao(
      ref: 'adestra-sp',
      nome: 'Adestra SP',
      atividade: 'trainer',
      estado: 'pending',
      criadaEm: '2026-12-15T09:30:00Z',
    ),
  ],
  'page': 1,
  'limit': 20,
  'total': 2,
};

Map<String, dynamic> _aviso({
  required String ref,
  required String tipo,
  required String assunto,
  required String quando,
  bool lido = false,
  String? destino,
  String? destinoRef,
}) => <String, dynamic>{
  'ref': ref,
  'kind': tipo,
  'subject': assunto,
  'occurred_at': quando,
  'read': lido,
  'grouped_count': 1,
  'destination': destino,
  'destination_ref': destinoRef,
};

Map<String, dynamic> _avisos() => <String, dynamic>{
  'items': <Map<String, dynamic>>[
    _aviso(
      ref: 'n-1',
      tipo: 'tag_scanned',
      assunto: 'Paçoca',
      quando: '2026-12-17T13:10:00Z',
      destino: 'pet',
      destinoRef: idDoPet,
    ),
    _aviso(
      ref: 'n-2',
      tipo: 'connection_requested',
      assunto: 'Rafael Antunes',
      quando: '2026-12-17T10:05:00Z',
      destino: 'connection_request',
    ),
    _aviso(
      ref: 'n-3',
      tipo: 'neighborhood_alert',
      assunto: 'Tobias',
      quando: '2026-12-16T19:00:00Z',
      destino: 'public_case',
      destinoRef: 'tok-tobias',
    ),
    _aviso(
      ref: 'n-4',
      tipo: 'tag_request_updated',
      assunto: 'Paçoca',
      quando: '2026-12-14T11:00:00Z',
      lido: true,
      destino: 'collar_tag_request',
      destinoRef: idDoPet,
    ),
    _aviso(
      ref: 'n-5',
      tipo: 'suggestion_decided',
      assunto: 'Banho da Lu',
      quando: '2026-12-03T10:00:00Z',
      lido: true,
      destino: 'directory_suggestion',
    ),
  ],
  'page': 1,
  'limit': 30,
  'total': 5,
  'unread_total': 3,
};

Map<String, dynamic> _pessoaDaLista({
  required String apelido,
  required String nome,
  required int pets,
  required int conexoes,
  String? avatar,
  String? estado,
}) => <String, dynamic>{
  'handle': apelido,
  'display_name': nome,
  'pets_count': pets,
  'connections_count': conexoes,
  'photo_icon_url': avatar == null ? null : foto(avatar),
  'connection_state': ?estado,
};

Map<String, dynamic> _conexoes() => <String, dynamic>{
  'items': <Map<String, dynamic>>[
    _pessoaDaLista(
      apelido: 'rafa-antunes',
      nome: 'Rafael Antunes',
      pets: 1,
      conexoes: 23,
      avatar: 'avatar-2.webp',
    ),
    _pessoaDaLista(
      apelido: 'luana-prado',
      nome: 'Luana Prado',
      pets: 2,
      conexoes: 9,
    ),
    _pessoaDaLista(
      apelido: 'bia-da-praca',
      nome: 'Bia da Praça',
      pets: 3,
      conexoes: 41,
    ),
  ],
  'total': 3,
  'page': 1,
  'limit': 20,
};

Map<String, dynamic> _conversaDeConexao({bool comMensagens = true}) =>
    <String, dynamic>{
      'id': idDaConversaDeConexao,
      'origin': 'connection',
      'status': 'open',
      'viewer_role': 'tutor',
      'photo_reaches_other_side': false,
      'participants': <Map<String, dynamic>>[
        _participante('tutor', 'Marina Duarte'),
        _participante('finder', 'Luana Prado', apelido: 'luana-prado'),
      ],
      'messages': comMensagens
          ? <Map<String, dynamic>>[
              _mensagem(
                'mc-1',
                'finder',
                'Oi, Marina! Vamos levar os cachorros juntos no parque domingo?',
                '2026-12-18T09:10:00Z',
              ),
              _mensagem(
                'mc-2',
                'tutor',
                'Vamos sim! Às 9h na entrada da Praça Pôr do Sol?',
                '2026-12-18T09:14:00Z',
              ),
              _mensagem(
                'mc-3',
                'finder',
                'Fechado. Levo a guia extra e água para eles.',
                '2026-12-18T09:15:00Z',
              ),
            ]
          : <Map<String, dynamic>>[],
      'unread': !comMensagens,
      'last_message_preview': 'Fechado. Levo a guia extra e água para eles.',
      'last_message_at': '2026-12-18T09:15:00Z',
      'next_cursor': null,
    };

Map<String, dynamic> _listaComConexao() {
  final lista = conversas();
  final itens = <Map<String, dynamic>>[
    _conversaDeConexao(comMensagens: false),
    ...(lista['items'] as List<dynamic>).cast<Map<String, dynamic>>(),
  ];
  return <String, dynamic>{
    ...lista,
    'items': itens,
    'unread_count': (lista['unread_count'] as int) + 1,
    'total': itens.length,
  };
}

Map<String, dynamic> _pedidos(bool recebidos) => <String, dynamic>{
  'items': recebidos
      ? <Map<String, dynamic>>[
          <String, dynamic>{
            'ref': 'pedido-1',
            'state': 'pending_received',
            'requested_at': '2026-12-17T10:05:00Z',
            'person': <String, dynamic>{
              'handle': 'ana-do-bairro',
              'display_name': 'Ana do Bairro',
              'contact_channel_verified': true,
              // A foto ao lado do nome (cliente, 18/12/2026): um pedido COM
              // foto e o de baixo SEM, para o retrato mostrar os dois estados.
              'photo_icon_url': foto('avatar-2.webp'),
            },
          },
          <String, dynamic>{
            'ref': 'pedido-2',
            'state': 'pending_received',
            'requested_at': '2026-12-15T18:40:00Z',
            'person': <String, dynamic>{
              'handle': 'diego-alves',
              'display_name': 'Diego Alves',
              'contact_channel_verified': false,
              'photo_icon_url': null,
            },
          },
        ]
      : <Map<String, dynamic>>[
          <String, dynamic>{
            'ref': 'pedido-3',
            'state': 'pending_sent',
            'requested_at': '2026-12-16T08:00:00Z',
            'person': <String, dynamic>{
              'handle': 'clinica-vila-bichos',
              'display_name': 'Clínica Vila Bichos',
              'contact_channel_verified': true,
            },
          },
        ],
  'total': recebidos ? 2 : 1,
  'page': 1,
  'limit': 20,
};

Map<String, dynamic> _bloqueados() => <String, dynamic>{
  'items': <Map<String, dynamic>>[
    <String, dynamic>{
      'public_ref': 'AbCdEfGhIjKlMnOpQrSt01',
      'handle': 'perfil-insistente',
      'display_name': 'Perfil Insistente',
      'blocked_at': '2026-12-05T12:00:00Z',
    },
  ],
  'total': 1,
  'page': 1,
  'limit': 20,
};

Map<String, dynamic> _fotoDaVitrine(int posicao, String arquivo, String alt) =>
    <String, dynamic>{
      'id': 'vitrine-$posicao',
      'upload_id': 'upload-$posicao',
      'position': posicao,
      'status': 'ready',
      'grid_url': foto(arquivo),
      'open_url': foto(arquivo),
      'alt_text': alt,
    };

Map<String, dynamic> _vitrine() => <String, dynamic>{
  'photos': <Map<String, dynamic>>[
    _fotoDaVitrine(0, 'post-mural-1.webp', 'Paçoca no parque'),
    _fotoDaVitrine(1, 'quadrada-1.webp', 'Paçoca correndo na grama'),
    _fotoDaVitrine(2, 'quadrada-2.webp', 'Amora no sofá'),
    _fotoDaVitrine(3, 'encontro-na-praca.webp', 'Encontro na praça'),
  ],
  'max_photos': 9,
};

Map<String, dynamic> _pessoa() => <String, dynamic>{
  'handle': 'rafa-antunes',
  'public_ref': 'AbCdEfGhIjKlMnOpQrStUv',
  'display_name': 'Rafael Antunes',
  'pets_count': 1,
  'connections_count': 23,
  'connection_state': 'connected',
  'connection_ref': 'conexao-rafa',
  'contact_channel_verified': true,
  'is_self': false,
  'showcase': <Map<String, dynamic>>[
    <String, dynamic>{
      'grid_url': foto('post-mural-2.webp'),
      'open_url': foto('post-mural-2.webp'),
      'alt_text': 'Domingo de sol com a turma do prédio',
    },
    <String, dynamic>{
      'grid_url': foto('vizinhos-no-passeio.webp'),
      'open_url': foto('vizinhos-no-passeio.webp'),
      'alt_text': 'Passeio com os vizinhos',
    },
    <String, dynamic>{
      'grid_url': foto('quadrada-3.webp'),
      'open_url': foto('quadrada-3.webp'),
      'alt_text': null,
    },
  ],
};

Map<String, dynamic> _meuEncontro() => <String, dynamic>{
  'slug': 'encontro-na-praca',
  'title': 'Encontro de vizinhos na praça',
  'cover': <String, dynamic>{
    'status': 'ready',
    'url': foto('encontro-na-praca.webp'),
    'rejection_reason': null,
  },
  'starts_at': '2026-12-19T12:00:00Z',
  'ends_at': '2026-12-19T15:00:00Z',
  'time_zone': 'America/Sao_Paulo',
  'status': 'upcoming',
};

Map<String, dynamic> _encontroDetalhado() => encontroPublico(
  slug: 'encontro-na-praca',
  title: 'Encontro de vizinhos na praça',
  summary:
      'Manhã de passeio, água fresca e conversa entre tutores. Traga a '
      'guia e um petisco para dividir.',
  placeName: 'Praça Benedito Calixto',
  startsAt: '2026-12-19T12:00:00Z',
  endsAt: '2026-12-19T15:00:00Z',
  origin: 'community',
  images: <Map<String, dynamic>>[
    imagem(foto('encontro-na-praca.webp'), 'Tutores e cães na praça'),
    imagem(foto('vizinhos-no-passeio.webp'), 'Vizinhos no passeio'),
  ],
  coverBannerUrl: foto('encontro-na-praca.webp'),
  amenities: const <String>['water', 'shade'],
  bringItems: const <String>['leash', 'water_bottle'],
  notes: 'Ponto de encontro ao lado da feira de antiguidades.',
);

Map<String, dynamic> _produtoDetalhado() => <String, dynamic>{
  ...loja()['items'][0] as Map<String, dynamic>,
  'description':
      'Garrafa de 500 ml com cumbuca dobrável acoplada. Cabe no '
      'porta-copos da bicicleta e não vaza na bolsa.',
  'images': <Map<String, dynamic>>[
    <String, dynamic>{
      'url': foto('quadrada-5.webp'),
      'alt_text': 'Bebedouro de passeio',
    },
    <String, dynamic>{
      'url': foto('vizinhos-no-passeio.webp'),
      'alt_text': 'O bebedouro no passeio',
    },
  ],
};

Map<String, dynamic> _casoPublico() => <String, dynamic>{
  ..._perdidoDoTobias(),
  'share_token': 'token-1',
  'last_seen_at': '2026-12-16T18:30:00Z',
  'description':
      'Fugiu no fim da tarde perto da Praça dos Omaguás. Está com '
      'coleira vermelha e atende pelo nome.',
  'care_notes':
      'É manso, mas tem medo de moto. Ofereça água antes de chegar '
      'perto.',
  'can_report_sighting': true,
};

Map<String, dynamic> _endereco() => <String, dynamic>{
  'recipient_name': 'Marina Duarte',
  'postal_code': '05415-020',
  'street': 'Rua Teodoro Sampaio',
  'street_number': '1020',
  'complement': 'Apto 42',
  'neighborhood': 'Pinheiros',
  'city': 'São Paulo',
  'state': 'SP',
  'recipient_phone': '+5511987654321',
};

Map<String, dynamic> _pedidoDaPlaquinha() => <String, dynamic>{
  'ref': 'Kysr9QvB_0123456789abcd',
  'status': 'fulfilled',
  'requested_at': '2026-12-10T12:00:00Z',
  'decided_at': '2026-12-11T09:00:00Z',
  'delivery_state': 'in_transit',
  'tracking_code': 'XQ771230045BR',
  'shipped_at': '2026-12-12T10:00:00Z',
  'delivered_at': null,
  'notes': null,
};

/// A rede dos retratos: estes enderecos aqui, o resto na rede da casca.
Future<http.Response> Function(http.Request) redeDosRetratos() {
  final casca = redeDaCasca();
  return (http.Request req) async {
    final caminho = req.url.path;
    final metodo = req.method;
    final resposta = _responder(metodo, caminho, req);
    if (resposta != null) {
      pedidosAtendidos.add('$metodo $caminho');
      return resposta;
    }
    return casca(req);
  };
}

http.Response? _responder(String metodo, String caminho, http.Request req) {
  if (metodo == 'POST' && caminho == '/v1/me/notifications/seen') {
    return http.Response('', 204);
  }
  // A plaquinha que o fim do cadastro emite (F1.6). O QR aponta para o
  // endereco que a rede da casca ja serve, com o PNG pintado pelo gerador.
  if (metodo == 'POST' && caminho == '/v1/pets/$idDoPet/tags') {
    return json200(<String, dynamic>{
      'id': 'tag-1',
      'code': 'BCH7A7K2',
      'url': 'https://bichu.app/t/BCH7A7K2',
      'code_suffix': 'A7K2',
      'qr_png_url': '$urlBaseDeTeste/v1/pets/$idDoPet/tags/tag-1/qr.png',
    }, status: 201);
  }
  if (retratoSemApelido && caminho == '/v1/me') {
    if (metodo == 'PATCH' && retratoApelidoTomado) {
      return http.Response(
        jsonEncode(<String, dynamic>{
          'type': 'https://api.bichu.app/problems/validation-failed',
          'title': 'Dados invalidos',
          'status': 400,
          'errors': <Map<String, dynamic>>[
            <String, dynamic>{
              'field': 'handle',
              'code': 'taken',
              'message': 'Esse apelido já está em uso. Escolha outro.',
            },
          ],
        }),
        400,
        headers: const <String, String>{
          'content-type': 'application/problem+json; charset=utf-8',
        },
      );
    }
    if (metodo == 'GET') {
      return json200(<String, dynamic>{...me()}..remove('handle'));
    }
  }
  if (metodo != 'GET') return null;
  switch (caminho) {
    case '/v1/connections':
      return json200(
        retratoSemConexoes
            ? <String, dynamic>{
                'items': <dynamic>[],
                'total': 0,
                'page': 1,
                'limit': 20,
              }
            : _conexoes(),
      );
    case '/v1/conversations':
      // Sem o recorte, a lista e a da rede da casca.
      if (!retratoListaComConexao) return null;
      return json200(_listaComConexao());
    case '/v1/conversations/$idDaConversaDeConexao':
      return json200(_conversaDeConexao());
    case '/v1/connections/requests':
      final direcao = req.url.queryParameters['direction'];
      return json200(_pedidos(direcao == null || direcao == 'received'));
    case '/v1/conversations/$idDaConversa':
      return json200(_conversa());
    case '/v1/directory/entries/clinica-vila-bichos':
      return json200(_detalheDoLocal());
    case '/v1/directory/entries/clinica-vila-bichos/reviews':
      return json200(_avaliacoes());
    case '/v1/directory/suggestions':
      return json200(_indicacoes());
    case '/v1/found-reports':
      return json200(<String, dynamic>{
        'items': <Map<String, dynamic>>[_achado()],
        'next_cursor': null,
      });
    case '/v1/found-reports/achado-1':
      return json200(_achado());
    case '/v1/me/blocks':
      return json200(_bloqueados());
    case '/v1/me/notifications':
      return json200(_avisos());
    case '/v1/me/showcase':
      return json200(_vitrine());
    case '/v1/network/events/encontro-na-praca':
      return json200(_encontroDetalhado());
    case '/v1/network/events/encontro-na-praca/location':
      return json200(
        localizacao(endereco: 'Praça Benedito Calixto, Pinheiros'),
      );
    case '/v1/network/my-events':
      return json200(<String, dynamic>{
        'items': <Map<String, dynamic>>[_meuEncontro()],
        'page': 1,
        'limit': 20,
        'total': 1,
      });
    case '/v1/people/rafa-antunes':
      return json200(_pessoa());
    case '/v1/pets/$idDoPet/delivery-address':
      return json200(_endereco());
    case '/v1/pets/$idDoPet/tag-requests':
      return json200(<String, dynamic>{
        'items': <Map<String, dynamic>>[_pedidoDaPlaquinha()],
      });
    case '/v1/pets/$idDoPetPerdido':
      return json200(amoraPerdida());
    case '/v1/pets/$idDoPetPerdido/tag-requests':
      return json200(<String, dynamic>{'items': <dynamic>[]});
    case '/v1/pets/$idDoPetPerdido/tags':
      return json200(<String, dynamic>{'items': <dynamic>[]});
    case '/v1/lost-cases/caso-amora':
      return json200(_casoDaAmora());
    case '/v1/pets/$idDoPet/lost-case-preview':
      return json200(<String, dynamic>{
        'reach_status': 'computed',
        'reachable_tutors': 38,
        'radius_m': 5000,
        'area_label': 'Pinheiros, São Paulo',
        'blockers': <String>[],
        'warnings': <String>[],
      });
    case '/v1/public/lost-cases/token-1':
      return json200(_casoPublico());
    case '/v1/store/items/bebedouro-de-passeio':
      return json200(_produtoDetalhado());
  }
  return null;
}
