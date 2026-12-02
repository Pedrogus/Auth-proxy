import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadConfig, ConfigError } from '../../src/config/index.js';
import { envBase } from '../helpers/ambiente.js';

// Tudo válido, mas sem NODE_ENV, para testar o valor padrão
const base = { ...envBase, NODE_ENV: undefined };

test('usa padrões seguros quando a variável não existe', () => {
  const config = loadConfig(base);
  assert.equal(config.nodeEnv, 'development');
  assert.equal(config.host, '127.0.0.1');
  assert.equal(config.port, 3000);
});

test('não sobe sem PUBLIC_URL', () => {
  assert.throws(() => loadConfig({ ...base, PUBLIC_URL: undefined }), ConfigError);
});

test('recusa porta inválida', () => {
  assert.throws(() => loadConfig({ ...base, PORT: 'abc' }), /PORT/);
});

test('em produção exige loopback e https, e lista os dois problemas', () => {
  const env = {
    ...base,
    NODE_ENV: 'production',
    HOST: '0.0.0.0',
    PUBLIC_URL: 'http://auth.contoso.local',
  };
  assert.throws(
    () => loadConfig(env),
    (erro) => erro instanceof ConfigError && erro.problemas.length === 2,
  );
});

test('configuração não pode ser alterada depois de carregada', () => {
  const config = loadConfig(base);
  assert.throws(() => {
    config.port = 1;
  }, TypeError);
});

test('não sobe sem CSRF_SECRET', () => {
  assert.throws(() => loadConfig({ ...base, CSRF_SECRET: undefined }), /CSRF_SECRET/);
});

test('recusa segredo curto sem mostrar o valor na mensagem', () => {
  assert.throws(
    () => loadConfig({ ...base, CSRF_SECRET: 'curto-demais' }),
    (erro) => erro instanceof ConfigError && !erro.message.includes('curto-demais'),
  );
});

test('usa data/usuarios.json como arquivo de usuários padrão', () => {
  const config = loadConfig(base);
  assert.ok(config.usersFile.endsWith(join('data', 'usuarios.json')));
});

test('não sobe sem JWT_ACTIVE_KID', () => {
  assert.throws(() => loadConfig({ ...base, JWT_ACTIVE_KID: undefined }), /JWT_ACTIVE_KID/);
});

test('recusa kid que tenta sair da pasta de chaves', () => {
  for (const kid of ['../segredo', 'a/b', 'a\\b', 'chave.key']) {
    assert.throws(() => loadConfig({ ...base, JWT_ACTIVE_KID: kid }), /JWT_ACTIVE_KID/);
  }
});