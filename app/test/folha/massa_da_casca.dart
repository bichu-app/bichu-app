// A MASSA DAS TELAS DA CASCA (17/12/2026).
//
// NAO e um arquivo de teste. E a rede falsa que o gerador das telas entrega ao
// `BichuApp`: respostas no formato do contrato, com dado plausivel de um bairro
// de Sao Paulo, e com as fotos do proprio repositorio.
//
// A REDE NAO INVENTA SILENCIO. Pedido sem resposta cadastrada devolve 404 e
// fica anotado em [pedidosSemResposta], que o gerador imprime: tela que saiu
// com um bloco vazio porque a massa nao cobriu o endereco e defeito da MASSA,
// e tem de aparecer no relatorio, nao na leitura do cliente.

import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;

import '../telas/ajuda_de_tela.dart';
import 'apoio_de_previa.dart';

/// `METODO caminho` de cada pedido que caiu no 404 de reserva.
final Set<String> pedidosSemResposta = <String>{};

/// Todo pedido que a rede atendeu, para o gerador conferir que a tela falou
/// com o endereco que a imagem afirma mostrar.
final List<String> pedidosAtendidos = <String>[];

/// O PNG que `GET .../qr.png` devolve. O gerador o pinta uma vez, com o mesmo
/// codificador que o app embute (`qr_flutter`), porque um PNG de 1 x 1 deixaria
/// a caixa do QR da pagina do pet vazia na imagem.
Uint8List? pngDoQr;

const String idDoPet = '3f1d7a9e-0000-7000-8000-000000000001';
const String idDoPetPerdido = '3f1d7a9e-0000-7000-8000-000000000002';

/// O que muda de uma tela para a outra.
class Cenario {
  const Cenario({
    this.semPerdidos = false,
    this.perdidosFalham = false,
    this.semConversas = false,
  });

  final bool semPerdidos;
  final bool perdidosFalham;
  final bool semConversas;
}

Map<String, dynamic> me() => <String, dynamic>{
  'id': 'u-1',
  'email': 'marina@exemplo.com.br',
  'email_verified': true,
  'display_name': 'Marina Duarte',
  'handle': 'marina-duarte',
  'phone_verified': true,
  'contact_channel_verified': true,
  'photo_icon_url': foto('avatar-1.webp'),
  'photo_url': foto('avatar-1.webp'),
  'pending_profile_fields': <String>[],
  'can_open_lost_case': true,
};

Map<String, dynamic> pet({
  required String id,
  required String nome,
  String especie = 'dog',
  String status = 'active',
  String porte = 'M',
  String raca = 'Vira-lata',
  String? arquivo,
  int plaquinhas = 1,
}) => <String, dynamic>{
  'id': id,
  'name': nome,
  'species': especie,
  'size': porte,
  'status': status,
  'breed_label': raca,
  'sex': 'male',
  'neutered': true,
  'distinctive_marks':
      'Mancha branca no peito e a ponta da orelha esquerda dobrada.',
  'care_notes': 'Toma remédio para o coração de manhã.',
  'active_tag_count': plaquinhas,
  'open_case_id': status == 'lost' ? 'caso-$id' : null,
  'created_at': '2026-09-20T12:00:00Z',
  'photos': <Map<String, dynamic>>[
    if (arquivo != null)
      <String, dynamic>{
        'id': 'foto-$id',
        'status': 'ready',
        'is_primary': true,
        'thumb_url': foto(arquivo),
        'card_url': foto(arquivo),
      },
  ],
};

List<Map<String, dynamic>> meusPets() => <Map<String, dynamic>>[
  pet(id: idDoPet, nome: 'Paçoca', arquivo: 'quadrada-1.webp'),
  pet(
    id: idDoPetPerdido,
    nome: 'Amora',
    especie: 'cat',
    raca: 'Sem raça definida',
    porte: 'P',
    arquivo: 'quadrada-2.webp',
    plaquinhas: 0,
  ),
];

