import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { decodeProtectedHeader, UnsecuredJWT } from 'jose';
import { carregarChaves } from '../../src/token/chaves.js';
import { criarServicoToken, AUDIENCIA } from '../../src/token/jwt.js';

const ISSUER = 'http://localhost:3000';
const USUARIO = { nome: 'Ana Teste', email: 'ana.teste', grupo: 'User' };

function escreverChave(pasta, kid) {
  const { privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  writeFileSync(join(pasta, `${kid}.key`), privateKey);
}

let pasta;
let chaves;
let servico;
let servicoAtacante;

before(async () => {
  pasta = mkdtempSync(join(tmpdir(), 'auth-proxy-chaves-'));
  escreverChave(pasta, 'kid-a');
  escreverChave(pasta, 'kid-b');
  chaves = await carregarChaves(pasta, 'kid-a');
  servico = criarServicoToken({ chaves, issuer: ISSUER });

  // Atacante: chave dele, mas usando o MESMO kid que o nosso
  const pastaAtacante = mkdtempSync(join(tmpdir(), 'auth-proxy-atacante-'));
  escreverChave(pastaAtacante, 'kid-a');
  servicoAtacante = criarServicoToken({ chaves: await carregarChaves(pastaAtacante, 'kid-a'), issuer: ISSUER });
});

// ---------- chaves ----------

test('carrega todas as chaves e marca a ativa', () => {
  assert.equal(chaves.ativa.kid, 'kid-a');
  assert.equal(chaves.publicas.size, 2);
});

test('não sobe se a chave ativa não existir na pasta', async () => {
  await assert.rejects(carregarChaves(pasta, 'kid-x'), /kid-x/);
});

test('ignora arquivos que não são chave ou têm nome fora do formato', async () => {
  const outra = mkdtempSync(join(tmpdir(), 'auth-proxy-mista-'));
  escreverChave(outra, 'kid-a');
  writeFileSync(join(outra, 'leia-me.txt'), 'texto');
  escreverChave(outra, 'nome com espaco');

  const carregadas = await carregarChaves(outra, 'kid-a');
  assert.equal(carregadas.publicas.size, 1);
});

// ---------- tokens ----------

test('emite e valida o token, devolvendo o mesmo usuário', async () => {
  const token = await servico.emitir(USUARIO);

  assert.deepEqual(await servico.validar(token), { ok: true, usuario: USUARIO });
});

test('cabeçalho usa ES256 e o kid da chave ativa', async () => {
  const cabecalho = decodeProtectedHeader(await servico.emitir(USUARIO));

  assert.equal(cabecalho.alg, 'ES256');
  assert.equal(cabecalho.kid, 'kid-a');
});

test('recusa token com grupo alterado (assinatura não bate)', async () => {
  const [cab, corpo, assinatura] = (await servico.emitir(USUARIO)).split('.');
  const payload = JSON.parse(Buffer.from(corpo, 'base64url').toString());
  payload.roles = ['Admin'];
  const forjado = [cab, Buffer.from(JSON.stringify(payload)).toString('base64url'), assinatura].join('.');

  assert.equal((await servico.validar(forjado)).ok, false);
});

test('recusa token sem assinatura (alg: none)', async () => {
  const semAssinatura = new UnsecuredJWT({ roles: ['Admin'] })
    .setSubject('ana.teste')
    .setIssuer(ISSUER)
    .setAudience(AUDIENCIA)
    .setExpirationTime('15m')
    .encode();

  assert.equal((await servico.validar(semAssinatura)).ok, false);
});

test('recusa token assinado por outra chave, mesmo com o nosso kid', async () => {
  const forjado = await servicoAtacante.emitir({ ...USUARIO, grupo: 'Admin' });

  assert.equal((await servico.validar(forjado)).ok, false);
});

test('recusa token vencido e informa o motivo', async () => {
  const umMinutoAtras = Math.floor(Date.now() / 1000) - 60;
  const servicoVencido = criarServicoToken({ chaves, issuer: ISSUER, duracao: umMinutoAtras });

  const resultado = await servico.validar(await servicoVencido.emitir(USUARIO));

  assert.deepEqual(resultado, { ok: false, motivo: 'ERR_JWT_EXPIRED' });
});

test('recusa token emitido para outro issuer', async () => {
  const outroSistema = criarServicoToken({ chaves, issuer: 'http://outro-sistema.local' });

  assert.equal((await servico.validar(await outroSistema.emitir(USUARIO))).ok, false);
});

// ---------- rotação ----------

test('depois da rotação, tokens da chave antiga continuam válidos', async () => {
  const tokenAntigo = await servico.emitir(USUARIO); // assinado com kid-a

  // mesma pasta (kid-a e kid-b), mas agora a ativa é a kid-b
  const servicoNovo = criarServicoToken({ chaves: await carregarChaves(pasta, 'kid-b'), issuer: ISSUER });

  assert.equal((await servicoNovo.validar(tokenAntigo)).ok, true);
  assert.equal(decodeProtectedHeader(await servicoNovo.emitir(USUARIO)).kid, 'kid-b');
});

test('chave antiga removida: tokens dela deixam de valer', async () => {
  const tokenAntigo = await servico.emitir(USUARIO); // assinado com kid-a

  const soNova = mkdtempSync(join(tmpdir(), 'auth-proxy-so-nova-'));
  escreverChave(soNova, 'kid-c');
  const servicoSoNova = criarServicoToken({ chaves: await carregarChaves(soNova, 'kid-c'), issuer: ISSUER });

  assert.equal((await servicoSoNova.validar(tokenAntigo)).ok, false);
});