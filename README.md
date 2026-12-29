# AllianceHub — site do PKA com login

**No ar:** <https://alliancehub.fdbarbosa18.workers.dev>
(Cloudflare Workers + Supabase, tudo no plano grátis.)

**Como atualiza:** o código mora num repositório no **GitHub** ligado ao
Cloudflare. Toda versão nova que entra no GitHub (push na branch principal)
**atualiza o site sozinha** em ~1 minuto — sem zip, sem upload manual.
Ao publicar mudança em JS/CSS, troque o `?v=` dos assets (index.html,
imports do app.js e fetch do catálogo, sempre o mesmo valor) — senão o
navegador de quem já visitou segura a versão velha por até 1h.

> Regra de ouro: a chave **publishable/anon** do Supabase pode aparecer no
> site (ela fica em `public/assets/config.js`, pública de propósito — quem protege
> os dados é o RLS no banco). A chave **secret/service_role** é segredo —
> nunca cole ela em lugar nenhum do site nem do GitHub.

## Parte 1 — Supabase (login e dados)

1. Abra **supabase.com** → botão **Start your project** → entre com Google
   ou e-mail e crie a conta grátis.
2. Clique em **New project**. Nome: `alliancehub`. Crie uma senha
   forte pro banco e guarde (não é a senha que as pessoas vão usar no site).
   Região: **South America (São Paulo)** se aparecer. Clique em criar e
   espere ~2 minutos.
3. **Rodar o SQL (no navegador, não na sua máquina):** no menu da esquerda
   clique em **SQL Editor** → **New query**. Abra o arquivo
   `supabase/schema.sql` desta pasta, copie **tudo**, cole na caixa grande
   e clique no botão **Run** (canto inferior direito). Deve aparecer
   "Success". Pronto — isso cria as tabelas e a trava que faz cada pessoa
   ver só os próprios dados.
4. **Pegar as 2 chaves:** menu **Project Settings** (engrenagem) → **API**.
   Copie e guarde num bloco de notas:
   - **Project URL** (começa com `https://...supabase.co`)
   - **anon public** (chave longa)
   Não copie a `service_role`.

## Parte 2 — Cloudflare ligado ao GitHub (atualiza sozinho)

O site já está no ar como Worker `alliancehub`. Pra ele passar a atualizar
sozinho a cada versão nova, é só ligar o repositório uma vez:

5. No Cloudflare: **Workers & Pages** → clique no projeto **alliancehub**.
6. Aba **Settings** → seção **Build** → **Connect** (GitHub).
7. Autorize o Cloudflare no GitHub e escolha o repositório **alliancehub**.
8. Confira: branch de produção = a principal (`main`); comando de deploy =
   `npx wrangler deploy` (já vem assim); sem comando de build.
9. **Save / Deploy**. Pronto: daqui pra frente, push no GitHub = site novo
   no ar sozinho. Dá pra acompanhar em **Deployments** no projeto.

Não precisa cadastrar variável nenhuma no Cloudflare: a URL e a chave
pública do Supabase já vão dentro do código, em `public/assets/config.js`.

## Parte 3 — Endereços do login no Supabase

10. No Supabase: menu **Authentication** → **URL Configuration**:
   - **Site URL**: `https://alliancehub.fdbarbosa18.workers.dev`
   - **Redirect URLs**: adicione
     `https://alliancehub.fdbarbosa18.workers.dev/**`
   Salve. Isso faz o link de confirmação de e-mail voltar pro site certo.

## Parte 4 — Testar

11. Abra o endereço do site → **Entrar** → **Criar conta** com seu e-mail,
    confirme pelo link que chegar, entre, monte um time.
12. Saia e crie outra conta com outro e-mail: tem que estar **zerado**.
    Se sim, está tudo certo e pode divulgar o link. 🎉

**Avisos honestos do plano grátis:** o Supabase pausa o projeto se ficar
~1 semana sem ninguém usar (o site tem um "ping" anti-pausa; ver seção
técnica abaixo) e o e-mail de confirmação grátis tem limite baixo — se
muita gente for se cadastrar, ative login com Google ou SMTP próprio
(seção técnica). Sem login, o site também funciona como visitante,
guardando os dados só no aparelho da pessoa.

---
## Detalhes técnicos / passo a passo completo

### 1. Criar conta no Supabase e o projeto
1. Acesse <https://supabase.com> → **Start your project** → entre com GitHub ou e-mail.
2. **New project**: nome `alliancehub`, senha do banco forte (guarde num
   gerenciador de senhas — não é a senha do site), região **South America
   (São Paulo)** se disponível.
3. Espere o projeto provisionar (~2 min).

### 2. Rodar o SQL (tabelas + RLS)
1. No projeto: **SQL Editor → New query**.
2. Cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
3. Confira em **Table Editor**: tabelas `profiles` e `user_state`, ambas com
   RLS ligada. Em **Authentication → Policies**, as policies "…o próprio".

### 3. Pegar URL e anon key
**Project Settings → API Keys**: copie a chave **publishable**
(`sb_publishable_...`); a **Project URL** é
`https://<project-id>.supabase.co`. (Não copie a chave **secret**.)

### 4. Configurar o Auth
Em **Authentication → URL Configuration**:
- **Site URL**: a URL final do site (preencha depois do passo 6, ex.
  `https://alliancehub.fdbarbosa18.workers.dev`).