Map<String, dynamic> _perdido({
  required String token,
  required String nome,
  required String especie,
  required String porte,
  required String raca,
  required String cor,
  required String area,
  required String desde,
  String? arquivo,
}) => <String, dynamic>{
  'share_token': token,
  'pet_display_name': nome,
  'species': especie,
  'size': porte,
  'breed_label': raca,
  'primary_color': cor,
  'area_label': area,
  'lost_since': desde,
  'photo_url': arquivo == null ? null : foto(arquivo),
  'share_url': 'https://bichu.app/p/$token',
  'found_by_community': false,
};

Map<String, dynamic> perdidos({bool vazio = false}) {
  final itens = vazio
      ? <Map<String, dynamic>>[]
      : <Map<String, dynamic>>[
          _perdido(
            token: 'tok-tobias',
            nome: 'Tobias',
            especie: 'dog',
            porte: 'G',
            raca: 'Labrador',
            cor: 'Preto',
            area: 'Pinheiros, São Paulo',
            desde: '2026-12-16T18:30:00Z',
            arquivo: 'quadrada-3.webp',
          ),
          _perdido(
            token: 'tok-mingau',
            nome: 'Mingau',
            especie: 'cat',
            porte: 'P',
            raca: 'Sem raça definida',
            cor: 'Laranja e branco',
            area: 'Vila Madalena, São Paulo',
            desde: '2026-12-15T09:10:00Z',
            arquivo: 'quadrada-2.webp',
          ),
          _perdido(
            token: 'tok-bolota',
            nome: 'Bolota',
            especie: 'dog',
            porte: 'M',
            raca: 'Vira-lata',
            cor: 'Caramelo',
            area: 'Alto de Pinheiros, São Paulo',
            desde: '2026-12-13T21:00:00Z',
            arquivo: 'quadrada-1.webp',
          ),
          _perdido(
            token: 'tok-fumaca',
            nome: 'Fumaça',
            especie: 'dog',
            porte: 'M',
            raca: 'Vira-lata',
            cor: 'Tigrado',
            area: 'Perdizes, São Paulo',
            desde: '2026-12-11T07:40:00Z',
            arquivo: 'quadrada-4.webp',
          ),
        ];
  return <String, dynamic>{
    'items': itens,
    'page': 1,
    'limit': 20,
    'total': itens.length,
    'applied_filters': <String, String>{},
  };
}

Map<String, dynamic> _evento({
  required String slug,
  required String titulo,
  required String resumo,
  required String comeca,
  required String termina,
  required String local,
  required String bairro,
  String? arquivo,
}) => <String, dynamic>{
  'slug': slug,
  'title': titulo,
  'summary': resumo,
  'starts_at': comeca,
  'ends_at': termina,
  'time_zone': 'America/Sao_Paulo',
  'cover_image_url': arquivo == null ? null : foto(arquivo),
  'cover_banner_url': arquivo == null ? null : foto(arquivo),
  'notes': null,
  'status': 'published',
  'visibility': 'public',
  'origin': 'community',
  'place': <String, dynamic>{
    'place_name': local,
    'neighborhood': bairro,
    'city': 'São Paulo',
    'state': 'SP',
  },
  'images': <dynamic>[],
  'admission': <String, dynamic>{'kind': 'free'},
  'accepted_sizes': <String>['P', 'M', 'G'],
  'vaccination_required': true,
  'fenced_off_leash_area': false,
  'amenities': <String>[],
  'bring_items': <String>[],
  'share_url': 'https://bichu.app/e/$slug',
};

