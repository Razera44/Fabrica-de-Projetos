# Sentinela Security — Autoavaliação de Segurança Digital

Questionário web para pequenas empresas avaliarem sua segurança digital. O projeto usa Vue 3 e Vite no frontend e Node.js, TypeScript, Express e MySQL na API.

## Como funciona

A empresa responde 20 perguntas sobre backup, senhas, antivírus e LGPD. Cada resposta vale 100, 50 ou 0 pontos. A nota de cada tema é a média das suas cinco perguntas. A nota geral pondera backup (30%), senhas (25%), antivírus (20%) e LGPD (25%).

O site destaca o tema com menor nota e monta um plano de ação. O navegador guarda até 200 avaliações por empresa no `localStorage`. Quando o banco está configurado, o site também envia as avaliações concluídas para a API.

## Desenvolvimento

Use Node.js 22.18 ou superior e, para sincronizar avaliações, MySQL 8. Crie um banco vazio com a codificação `utf8mb4` ou use o banco da versão anterior. A API cria as tabelas ausentes e carrega as perguntas iniciais no primeiro acesso ao banco. As tabelas e os identificadores são compatíveis com o banco da versão anterior que já usa o questionário de 20 perguntas.

```bash
npm ci
export DATABASE_URL='mysql://usuario:senha@127.0.0.1:3306/segura'
npm run dev
```

Use codificação de URL para caracteres especiais na senha. A variável `ConnectionStrings__Local` também é aceita no formato anterior `Server=...;Port=3306;Database=...;User=...;Password=...`. Para servidores MySQL que usam autenticação `caching_sha2_password` sem TLS, configure `MYSQL_SERVER_PUBLIC_KEY_FILE` com o caminho de uma cópia confiável da chave pública RSA do servidor.

`npm run dev` inicia a API na porta 5000 e o Vite encaminha `/api` para ela. Use `npm run dev:api` para iniciar só a API. Sem configuração do MySQL, o site continua salvando avaliações no navegador e avisa quando a sincronização falha.

Para ativar o assistente, configure `AI_API_KEY` e `AI_MODEL` no ambiente da API. Uma configuração local existente em `backend/ai.local.json`, com as chaves `AI.ApiKey` e `AI.Model`, também é aceita. Mantenha a chave fora do Git.

## Build e execução

```bash
npm test
npm run build
npm run start:api
```

O build gera o site em `dist/` e compila a API em `backend/dist/`. Sirva o site e encaminhe `/api` para a API. Se os dois estiverem em domínios diferentes, defina `VITE_API_URL` com a URL da API incluindo `/api` durante o build e informe a origem do site em `API_CORS_ORIGINS` na API. Configure `API_HOST` e `API_PORT` se precisar alterar o endereço padrão `127.0.0.1:5000`.

## Deploy na Vercel

Use o preset Vite com a raiz do repositório. A Vercel publica o frontend em `dist/` e executa as rotas `/api/*` em uma função Node.js no mesmo domínio.

Em **Settings → Environment Variables**, configure `AI_API_KEY` como segredo e `AI_MODEL` com o ID do modelo em **Production**. A sincronização com MySQL exige `DATABASE_URL` com um banco acessível pela API na Vercel. As alterações nas variáveis valem a partir do próximo deploy.
