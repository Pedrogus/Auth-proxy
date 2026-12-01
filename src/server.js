import { criarProvedorLocal } from './auth/local/provedor.js';
import { loadConfig, ConfigError } from './config/index.js';
import { carregarChaves } from './token/chaves.js';
import { criarServicoToken } from './token/jwt.js';
import { createApp } from './app.js';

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

let provedor;
let tokens;
try {
  provedor = await criarProvedorLocal(config.usersFile);
  const chaves = await carregarChaves(config.jwtKeysDir, config.jwtActiveKid);
  tokens = criarServicoToken({ chaves, issuer: config.publicUrl });
} catch (erro) {
  console.error(erro.message);
  process.exit(1);
}

const app = createApp(config, { provedor, tokens });

const server = app.listen(config.port, config.host, (erro) => {
  if (erro) return; // tratado no server.on('error')
  console.log(`infra-auth ouvindo em http://${config.host}:${config.port} (${config.nodeEnv})`);
});

server.on('error', (erro) => {
  console.error(`Não foi possível abrir a porta ${config.port}: ${erro.code}`);
  process.exit(1);
});

function encerrar(sinal) {
  console.log(`${sinal} recebido, encerrando...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => encerrar('SIGINT'));
process.on('SIGTERM', () => encerrar('SIGTERM'));