Map<String, dynamic> eventos() {
  final itens = <Map<String, dynamic>>[
    _evento(
      slug: 'encontro-na-praca',
      titulo: 'Encontro de vizinhos na praça',
      resumo: 'Manhã de passeio, água fresca e conversa entre tutores.',
      comeca: '2026-12-19T12:00:00Z',
      termina: '2026-12-19T15:00:00Z',
      local: 'Praça Benedito Calixto',
      bairro: 'Pinheiros',
      arquivo: 'encontro-na-praca.webp',
    ),
    _evento(
      slug: 'feira-de-adocao',
      titulo: 'Feira de adoção de dezembro',
      resumo: 'Cães e gatos resgatados esperando uma casa.',
      comeca: '2026-12-20T13:00:00Z',
      termina: '2026-12-20T20:00:00Z',
      local: 'Parque Villa-Lobos',
      bairro: 'Alto de Pinheiros',
      arquivo: 'vizinhos-no-passeio.webp',
    ),
    _evento(
      slug: 'banho-solidario',
      titulo: 'Banho solidário',
      resumo: 'Banho e tosa a preço de custo, renda para o abrigo.',
      comeca: '2026-12-27T12:00:00Z',
      termina: '2026-12-27T19:00:00Z',
      local: 'Pet shop do bairro',
      bairro: 'Vila Madalena',
      arquivo: 'banho-e-tosa.webp',
    ),
  ];
  return <String, dynamic>{
    'items': itens,
    'page': 1,
    'limit': 20,
    'total': itens.length,
    'effective_sort': 'proximos',
    'effective_when': 'upcoming',
    'applied_filters': <String, String>{'scope': 'all'},
  };
}

Map<String, dynamic> _inscrito({
  required String slug,
  required String nome,
  required String atividade,
  required String bairro,
  required String sobre,
  required int distancia,
  required double media,
  required int avaliacoes,
  String? arquivo,
  bool conferido = true,
  String entidade = 'professional',
}) => <String, dynamic>{
  'slug': slug,
  'display_name': nome,
  'kind': atividade,
  'kinds': <String>[atividade],
  'entity_kind': entidade,
  'city': 'São Paulo',
  'state': 'SP',
  'neighborhood': bairro,
  'about': sobre,
  'distance_m': distancia,
  'logo_url': arquivo == null ? null : foto(arquivo),
  'verification': <String, dynamic>{
    'level': conferido ? 'verified' : 'unverified',
    'evidence_kinds': conferido ? <String>['document'] : <String>[],
  },
  'rating': <String, dynamic>{
    'count': avaliacoes,
    'average': media,
    'histogram': <String, int>{'1': 0, '2': 0, '3': 1, '4': 4, '5': avaliacoes},
  },
};

Map<String, dynamic> diretorio() {
  final itens = <Map<String, dynamic>>[
    _inscrito(
      slug: 'clinica-vila-bichos',
      nome: 'Clínica Vila Bichos',
      atividade: 'clinic',
      bairro: 'Pinheiros',
      sobre: 'Clínica geral, vacinas e exames no mesmo dia.',
      distancia: 450,
      media: 4.8,
      avaliacoes: 37,
      arquivo: 'veterinaria.webp',
    ),
    _inscrito(
      slug: 'banho-da-lu',
      nome: 'Banho da Lu',
      atividade: 'groomer',
      bairro: 'Vila Madalena',
      sobre: 'Banho, tosa e hidratação. Busca e leva no bairro.',
      distancia: 900,
      media: 4.6,
      avaliacoes: 21,
      arquivo: 'banho-e-tosa.webp',
    ),
    _inscrito(
      slug: 'rafa-passeios',
      nome: 'Rafa Passeios',
      atividade: 'walker',
      bairro: 'Pinheiros',
      sobre: 'Passeios em grupo pequeno, de segunda a sábado.',
      distancia: 1300,
      media: 4.9,
      avaliacoes: 12,
      conferido: false,
    ),
    _inscrito(
      slug: 'abrigo-patas-do-bairro',
      nome: 'Abrigo Patas do Bairro',
      atividade: 'store',
      bairro: 'Butantã',
      sobre: 'Resgate, castração e feiras de adoção.',
      distancia: 2800,
      media: 5,
      avaliacoes: 8,
      entidade: 'organization',
    ),
  ];
  return <String, dynamic>{
    'items': itens,
    'page': 1,
    'limit': 20,
    'total': itens.length,
    'distance_available': true,
    'applied_filters': <String, String>{'scope': 'all'},
  };
}