- **Redirect URLs**: adicione `https://alliancehub.fdbarbosa18.workers.dev/**` e, para
  testar local, `http://localhost:8080/**`.

Em **Authentication → Providers**:
- **Email**: já vem ligado. Mantenha "Confirm email" ligado.
  - O remetente embutido do plano grátis é bem limitado (poucos e-mails/hora,
    pensado para teste). Para abrir ao público, configure **SMTP próprio**
    (Authentication → Emails → SMTP Settings) com um serviço grátis
    (ex.: Resend/Brevo) — ou incentive o login com Google.
- **Google** (opcional): ligue o provedor e siga o guia do Supabase para
  criar as credenciais no Google Cloud Console; cole Client ID/Secret lá.
  Sem isso, o botão Google mostra erro amigável e o e-mail/senha funciona.

### 5. Cloudflare Workers + GitHub (deploy automático)
O site é um Worker de arquivos estáticos (`wrangler.toml` com `[assets]`
servindo **só a pasta `public/`** — é o que vai pro ar, nada além; README,
testes e SQL ficam no repo sem publicar). Não há build.
1. Repositório no GitHub com esta pasta (branch principal `main`).
2. Cloudflare → **Workers & Pages** → **alliancehub** → **Settings** →
   **Build** → **Connect** → autorize e escolha o repositório.
3. Branch de produção `main`, deploy `npx wrangler deploy`, sem build.
4. Todo push na `main` publica sozinho; o histórico fica em **Deployments**.
   Endereço: `https://alliancehub.fdbarbosa18.workers.dev`.

### 6. Config do Supabase no site
Sem variáveis no Cloudflare: `public/assets/config.js` (versionado no git) guarda
só a **Project URL** e a chave **publishable/anon**, pública por design.
A chave **secret/service_role** nunca entra no repo nem no site.

### 7. Ping anti-pausa (Supabase Free pausa após ~1 semana sem uso)
`.github/workflows/keepalive.yml` pinga o Supabase e o site a cada 3 dias.
Configure as variáveis em *Settings → Secrets and variables → Actions →
Variables*: `SITE_URL`, `SUPABASE_URL` e `SUPABASE_ANON_KEY` (publishable).
Sem as variáveis, o workflow só avisa e não falha.

### 8. Testar de verdade
1. Abra o site, **Criar conta** com um e-mail seu, confirme pelo link.
2. Monte um time, feche um Pokélog, registre uma sessão.
3. Saia, entre com outra conta: deve estar **zerado** (isolamento ✓).
4. Volte à primeira conta: dados lá ✓.

---

## Rodar local

```bash
npm test          # testes das regras PKA + arquivos + RLS
npm run serve     # http://localhost:8080 (modo visitante/demo)
```

O login já funciona local: `public/assets/config.js` (versionado, só chave pública)
aponta pro Supabase de produção. Pra testar com outro projeto Supabase,
troque URL/chave nesse arquivo (modelo em `config.example.js na raiz`).

## Catálogo / Tier List

Já está completo: `public/data/catalog.json` tem os **926 registros** de tier do
site pessoal (só `dexId, hp, level, route, source, tier, variant` — nenhum
dado pessoal, nenhum time). A Tier List carrega esse arquivo sozinha.
Normal/★Shiny/Mega/Ultimate separados, estrela dourada no nome, ★Delcatty
conta como Fada, Smeargles elementais shiny T1. Sem tier = fora da lista.
Sprites de todos (shiny com sprite shiny, Mega com sprite da forma) vêm do
projeto PokeAPI/sprites via CDN, com fallback — nenhuma imagem quebrada.

## Segurança — o que já está feito

- RLS em todas as tabelas, policies só do dono, `anon` sem acesso às tabelas.
- Só a chave publishable/anon pública no frontend (`public/assets/config.js`);
  nenhum segredo no repo (`.gitignore` cobre `.env*`/`.dev.vars`/zips).
- CSP + `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`,
  HSTS e `frame-ancestors 'none'` em `public/_headers`.
- Entradas validadas/clampadas no front; estado por usuário limitado a 1 MB
  no banco; import de backup com teto de tamanho e confirmação.
- Senhas ficam com o Supabase Auth (hash + confirmação de e-mail +
  recuperação) — o site nunca vê nem guarda senha.

## Limites do plano grátis (resumo)

- Supabase Free: 500 MB de banco, 50 mil usuários ativos/mês, pausa após
  ~1 semana sem atividade (mitigado pelo ping), sem backup automático —
  o botão **Exportar progresso** do site é o backup do usuário; considere
  exportar o banco de tempos em tempos no painel.
- Cloudflare Workers Free: arquivos estáticos com banda generosa; builds
  via GitHub contam no limite de builds do plano. Domínio próprio opcional
  (só o domínio custa, se quiser um).

## Estrutura

```
public/index.html           página única (6 abas) — public/ é o site
public/assets/app.js        UI + auth + sincronização
public/assets/logic.js      regras PKA (multiplicador, runa, shards, Hazard)
public/assets/data.js       catálogo (926) + rota, rotações
public/data/catalog.json    base de tiers (926 registros)
public/assets/styles.css    tema escuro, mobile com barra inferior
public/assets/config.js     URL + chave publishable do Supabase (pública)
public/_headers             CSP e headers de segurança
wrangler.toml               Workers static assets (deploy via GitHub)
supabase/schema.sql         tabelas + RLS + trigger de cadastro
tests/smoke.mjs             testes (npm test)
```

<!-- deploy: imagens -->
