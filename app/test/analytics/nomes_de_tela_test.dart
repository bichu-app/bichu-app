// O PORTAO DO `screen_view`: toda rota do app vira um `screen_name` AMIGAVEL,
// hierarquico, e dentro da regra do GA4 (so [a-z0-9], sem acento/espaco/
// maiuscula; segmentos por `/`). "Nenhuma pagina sem screen_view" vira um
// caso de teste, e nao uma promessa.

import 'package:bichu/analytics/analitica.dart';
import 'package:flutter_test/flutter_test.dart';

/// Um caso: a URL concreta que o roteador produz e o nome esperado.
const Map<String, String> _casos = <String, String>{
  '/': 'abertura',
  '/entrar': 'conta/entrar',
  '/criar-conta': 'conta/criar',
  '/verifique-seu-email': 'conta/verifique-email',
  '/esqueci-minha-senha': 'conta/esqueci-senha',
  '/escanear': 'escanear',
  '/t/ABC123': 'tag/pet',
  '/p/share-token-xyz': 'perdido/pagina-publica',
  '/adocoes': 'pets/adocoes',
  '/pets/novo': 'pets/cadastro/identificacao',
  '/pets/novo/foto': 'pets/cadastro/foto',
  '/pets/novo/sinais': 'pets/cadastro/sinais',
  '/pets/cadastrado': 'pets/cadastro/concluido',
  '/pets/plaquinha': 'pets/plaquinha/solicitar',
  '/pets/plaquinha/pet-42': 'pets/plaquinha/acompanhar',
  '/pets/perdido': 'pets/perdido/escolher-pet',
  '/pets/perdido/onde-e-quando': 'pets/perdido/onde-e-quando',
  '/pets/perdido/alcance': 'pets/perdido/alcance',
  '/pets/perdido/caso': 'pets/perdido/caso-aberto',
  '/pets/pet-42': 'pets/detalhe',
  '/pets/pet-42/editar': 'pets/editar',
  '/pets/pet-42/endereco-de-entrega': 'pets/endereco-de-entrega',
  '/achados/novo': 'achados/registrar',
  '/achados/registrado': 'achados/registrado',
  '/achados/encontrei': 'achados/encontrei-este-pet',
  '/achados/achado-7': 'achados/detalhe',
  '/mural': 'mural',
  '/mural/publicar': 'mural/publicar',
  '/rede': 'comunidade',
  '/rede/encontros/novo': 'comunidade/encontros/novo',
  '/rede/encontros/festa-no-parque': 'comunidade/encontros/detalhe',
  '/rede/indicacoes': 'comunidade/indicacoes',
  '/rede/indicacoes/nova': 'comunidade/indicacoes/nova',
  '/rede/locais/pet-shop-x': 'comunidade/locais/detalhe',
  '/loja': 'loja',
  '/loja/produtos/coleira-azul': 'loja/produto',
  '/perfil': 'perfil',
  '/perfil/minhas-fotos': 'perfil/minhas-fotos',
  '/perfil/dados': 'perfil/dados',
  '/perfil/achados': 'perfil/meus-achados',
  '/perfil/eventos': 'perfil/meus-eventos',
  '/perfil/pets': 'perfil/meus-pets',
  '/perfil/bloqueados': 'perfil/bloqueados',
  '/perfil/ajuda': 'perfil/ajuda',
  '/mensagens': 'mensagens',
  '/mensagens/conversa-9': 'mensagens/conversa',
  '/notificacoes': 'notificacoes',
  '/avisos/comunicados/ref-1': 'notificacoes/comunicado',
  '/conexoes': 'conexoes',
  '/conexoes/pedidos': 'conexoes/pedidos',
  '/pessoa/maria-silva': 'pessoa/perfil',
};

final RegExp _apenasValido = RegExp(r'^[a-z0-9]+([_/-][a-z0-9]+)*$');

void main() {
  group('nomeDaTela mapeia cada rota para um nome amigavel', () {
    _casos.forEach((caminho, esperado) {
      test('$caminho -> $esperado', () {
        expect(nomeDaTela(Uri.parse(caminho)), esperado);
      });
    });

    test('a aba usuarios da Rede (query) continua mapeada', () {
      expect(nomeDaTela(Uri.parse('/rede?aba=usuarios')), 'comunidade');
    });
  });

  group('todo nome respeita a regra do GA4', () {
    for (final esperado in _casos.values) {
      test('"$esperado" so tem [a-z0-9/_-], sem acento/espaco/maiuscula', () {
        for (final segmento in esperado.split('/')) {
          expect(
            _apenasValido.hasMatch(segmento),
            isTrue,
            reason: 'segmento invalido em "$esperado": "$segmento"',
          );
        }
      });
    }

    test('uma rota desconhecida ainda sai normalizada e nao vazia', () {
      final nome = nomeDaTela(Uri.parse('/Rota/NOVA Com Acento Ção'));
      expect(nome, isNotEmpty);
      for (final segmento in nome.split('/')) {
        expect(_apenasValido.hasMatch(segmento), isTrue);
      }
      expect(nome, 'rota/nova-com-acento-cao');
    });
  });

  group('a normalizacao tira acento, espaco e maiuscula', () {
    test('segmento', () {
      expect(normalizarSegmento('Data de Nascimento'), 'data-de-nascimento');
      expect(normalizarSegmento('E-mail'), 'e-mail');
      expect(normalizarSegmento('Comunicação'), 'comunicacao');
      expect(normalizarSegmento('  pulo  duplo  '), 'pulo-duplo');
    });

    test('caminho preserva as barras', () {
      expect(
        normalizarCaminhoDeTela('Pets/Perdido/Onde e Quando'),
        'pets/perdido/onde-e-quando',
      );
    });
  });

  group('regraSegura nao vaza o que a pessoa digitou', () {
    test('corta a cauda de sugestoes do apelido', () {
      expect(
        regraSegura('Esse apelido nao e valido. Tente maria-silva, m-silva.'),
        'Esse apelido nao e valido.',
      );
    });

    test('limita a 100 caracteres', () {
      expect(regraSegura('a' * 200).length, 100);
    });
  });
}
