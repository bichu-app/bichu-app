-- MASSA DE ARESTA para `migrations/20261230000301_atividades-da-indicacao.sql`.
--
-- Aplicada pelo portao `verificar-migracao-em-banco-com-dado` no instante
-- IMEDIATAMENTE ANTES daquela migracao. O esquema visivel aqui e o da migracao
-- anterior: `directory_suggestions` ainda NAO tem `kinds`.
--
-- O DEFEITO QUE ESTA MASSA EXISTE PARA REPRODUZIR: a migracao acrescenta uma
-- coluna `NOT NULL` e a preenche a partir de `kind`. **Em banco VAZIO ela aplica
-- sem erro e sem preencher nada**, e e so assim que `make reset` e a esteira a
-- exercitariam. As formas de ela estar errada so aparecem com dado:
--
-- 1. esquecer o `UPDATE` -- o `SET NOT NULL` recusa e a subida morre (o
--    portao reprova pelo passo 3, e e o desfecho mais barato);
-- 2. preencher com valor fixo (`ARRAY['vet']`) em vez de `ARRAY[kind]` -- a
--    indicacao de banho e tosa vira veterinario em silencio; o `CHECK`
--    `kind = kinds[1]` recusa, e o `.depois.sql` cobra o valor de cada linha;
-- 3. tocar so as pendentes -- as decididas ficam sem lista e o `NOT NULL`
--    recusa. A massa semeia uma de cada estado.
INSERT INTO users (id, email, display_name, created_at, updated_at, public_ref)
VALUES (
  '00000000-0000-7000-8000-00000000b001'::uuid,
  'massa-atividades@exemplo.invalid',
  'Quem Indicou Atividades',
  now(), now(),
  translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_')
);

-- `INSERT` direto, e nao por `directory_suggestions_registrar`: a massa semeia
-- ESTADO, e passar pela funcao faria ela medir a funcao em vez de semear.
INSERT INTO directory_suggestions (
  id, ref, suggested_by_user_id, display_name, kind,
  city, state, neighborhood, contact_kind, contact_value, review_status,
  decided_at, decline_reason
) VALUES
  ('00000000-0000-7000-8000-00000000b011'::uuid, 'massa-atividades-pendente-0001',
   '00000000-0000-7000-8000-00000000b001'::uuid, 'Massa Banho Pendente', 'groomer',
   'Sao Paulo', 'SP', 'Bela Vista', 'phone', '+551130612200', 'pending', NULL, NULL),
  ('00000000-0000-7000-8000-00000000b012'::uuid, 'massa-atividades-recusada-001',
   '00000000-0000-7000-8000-00000000b001'::uuid, 'Massa Clinica Recusada', 'clinic',
   'Sao Paulo', 'SP', 'Bela Vista', 'phone', '+551130612201', 'declined', now(), 'Massa: ja existe');
