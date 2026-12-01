# Sentinela Security — Autoavaliação de Segurança Digital

Questionário web para pequenas empresas avaliarem sua segurança digital. O projeto usa Vue 3 e Vite no frontend e Node.js, TypeScript, Express e MySQL na API.

## Como funciona

A empresa responde 20 perguntas sobre backup, senhas, antivírus e LGPD. Cada resposta vale 100, 50 ou 0 pontos. A nota de cada tema é a média das suas cinco perguntas. A nota geral pondera backup (30%), senhas (25%), antivírus (20%) e LGPD (25%).

O site destaca o tema com menor nota e monta um plano de ação. O navegador guarda até 200 avaliações por empresa no `localStorage`. Quando o banco está configurado, o site também envia as avaliações concluídas para a API.

## Desenvolvimento

Use Node.js 22.18 ou superior e, para sincronizar avaliações, MySQL 8. Crie um banco vazio com a codificação `utf8mb4` ou use o banco da versão anterior. A API cria as tabelas ausentes e carrega as perguntas iniciais no primeiro acesso ao banco. As tabelas e os identificadores são compatíveis com o banco da versão anterior que já usa o questionário de 20 perguntas.

```bash
npm ci
npm run dev
```

Use codificação de URL para caracteres especiais na senha. A variável `ConnectionStrings__Local` também é aceita no formato anterior `Server=...;Port=3306;Database=...;User=...;Password=...`. Para servidores MySQL que usam autenticação `caching_sha2_password` sem TLS, configure `MYSQL_SERVER_PUBLIC_KEY_FILE` com o caminho de uma cópia confiável da chave pública RSA do servidor.

`npm run dev` inicia a API na porta 5000 e o Vite encaminha `/api` para ela. Use `npm run dev:api` para iniciar só a API. Sem configuração do MySQL, o site continua salvando avaliações no navegador e avisa quando a sincronização falha.

### Configuração do assistente

Copie `.env.example` para `.env`, preencha as chaves e modelos dos provedores desejados e inicie a API com `node --env-file=.env backend/server.ts`. Para usar `npm run dev`, exporte as variáveis no ambiente do processo. As chaves pertencem exclusivamente ao servidor.

| Variável | Uso |
| --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Chave e ID de um modelo Gemini com suporte a `generateContent`. A API também aceita `AI_API_KEY` e `AI_MODEL`, seguidos de `AI.ApiKey` e `AI.Model` em `backend/ai.local.json`. |
| `GROQ_API_KEY`, `GROQ_MODEL` | Chave e ID de um modelo de chat disponível na conta Groq. |
| `GEMINI_ENABLED`, `GROQ_ENABLED` | Aceitam `true` (padrão) ou `false`. Provedores sem chave ou modelo são ignorados. |
| `AI_PROVIDER_PRIORITY` | Lista ordenada. Padrão `gemini,groq`. Para inverter, use `groq,gemini`. |
| `AI_REQUEST_TIMEOUT_MS` | Orçamento total das chamadas de IA em milissegundos. Padrão 45000, máximo 50000. |
| `AI_PROVIDER_TIMEOUT_MS` | Prazo de cada tentativa. Padrão 20000, limitado pelo orçamento restante. |
| `AI_MAX_ATTEMPTS` | 1 ou 2 (padrão). Cada provedor recebe no máximo uma tentativa por pergunta. |
| `AI_COOLDOWN_MS` | Pausa inicial após falhas transitórias. Padrão 60000, máximo 86400000. |

Escolha IDs habilitados para sua conta nos catálogos oficiais. Para trocar de modelo, atualize a variável correspondente e reinicie a API ou faça um novo deploy. Os limites e preços dependem do provedor, modelo e conta. [Modelos Gemini](https://ai.google.dev/gemini-api/docs/models) · [Modelos Groq](https://console.groq.com/docs/models)

O backend envia a pergunta e o mesmo contexto ao próximo provedor disponível em sequência quando encontra uma falha recuperável. Após falhas consecutivas, a pausa cresce exponencialmente com uma variação aleatória e respeita o prazo de espera informado pela API. Ao término, uma única requisição por instância testa a recuperação. Erros de chave, permissão ou modelo suspendem o provedor até a troca de chave/modelo ou reinício da instância. Recusas de segurança e limites de contexto ou de saída encerram a solicitação.

Cada instância da Vercel mantém seu próprio estado em memória. Uma inicialização a frio reinicia esse estado. O orçamento máximo de IA reserva dez segundos do limite de execução de 60 segundos para outras etapas.

## Build e execução

```bash
npm test
npm run build
npm run start:api
```

O build gera o site em `dist/` e compila a API em `backend/dist/`. Sirva o site e encaminhe `/api` para a API. Se os dois estiverem em domínios diferentes, defina `VITE_API_URL` com a URL da API incluindo `/api` durante o build e informe a origem do site em `API_CORS_ORIGINS` na API. Configure `API_HOST` e `API_PORT` se precisar alterar o endereço padrão `127.0.0.1:5000`.

## Deploy na Vercel

Use o preset Vite com a raiz do repositório. A Vercel publica o frontend em `dist/` e executa as rotas `/api/*` em uma função Node.js no mesmo domínio.

Em **Settings → Environment Variables**, cadastre as chaves de API como segredos e os IDs dos modelos da tabela acima em **Production**. Para testar em **Preview**, configure também esse ambiente. Use os nomes de servidor da tabela, sem prefixo `VITE_`. A sincronização com MySQL exige `DATABASE_URL` com um banco acessível pela API na Vercel. As alterações nas variáveis valem a partir do próximo deploy.
