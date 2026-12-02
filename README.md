# Auth-proxy
Desenvolvimento de microservice de autentcação user.

- **Fase A:** login com Active Directory via LDAPS e sessão em JWT.
- **Fase B:** login com Microsoft Entra ID (OIDC).

O gateway fica na frente da aplicação e repassa o usuário autenticado
em cabeçalhos `X-Forwarded-*`. A aplicação não implementa login.

## Requisitos

- Node.js 24 ou superior

## Como rodar

```bash
npm install
cp .env.example .env   # no PowerShell: Copy-Item .env.example .env
npm run dev
```

Teste: `GET http://127.0.0.1:3000/health` deve responder `{"status":"ok"}`.

## Scripts

| Script | O que faz |
|---|---|
| `npm run dev` | Sobe com recarga automática e lê o `.env` |
| `npm start` | Sobe sem recarga (produção) |
| `npm test` | Roda os testes (`node:test`) |
| `npm run lint` | Analisa o código com ESLint |

## Configuração

| Variável | Obrigatória | Padrão | Descrição |
|---|---|---|---|
| `NODE_ENV` | Não | `development` | `development`, `test` ou `production` |
| `HOST` | Não | `127.0.0.1` | Em produção, precisa ser loopback |
| `PORT` | Não | `3000` | Porta interna |
| `PUBLIC_URL` | Sim | | URL acessada pelo navegador. Em produção, `https` |
| `CSRF_SECRET` | Sim | | Segredo do token CSRF, mínimo de 32 caracteres. Gerar com `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` |
| `JWT_KEYS_DIR` | Não | `keys` | Pasta das chaves de assinatura do JWT |
| `JWT_ACTIVE_KID` | Sim | | Chave que assina tokens novos. Gerar com `npm run chaves` |
| `SESSION_DB_FILE` | Não | `data/sessoes.db` | Banco SQLite dos refresh tokens |

O serviço não sobe se alguma variável for inválida e lista todos os problemas.

## Rotas

| Rota | Descrição |
|---|---|
| `GET /health` | Verificação de saúde, sem login |
| `GET /login` | Formulário de login com token CSRF |
| `POST /login` | Valida CSRF, origem, usuário, senha e conta ativa. Cria a sessão e redireciona para `/me` |
| `GET /me` | Dados do usuário logado (exige login) |
| `GET /admin` | Exemplo de rota só para o grupo `Admin` |
| `POST /logout` | Revoga a sessão e apaga os cookies |
| `POST /login` | Valida CSRF e origem (autenticação no AD em desenvolvimento) |

## Sessão

- **JWT de acesso (ES256):** 15 minutos, em cookie `HttpOnly` e `SameSite=Lax`.
- **Refresh token:** valor aleatório, guardado só como hash SHA-256 no SQLite.
  Trocado a cada uso. Se um token já usado reaparecer, a sessão inteira é revogada.
- **Sessão máxima:** 8 horas desde o login.

## Rotação de chave do JWT

**Planejada:**

1. `npm run chaves` gera a chave nova.
2. Trocar `JWT_ACTIVE_KID` para o novo `kid` e reiniciar o serviço.
3. Manter o arquivo da chave antiga por pelo menos 15 minutos (validade do JWT).
4. Apagar a chave antiga e reiniciar.

**Emergencial (chave vazou):** mesmos passos, mas apagando a chave antiga
já no passo 2. Os usuários são renovados pelo refresh, sem precisar logar de novo.

## Limitações conhecidas

- Um JWT continua válido até vencer (até 15 min), mesmo após o logout,
  se tiver sido copiado antes.
- No provedor local, uma conta desativada continua com acesso até o
  refresh vencer (até 8 h). Para cortar antes, reiniciar com o banco de
  sessões limpo.

## Licença

MIT