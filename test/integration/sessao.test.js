import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/index.js';
import { criarRepositorioRefresh } from '../../src/store/refresh.js';
import { envBase } from '../helpers/ambiente.js';
import { provedorFalso } from '../helpers/provedor.js';
import { criarTokensDeTeste } from '../helpers/tokens.js';
import { logar } from '../helpers/login.js';

const tokens = await criarTokensDeTeste(envBase.PUBLIC_URL);
const app = createApp(loadConfig(envBase), {
  provedor: provedorFalso,
  tokens,
  refresh: criarRepositorioRefresh(':memory:'),
});

// ---------- sem sessão ----------

test('sem sessão, o navegador é mandado para o login', async () => {
  const res = await request(app).get('/me').set('Accept', 'text/html');

  assert.equal(res.status, 302);
  assert.equal(res.headers.location, '/login');
});

test('sem sessão, uma API recebe 401', async () => {
  const res = await request(app).get('/me').set('Accept', 'application/json');

  assert.equal(res.status, 401);
  assert.deepEqual(res.body, { erro: 'Não autenticado' });
});

// ---------- com sessão e grupos ----------

test('depois do login, /me devolve o usuário e não vai para cache', async () => {
  const agent = request.agent(app);
  await logar(agent, 'ana.teste');

  const res = await agent.get('/me').set('Accept', 'application/json');

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { nome: 'Ana Teste', email: 'ana.teste', grupo: 'User' });
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('usuário do grupo User não entra na área de admin', async () => {
  const agent = request.agent(app);
  await logar(agent, 'ana.teste');

  const res = await agent.get('/admin').set('Accept', 'application/json');

  assert.equal(res.status, 403);
  assert.deepEqual(res.body, { erro: 'Acesso negado' });
});

test('usuário do grupo Admin entra na área de admin', async () => {
  const agent = request.agent(app);
  await logar(agent, 'bia.admin');

  const res = await agent.get('/admin').set('Accept', 'application/json');

  assert.equal(res.status, 200);
});

// ---------- ataques ----------

test('cookie de sessão adulterado é tratado como sem sessão', async () => {
  // JWT escrito à mão com alg "none" e roles ["Admin"]
  const res = await request(app)
    .get('/admin')
    .set('Accept', 'application/json')
    .set('Cookie', 'sessao=eyJhbGciOiJub25lIn0.eyJyb2xlcyI6WyJBZG1pbiJdfQ.');

  assert.equal(res.status, 401);
});

test('token válido de outro sistema não abre sessão aqui', async () => {
  const outroSistema = await criarTokensDeTeste('http://outro-sistema.local');
  const tokenAlheio = await outroSistema.emitir({ nome: 'X', email: 'x', grupo: 'Admin' });

  const res = await request(app)
    .get('/admin')
    .set('Accept', 'application/json')
    .set('Cookie', `sessao=${tokenAlheio}`);

  assert.equal(res.status, 401);
});

// ---------- renovação ----------

test('JWT inválido com refresh válido renova a sessão sozinho', async () => {
  const login = await logar(request.agent(app), 'ana.teste');
  const cookieRefresh = login.headers['set-cookie']
    .find((c) => c.startsWith('refresh='))
    .split(';')[0];

  const res = await request(app)
    .get('/me')
    .set('Accept', 'application/json')
    .set('Cookie', `sessao=vencido; ${cookieRefresh}`);

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { nome: 'Ana Teste', email: 'ana.teste', grupo: 'User' });

  const novos = res.headers['set-cookie'].join(';');
  assert.match(novos, /sessao=[^;]+/);
  assert.match(novos, /refresh=[^;]+/);
  assert.ok(!novos.includes(cookieRefresh), 'o refresh deveria ter sido trocado');
});

// ---------- logout ----------

test('logout apaga os cookies e manda para o login', async () => {
  const agent = request.agent(app);
  await logar(agent, 'ana.teste');

  const res = await agent.post('/logout').set('Origin', envBase.PUBLIC_URL);
  const cookies = res.headers['set-cookie'].join(';');

  assert.equal(res.status, 303);
  assert.equal(res.headers.location, '/login');
  assert.match(cookies, /sessao=;.*Expires=Thu, 01 Jan 1970/);
  assert.match(cookies, /refresh=;.*Expires=Thu, 01 Jan 1970/);
});

test('depois do logout, o refresh antigo não renova mais a sessão', async () => {
  const agent = request.agent(app);
  const login = await logar(agent, 'ana.teste');
  const cookieRefresh = login.headers['set-cookie']
    .find((c) => c.startsWith('refresh='))
    .split(';')[0];

  await agent.post('/logout').set('Origin', envBase.PUBLIC_URL);

  // simula alguém que guardou o refresh antes do logout
  const res = await request(app)
    .get('/me')
    .set('Accept', 'application/json')
    .set('Cookie', `sessao=vencido; ${cookieRefresh}`);

  assert.equal(res.status, 401);
});

test('logout vindo de outra origem é recusado e a sessão continua', async () => {
  const agent = request.agent(app);
  await logar(agent, 'ana.teste');

  const res = await agent.post('/logout').set('Origin', 'http://evil.example');
  const me = await agent.get('/me').set('Accept', 'application/json');

  assert.equal(res.status, 403);
  assert.equal(me.status, 200);
});

test('logout sem estar logado não quebra', async () => {
  const res = await request(app).post('/logout').set('Origin', envBase.PUBLIC_URL);

  assert.equal(res.status, 303);
});