Map<String, dynamic> _publicacao({
  required String ref,
  required String texto,
  required String quando,
  required String nome,
  required String apelido,
  String? avatar,
  String? arquivo,
  int curtidas = 0,
  int comentarios = 0,
  bool curti = false,
}) => <String, dynamic>{
  'ref': ref,
  'body': texto,
  'created_at': quando,
  'image': arquivo == null
      ? null
      : <String, dynamic>{'url': foto(arquivo), 'alt_text': texto},
  'author': <String, dynamic>{
    'handle': apelido,
    'display_name': nome,
    'photo_icon_url': avatar == null ? null : foto(avatar),
    'contact_channel_verified': true,
  },
  'mine': false,
  'like_count': curtidas,
  'comment_count': comentarios,
  'liked_by_me': curti,
};

Map<String, dynamic> linhaDoTempo() => <String, dynamic>{
  'items': <Map<String, dynamic>>[
    _publicacao(
      ref: 'AaBbCcDdEeFfGgHhIiJjK1',
      texto: 'Paçoca descobriu o parque novo e não quer mais ir embora.',
      quando: '2026-12-17T11:20:00Z',
      nome: 'Marina Duarte',
      apelido: 'marina-duarte',
      avatar: 'avatar-1.webp',
      arquivo: 'post-mural-1.webp',
      curtidas: 24,
      comentarios: 5,
      curti: true,
    ),
    _publicacao(
      ref: 'AaBbCcDdEeFfGgHhIiJjK2',
      texto: 'Domingo de sol com a turma toda do prédio.',
      quando: '2026-12-16T15:05:00Z',
      nome: 'Rafael Antunes',
      apelido: 'rafa-antunes',
      avatar: 'avatar-2.webp',
      arquivo: 'post-mural-2.webp',
      curtidas: 12,
      comentarios: 2,
    ),
  ],
  'next_cursor': null,
};

Map<String, dynamic> _produto({
  required String slug,
  required String titulo,
  required String resumo,
  required int centavos,
  required String categoria,
  required String rotuloDaCategoria,
  required String arquivo,
}) => <String, dynamic>{
  'slug': slug,
  'title': titulo,
  'summary': resumo,
  'target_url': 'https://loja.exemplo.com.br/$slug',
  'price_amount': centavos,
  'price_checked_at': '2026-12-16T12:00:00Z',
  'price_status': 'current',
  'image_url': foto(arquivo),
  'image_alt_text': titulo,
  'images': <Map<String, dynamic>>[
    <String, dynamic>{'url': foto(arquivo), 'alt_text': titulo},
  ],
  'category': categoria,
  'category_label': rotuloDaCategoria,
  'subcategory': null,
  'subcategory_label': null,
  'partner': <String, dynamic>{
    'slug': 'loja-parceira',
    'name': 'Loja parceira',
    'host': 'loja.exemplo.com.br',
  },
};

Map<String, dynamic> loja() {
  final itens = <Map<String, dynamic>>[
    _produto(
      slug: 'bebedouro-de-passeio',
      titulo: 'Bebedouro de passeio',
      resumo: 'Garrafa com cumbuca acoplada, 500 ml.',
      centavos: 5990,
      categoria: 'walk',
      rotuloDaCategoria: 'Passeio',
      arquivo: 'quadrada-5.webp',
    ),
    _produto(
      slug: 'guia-refletiva',
      titulo: 'Guia refletiva de 1,5 m',
      resumo: 'Costura reforçada e mosquetão de aço.',
      centavos: 8900,
      categoria: 'walk',
      rotuloDaCategoria: 'Passeio',
      arquivo: 'quadrada-6.webp',
    ),
    _produto(
      slug: 'arranhador-de-parede',
      titulo: 'Arranhador de parede',
      resumo: 'Sisal natural, fixa com dois parafusos.',
      centavos: 12900,
      categoria: 'home',
      rotuloDaCategoria: 'Casa',
      arquivo: 'gato-em-casa.webp',
    ),
    _produto(
      slug: 'peitoral-acolchoado',
      titulo: 'Peitoral acolchoado',
      resumo: 'Não aperta o pescoço e tem alça de apoio.',
      centavos: 11500,
      categoria: 'walk',
      rotuloDaCategoria: 'Passeio',
      arquivo: 'quadrada-4.webp',
    ),
  ];
  return <String, dynamic>{
    'items': itens,
    'page': 1,
    'limit': 20,
    'total': itens.length,
    'effective_sort': 'recent',
    'applied_filters': <String, String>{},
  };
}

