import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const pasta = resolve(process.argv[2] ?? 'keys');

// kid = identificador da chave. Data + sufixo aleatório: fácil de saber a idade.
const kid = `${new Date().toISOString().slice(0, 10)}-${randomBytes(3).toString('hex')}`;

const { privateKey } = generateKeyPairSync('ec', {
  namedCurve: 'P-256',
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const arquivo = join(pasta, `${kid}.key`);
mkdirSync(pasta, { recursive: true });

// 'wx' = falha se o arquivo já existir. Nunca sobrescreve uma chave.
writeFileSync(arquivo, privateKey, { flag: 'wx', mode: 0o600 });

console.log(`Chave criada em: ${arquivo}`);
console.log(`Coloque no .env: JWT_ACTIVE_KID=${kid}`);