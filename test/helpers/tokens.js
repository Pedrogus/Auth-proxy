import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { carregarChaves } from '../../src/token/chaves.js';
import { criarServicoToken } from '../../src/token/jwt.js';

// Chave nova numa pasta temporária: os testes nunca usam a sua pasta keys
export async function criarTokensDeTeste(issuer) {
  const pasta = mkdtempSync(join(tmpdir(), 'auth-proxy-chaves-'));
  const { privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  writeFileSync(join(pasta, 'kid-de-teste.key'), privateKey);

  return criarServicoToken({ chaves: await carregarChaves(pasta, 'kid-de-teste'), issuer });
}