Map<String, dynamic> taxonomiaDaLoja() => <String, dynamic>{
  'categories': <Map<String, dynamic>>[
    <String, dynamic>{
      'code': 'walk',
      'label': 'Passeio',
      'subcategories': <Map<String, dynamic>>[
        <String, dynamic>{'code': 'leash', 'label': 'Guias'},
        <String, dynamic>{'code': 'harness', 'label': 'Peitorais'},
      ],
    },
    <String, dynamic>{
      'code': 'home',
      'label': 'Casa',
      'subcategories': <Map<String, dynamic>>[
        <String, dynamic>{'code': 'scratcher', 'label': 'Arranhadores'},
      ],
    },
  ],
};

Map<String, dynamic> _conversa({
  required String id,
  required String nome,
  required String apelido,
  required String previa,
  required String quando,
  required bool naoLida,
  required String pet,
  String? avatar,
}) => <String, dynamic>{
  'id': id,
  'kind': 'direct',
  'pet_display_name': pet,
  'case_id': 'caso-$id',
  'status': 'open',
  'viewer_role': 'owner',
  'participants': <Map<String, dynamic>>[
    <String, dynamic>{
      'role': 'owner',
      'display_name': 'Marina Duarte',
      'handle': 'marina-duarte',
      'photo_icon_url': foto('avatar-1.webp'),
    },
    <String, dynamic>{
      'role': 'finder',
      'display_name': nome,
      'handle': apelido,
      'photo_icon_url': avatar == null ? null : foto(avatar),
    },
  ],
  'last_message_preview': previa,
  'last_message_at': quando,
  'unread': naoLida,
  'photo_reaches_other_side': true,
};

Map<String, dynamic> conversas({bool vazio = false}) {
  final itens = vazio
      ? <Map<String, dynamic>>[]
      : <Map<String, dynamic>>[
          _conversa(
            id: 'c-1',
            nome: 'Rafael Antunes',
            apelido: 'rafa-antunes',
            previa: 'Acho que vi o Tobias perto da padaria agora há pouco.',
            quando: '2026-12-17T13:42:00Z',
            naoLida: true,
            pet: 'Tobias',
            avatar: 'avatar-2.webp',
          ),
          _conversa(
            id: 'c-2',
            nome: 'Clínica Vila Bichos',
            apelido: 'clinica-vila-bichos',
            previa: 'A vacina da Amora vence em janeiro. Quer agendar?',
            quando: '2026-12-16T17:15:00Z',
            naoLida: false,
            pet: 'Amora',
          ),
          _conversa(
            id: 'c-3',
            nome: 'Luana Prado',
            apelido: 'luana-prado',
            previa: 'Combinado, levo a guia extra no sábado.',
            quando: '2026-12-14T10:03:00Z',
            naoLida: false,
            pet: 'Paçoca',
          ),
        ];
  return <String, dynamic>{
    'items': itens,
    'next_cursor': null,
    'unread_count': vazio ? 0 : 1,
    'total': itens.length,
  };
}

http.Response _lista(List<dynamic> itens) => http.Response(
  jsonEncode(itens),
  200,
  headers: const <String, String>{
    'content-type': 'application/json; charset=utf-8',
  },
);

