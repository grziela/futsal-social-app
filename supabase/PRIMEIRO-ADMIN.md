# Criar o primeiro administrador e os treinadores

1. No Supabase, abra **Authentication → Users → Add user → Create new user**.
2. Crie o usuário administrador com e-mail e senha temporária. Confirme o usuário (marque como confirmado, se a tela oferecer essa opção).
3. Copie o UUID desse usuário na lista de usuários.
4. No **SQL Editor**, execute o bloco abaixo substituindo os três valores indicados.

```sql
-- Troque os valores entre aspas pelos dados reais.
with new_org as (
  insert into public.organizations (name)
  values ('Futsal Social')
  returning id
)
insert into public.profiles (id, org_id, full_name, role, active)
select
  'COLE-AQUI-O-UUID-DO-USUARIO-ADMIN'::uuid,
  id,
  'Administrador Futsal Social',
  'admin',
  true
from new_org;
```

## Adicionar um treinador

1. Em **Authentication → Users → Add user**, crie a conta do treinador.
2. Copie o UUID do treinador.
3. No SQL Editor, descubra o `org_id` criado acima:

```sql
select id, name from public.organizations;
```

4. Insira o perfil do treinador, usando o UUID do usuário e o UUID da organização:

```sql
insert into public.profiles (id, org_id, full_name, role, active)
values (
  'UUID-DO-USUARIO-TREINADOR'::uuid,
  'UUID-DA-ORGANIZACAO'::uuid,
  'Nome do Treinador',
  'coach',
  true
);
```

Repita para cada treinador. Todos os usuários com o mesmo `org_id` compartilham a mesma equipe e os mesmos cadastros.

## Desativar acesso

```sql
update public.profiles set active=false where id='UUID-DO-USUARIO'::uuid;
```

Para reativar, use `active=true`. Para promover um treinador a administrador, altere `role='admin'` apenas após autorização institucional.

**Nunca** coloque a chave `service_role` no GitHub ou no arquivo `src/config.js`. A aplicação utiliza apenas a chave pública `anon`/`publishable`; as permissões reais são impostas pelas políticas RLS do banco.
