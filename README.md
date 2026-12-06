# Futsal Social — Gestão Esportiva

Aplicação web responsiva e instalável (PWA) para gestão de atletas, categorias e frequência, com autenticação, perfis de administrador/treinador e sincronização em tempo real usando Supabase.

## Recursos

- Login por e-mail e senha, sessão persistente e redefinição de senha.
- Perfil de organização com papéis `admin` e `coach`.
- Dados multiusuário compartilhados por organização.
- Sincronização de atletas e frequência com Supabase Realtime.
- Row Level Security (RLS): cada usuário só acessa a própria organização; exclusões restritas a administradores.
- Painel, cadastro, fichas, categorias, frequência, relatórios e exportação CSV.
- Backup JSON (exportação e restauração restritas ao administrador na interface).
- PWA com manifest, ícones e cache dos arquivos estáticos.

## 1. Criar o projeto Supabase

1. Acesse https://supabase.com/ e crie um projeto.
2. Escolha uma senha forte para o banco e guarde-a fora do repositório.
3. Abra **Project Settings → API** (ou **Connect**) e copie:
   - Project URL;
   - chave pública `anon`/`publishable`.
4. No Supabase, abra **SQL Editor → New query**, cole todo o conteúdo de `supabase/schema.sql` e execute.
5. Abra `src/config.js` e substitua:

```js
export const SUPABASE_URL = 'COLE_AQUI_A_URL_DO_PROJETO';
export const SUPABASE_ANON_KEY = 'COLE_AQUI_A_CHAVE_ANON_PUBLICA';
```

Use a URL e a chave pública do seu próprio projeto. Não use `service_role`, senha do banco ou qualquer segredo administrativo no frontend.

## 2. Criar o administrador e os treinadores

Siga exatamente `supabase/PRIMEIRO-ADMIN.md`:

1. Crie o primeiro usuário em **Authentication → Users → Add user**.
2. Execute o SQL de bootstrap para criar a organização e associar o primeiro usuário com `role='admin'`.
3. Crie cada treinador em Authentication e associe seu UUID à mesma organização com `role='coach'`.

Não existe cadastro público aberto. Isso é intencional: somente pessoas autorizadas pela administração devem receber acesso.

### Permissões

| Ação | Administrador | Treinador |
|---|---:|---:|
| Consultar atletas e frequência | Sim | Sim |
| Cadastrar e editar atletas | Sim | Sim |
| Registrar e editar frequência | Sim | Sim |
| Excluir atletas | Sim | Não |
| Importar/restaurar backup (botão disponível apenas ao admin) | Sim | Não na interface |
| Exportar backup JSON (botão disponível apenas ao admin) | Sim | Não na interface |
| Exportar relatório CSV | Sim | Sim |

As políticas RLS no banco são a proteção efetiva para isolamento por organização e exclusão administrativa. Como treinadores podem editar registros individualmente, a RLS também permite operações de inserção/edição que um cliente modificado poderia usar para fazer alterações em lote; para impor restauração de backup exclusivamente no servidor, será necessário adicionar uma Edge Function/RPC administrativa. Ocultar botões na interface não é considerado controle de segurança.

## 3. Configurar autenticação no Supabase

Em **Authentication → URL Configuration**:

- Site URL: endereço publicado do GitHub Pages, por exemplo `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/`.
- Redirect URLs: adicione o mesmo endereço e `http://localhost:4173/**` para desenvolvimento.

Se o projeto exigir confirmação de e-mail, confirme cada conta antes do primeiro login. O link de redefinição de senha usa a URL atual da aplicação.

## 4. Executar localmente

É necessário servir por HTTP, não abrir `index.html` via `file://`.

```bash
python -m http.server 4173
```

Acesse http://localhost:4173. Faça login com o usuário criado no Supabase. O navegador precisa de conexão com a internet para autenticar e carregar a biblioteca Supabase.

## 5. Publicar no repositório GitHub que você já criou

### Pelo site do GitHub (mais simples)

1. Abra o repositório que você já criou.
2. Extraia o ZIP `futsal-social-app.zip` no computador.
3. Entre na pasta `futsal-social-app` extraída.
4. Envie **o conteúdo dessa pasta** para a raiz do repositório, e não a pasta externa inteira. Na raiz do GitHub devem aparecer `index.html`, `src/`, `supabase/`, `icons/`, `.github/`, `manifest.webmanifest`, `sw.js`, `README.md` e os demais arquivos.
5. Se o repositório já tiver um `README.md`, escolha substituir pelo README desta versão.
6. Faça o commit na branch `main`.
7. Abra **Settings → Pages** e escolha **GitHub Actions** como fonte.
8. Abra a aba **Actions**, acompanhe o workflow **Deploy static site to GitHub Pages** e aguarde ficar verde.
9. Abra a URL que o GitHub Pages mostrar. O padrão é `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/`.

### Pelo Git (alternativa)

Dentro da pasta extraída do projeto:

```bash
git init
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
git add .
git commit -m "Publica Futsal Social com login e sincronizacao"
git push -u origin main
```

Se o repositório já estiver clonado e conectado, copie os arquivos para a pasta local dele e execute apenas `git add .`, `git commit` e `git push`.

## 6. Instalar como aplicativo (PWA)

Depois de publicar em HTTPS, abra o site no celular. No Android/Chrome, use o menu do navegador e escolha **Instalar app** ou **Adicionar à tela inicial**. No iPhone, abra pelo Safari e use **Compartilhar → Adicionar à Tela de Início**. O app depende de internet para autenticar e sincronizar dados.

## 7. Testar sincronização entre dispositivos

1. Abra o site em um computador e entre como administrador.
2. Abra o mesmo site em outro navegador/celular e entre como treinador.
3. Cadastre um atleta no primeiro dispositivo.
4. O cadastro deve aparecer no segundo dispositivo após o evento Realtime.
5. Registre uma frequência no segundo dispositivo e confirme no primeiro.
6. Teste que o treinador não consegue excluir atletas nem restaurar backups.

## 8. Segurança e LGPD

O sistema pode conter dados pessoais de crianças e adolescentes. Antes do uso real, defina formalmente quem pode acessar os dados, finalidade, base legal, responsáveis pelo tratamento, política de privacidade, retenção e exclusão, rotina de backup e resposta a incidentes. Colete apenas o estritamente necessário e evite dados sensíveis ou informações clínicas. Restrinja contas individuais; não compartilhe senhas. Ative MFA para administradores. Configure backups do banco no plano Supabase escolhido.

A chave pública Supabase no frontend não é uma senha: a segurança depende das políticas RLS. Nunca publique a `service_role`.

## 9. Limitações desta entrega

- A criação de contas de treinadores é feita pelo administrador no painel Supabase, seguida da associação do perfil à organização via SQL. Não há painel interno de convite/gestão de usuários.
- Sincronização Realtime requer internet. A aplicação não oferece edição offline com fila e resolução de conflitos.
- A sincronização de alterações simultâneas no mesmo registro usa a regra prática de última gravação; para uso de grande escala, recomenda-se auditoria e controle otimista de versão.
- A publicação GitHub Pages e as credenciais do seu Supabase precisam ser configuradas por você, pois dependem das suas contas.

## 10. Testes

```bash
node --check src/app.js
node --check src/cloud.js
node --check src/storage.js
node --check src/config.js
node --check sw.js
python tests/static_test.py
node tests/storage_test.mjs
```

A validação real de autenticação, políticas RLS e Realtime exige um projeto Supabase configurado e contas de teste; não é possível declarar esses testes aprovados antes de executar no seu projeto.
