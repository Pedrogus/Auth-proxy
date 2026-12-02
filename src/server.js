import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadConfig, ConfigError } from './config/index.js';
import { createApp } from './app.js';
import { criarProvedorLocal } from './auth/local/provedor.js';
import { carregarChaves } from './token/chaves.js';
import { criarServicoToken } from './token/jwt.js';
import { criarRepositorioRefresh } from './store/refresh.js';

// ---------- 1. Configuração ----------

let config;
try {
  config = loadConfig();
} catch (erro) {
  if (erro instanceof ConfigError) {
    console.error(erro.message);
    process.exit(1);
  }
  throw erro;
}

// ---------- 2. Dependências ----------
// Tudo que pode falhar por arquivo faltando ou inválido é carregado aqui,
// antes de abrir a porta. Se algo der errado, o serviço nem sobe.

let provedor;
let tokens;
let refresh;
try {
  provedor = await criarProvedorLocal(config.usersFile);

  const chaves = await carregarChaves(config.jwtKeysDir, config.jwtActiveKid);
  tokens = criarServicoToken({ chaves, issuer: config.publicUrl });

  mkdirSync(dirname(config.sessionDbFile), { recursive: true });
  refresh = criarRepositorioRefresh(config.sessionDbFile);
} catch (erro) {
  console.error(erro.message);
  process.exit(1);
}

// ---------- 3. Aplicação ----------

const app = createApp(config, { provedor, tokens, refresh });

// Apaga refresh tokens vencidos na subida e a cada hora.
// O unref() não deixa esse timer, sozinho, segurar o processo vivo.
refresh.limparVencidos();
setInterval(() => refresh.limparVencidos(), 60 * 60 * 1000).unref();

const server = app.listen(config.port, config.host, (erro) => {
  if (erro) return; // tratado no server.on('error')
  console.log(`infra-auth ouvindo em http://${config.host}:${config.port} (${config.nodeEnv})`);
});

server.on('error', (erro) => {
  console.error(`Não foi possível abrir a porta ${config.port}: ${erro.code}`);
  process.exit(1);
});

// ---------- 4. Encerramento ----------

function encerrar(sinal) {
  console.log(`${sinal} recebido, encerrando...`);

  server.close(() => {
    refresh.fechar();
    process.exit(0);
  });

  // Se alguma conexão travar, força a saída em 10 segundos
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => encerrar('SIGINT'));
process.on('SIGTERM', () => encerrar('SIGTERM'));