/// A rede de um cenario.
Future<http.Response> Function(http.Request) redeDaCasca([
  Cenario cenario = const Cenario(),
]) {
  return (http.Request req) async {
    final caminho = req.url.path;
    final metodo = req.method;
    http.Response? resposta;

    if (caminho.endsWith('/reference-data')) {
      resposta = json200(referenciaDeTeste());
    } else if (metodo == 'POST' && caminho == '/v1/me/sections-seen') {
      // O servidor zera o contador da secao que acabou de ser vista e devolve
      // os outros. A massa faz o mesmo, ou o distintivo da aba aberta ficaria
      // aceso para sempre.
      final corpo = jsonDecode(req.body) as Map<String, dynamic>;
      final vista = corpo['section'];
      resposta = json200(<String, dynamic>{
        'lost_pets_new': vista == 'pets' ? 0 : 2,
        'network_events_new': vista == 'network_events' ? 0 : 1,
        'network_directory_new': 0,
      });
    } else if (metodo == 'POST' && caminho == '/v1/me/conversations-seen') {
      resposta = http.Response('', 204);
    } else if (metodo != 'GET') {
      resposta = null;
    } else if (caminho == '/v1/me') {
      resposta = json200(me());
    } else if (caminho == '/v1/pets') {
      resposta = json200(<String, dynamic>{'items': meusPets()});
    } else if (caminho == '/v1/pets/$idDoPet') {
      resposta = json200(meusPets().first);
    } else if (caminho == '/v1/pets/$idDoPet/tags') {
      resposta = json200(<String, dynamic>{
        'items': <Map<String, dynamic>>[
          <String, dynamic>{
            'id': 'tag-1',
            'status': 'active',
            'code_suffix': 'A7K2',
            'label': 'Coleira azul',
          },
        ],
      });
    } else if (caminho == '/v1/pets/$idDoPet/tags/tag-1/qr.png' &&
        pngDoQr != null) {
      resposta = http.Response.bytes(
        pngDoQr!,
        200,
        headers: const <String, String>{'content-type': 'image/png'},
      );
    } else if (caminho == '/v1/pets/$idDoPet/tag-requests') {
      resposta = json200(<String, dynamic>{'items': <dynamic>[]});
    } else if (caminho == '/v1/connections/summary') {
      resposta = json200(<String, dynamic>{
        'connected_count': 14,
        'pending_sent_count': 1,
        'requests_received_count': 2,
        'remaining_requests_today': 9,
        'connection_limit': 500,
        'invited_joined_count': 3,
      });
    } else if (caminho == '/v1/public/lost-pets') {
      resposta = cenario.perdidosFalham
          ? problema('internal-error', 500)
          : json200(perdidos(vazio: cenario.semPerdidos));
    } else if (caminho == '/v1/network/events' ||
        caminho == '/v1/network/events/nearby') {
      resposta = json200(eventos());
    } else if (caminho == '/v1/directory/entries') {
      resposta = json200(diretorio());
    } else if (caminho == '/v1/timeline') {
      resposta = json200(linhaDoTempo());
    } else if (caminho == '/v1/me/publications') {
      resposta = json200(<String, dynamic>{
        'items': <dynamic>[],
        'next_cursor': null,
      });
    } else if (caminho == '/v1/store/items') {
      resposta = json200(loja());
    } else if (caminho == '/v1/store/taxonomy') {
      resposta = json200(taxonomiaDaLoja());
    } else if (caminho == '/v1/conversations') {
      resposta = json200(conversas(vazio: cenario.semConversas));
    } else if (caminho == '/v1/me/section-counters') {
      resposta = json200(<String, dynamic>{
        'lost_pets_new': 2,
        'network_events_new': 1,
        'network_directory_new': 0,
      });
    } else if (caminho == '/v1/me/notifications/count') {
      resposta = json200(<String, dynamic>{'unread_total': 3});
    } else if (caminho == '/v1/found-reports') {
      resposta = _lista(<dynamic>[]);
    }

    if (resposta == null) {
      pedidosSemResposta.add('$metodo $caminho');
      return problema('not-found', 404);
    }
    pedidosAtendidos.add('$metodo $caminho');
    return resposta;
  };
}
