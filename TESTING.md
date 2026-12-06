# Relatório de testes — versão com autenticação e nuvem

## Testes executados neste ambiente

- **11/11 testes de navegador dos fluxos locais da aplicação: aprovados.**
- **Teste da tela de configuração/autenticação em produção sem credenciais: aprovado.**
- **Testes de armazenamento e migração: aprovados.**
- **Verificações estáticas de HTML/CSS/JS: aprovadas.**
- **Verificações estáticas de RLS, papéis, Realtime e ausência de service_role no frontend: aprovadas.**
- **Sintaxe JavaScript dos módulos: aprovada.**

## Cobertura do navegador (modo de teste isolado)

1. Painel e navegação responsiva.
2. Menu lateral em viewport mobile.
3. Cadastro, validação, edição, busca e filtros de atletas.
4. Escape de conteúdo fornecido pelo usuário.
5. Categorias masculinas e femininas.
6. Frequência, marcação em lote e edição de registro existente.
7. Recusa de datas futuras e categoria sem atletas.
8. Relatórios e taxa de presença.
9. Exclusão e remoção das marcações vinculadas.
10. Exportação CSV e backup JSON.
11. Importação de backup válido e recusa de JSON inválido.
12. Persistência local e migração do formato anterior.

O modo de teste é ativado apenas por substituição temporária da constante no código carregado pelo harness; a versão publicada mantém `TEST_MODE = false`.

## Testes da autenticação

O navegador foi aberto com a configuração Supabase vazia. Foi confirmado que o dashboard permanece oculto, a tela de configuração é apresentada e não há exceções JavaScript. Também foram verificadas estaticamente as policies RLS, as regras de administrador/treinador e os canais Realtime.

## O que ainda exige o projeto Supabase do proprietário

Não é possível testar autenticação real, redefinição de senha, RLS executada pelo Postgres, sincronização entre dois usuários ou Realtime efetivo sem as credenciais e contas do projeto Supabase que será usado. Esses testes precisam ser realizados após executar `supabase/schema.sql`, cadastrar os perfis e configurar `src/config.js`. Portanto, a entrega não afirma que a integração remota foi validada em produção.

## Comandos

```bash
node --check src/app.js
node --check src/cloud.js
node --check src/storage.js
node --check src/config.js
node --check sw.js
python tests/static_test.py
python tests/cloud_config_test.py
node tests/storage_test.mjs
python tests/smoke_test.py
python tests/auth_gate_test.py
```
