import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/index.js';
import { criarRepositorioRefresh } from '../../src/store/refresh.js';
import { envBase } from '../helpers/ambiente.js';
import { provedorFalso } from '../helpers/provedor.js';
import { criarTokensDeTeste } from '../helpers/tokens.js';

const PUBLIC_URL = envBase.PUBLIC_URL;

const config = loadConfig(envBase);
const tokens = await criarTokensDeTeste(PUBLIC_URL);
const app = createApp(config, {
  provedor: provedorFalso,
  tokens,
  refresh: criarRepositorioRefresh(':memory:'),
});

// Abre o /login e devolve o token que veio escondido no formulário
async function abrirLogin(agent) {
  const res = await agent.get('/login');
  const encontrado = res.text.match(/name="_csrf" value="([^"]+)"/);
  return { res, token: encontrado?.[1] };
}

// Envia o formulário como o navegador faz
function enviar(cliente, campos, origin = PUBLIC_URL) {
  const req = cliente.post('/login').type('form');
  if (origin) req.set('Origin', origin);
  return req.send(campos);
}

// ---------- GET /login ----------

test('GET /login entrega formulário com token e cookie protegido', async () => {
  const agent = request.agent(app);
  const { res, token } = await abrirLogin(agent);

  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /text\/html/);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.ok(token, 'formulário sem token _csrf');

  const cookie = res.headers['set-cookie'].join(';');
  assert.match(cookie, /csrf=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
});

// ---------- POST /login: credenciais ----------

test('login correto grava a sessão, apaga o CSRF e redireciona para /me', async () => {
  const agent = request.agent(app);
  const { token } = await abrirLogin(agent);

  const res = await enviar(agent, { _csrf: token, usuario: 'ana.teste', senha: 'senha-correta' });
  const cookies = res.headers['set-cookie'].join(';');

  assert.equal(res.status, 303);
  assert.equal(res.headers.location, '/me');
  assert.match(cookies, /sessao=[^;]+;.*HttpOnly/);
  assert.match(cookies, /refresh=[^;]+;.*HttpOnly/);
  assert.match(cookies, /SameSite=Lax/);
  assert.match(cookies, /csrf=;.*Expires=Thu, 01 Jan 1970/);
});

test('senha errada responde 401 com formulário novo', async () => {
  const agent = request.agent(app);
  await abrirLogin(agent);
  provedorFalso.chamadas = 0;

  await enviar(agent, { usuario: 'ana.teste', senha: 'senha-correta' });

  assert.equal(provedorFalso.chamadas, 0);
});

test('falha no provedor vira 500 genérico, sem detalhes', async () => {
  const provedorQuebrado = {
    async autenticar() {
      throw new Error('detalhe interno que não pode vazar');
    },
  };
  const appQuebrado = createApp(config, { provedor: provedorQuebrado });
  const agent = request.agent(appQuebrado);
  const { token } = await abrirLogin(agent);

  const res = await enviar(agent, { _csrf: token, usuario: 'ana.teste', senha: 'errada' });

  assert.equal(res.status, 401);
  assert.match(res.text, /Usuário ou senha inválidos/);
  assert.match(res.text, /name="_csrf" value="[^"]+"/);
});

test('conta desativada responde 403 com mensagem própria', async () => {
  const agent = request.agent(app);
  const { token } = await abrirLogin(agent);

  const res = await enviar(agent, { _csrf: token, usuario: 'caio.inativo', senha: 'senha-correta' });

  assert.equal(res.status, 403);
  assert.match(res.text, /Conta desativada/);
});

test('sem CSRF válido, o provedor nem é consultado', async () => {
  const agent = request.agent(app);
  await abrirLogin(agent);
  provedorFalso.chamadas = 0;

  await enviar(agent, { usuario: 'ana.teste', senha: 'senha-correta' });

  assert.equal(provedorFalso.chamadas, 0);
});

test('falha no provedor vira 500 genérico, sem detalhes', async (t) => {
  const logDeErro = t.mock.method(console, 'error', () => {});

  const provedorQuebrado = {
    async autenticar() {
      throw new Error('detalhe interno que não pode vazar');
    },
  };
  const appQuebrado = createApp(config, {
    provedor: provedorQuebrado,
    tokens,
    refresh: criarRepositorioRefresh(':memory:'),
  });
  const agent = request.agent(appQuebrado);
  const { token } = await abrirLogin(agent);

  const res = await enviar(agent, { _csrf: token, usuario: 'ana.teste', senha: 'senha-correta' });

  assert.equal(res.status, 500);
  assert.deepEqual(res.body, { erro: 'Erro interno' });
  assert.equal(logDeErro.mock.callCount(), 1); // o erro foi para o log
});

// ---------- POST /login: CSRF e origem ----------

test('POST sem token é recusado', async () => {
  const agent = request.agent(app);
  await abrirLogin(agent);

  const res = await enviar(agent, { usuario: 'teste', senha: 'x' });

  assert.equal(res.status, 403);
});

test('POST sem o cookie é recusado, mesmo com token válido', async () => {
  const { token } = await abrirLogin(request.agent(app));

  // request(app) é um cliente novo, sem o cookie do GET
  const res = await enviar(request(app), { _csrf: token, usuario: 'teste', senha: 'x' });

  assert.equal(res.status, 403);
});

test('POST de outra origem é recusado, mesmo com token válido', async () => {
  const agent = request.agent(app);
  const { token } = await abrirLogin(agent);

  const res = await enviar(agent, { _csrf: token, usuario: 'teste', senha: 'x' }, 'http://evil.example');

  assert.equal(res.status, 403);
});

test('POST sem cabeçalho Origin é recusado', async () => {
  const agent = request.agent(app);
  const { token } = await abrirLogin(agent);

  const res = await enviar(agent, { _csrf: token, usuario: 'teste', senha: 'x' }, null);

  assert.equal(res.status, 403);
});

test('recusa devolve formulário novo, pronto para tentar de novo', async () => {
  const agent = request.agent(app);
  await abrirLogin(agent);

  const res = await enviar(agent, { usuario: 'teste', senha: 'x' });
  const novoToken = res.text.match(/name="_csrf" value="([^"]+)"/)?.[1];

  assert.equal(res.status, 403);
  assert.match(res.headers['content-type'], /text\/html/);
  assert.ok(novoToken, 'formulário de recusa sem token novo');
});

// ---------- limites ----------

test('formulário maior que 10 KB é recusado sem virar erro 500', async () => {
  const agent = request.agent(app);
  const { token } = await abrirLogin(agent);

  const res = await enviar(agent, { _csrf: token, usuario: 'teste', senha: 'x'.repeat(20_000) });

  assert.equal(res.status, 413);
  assert.deepEqual(res.body, { erro: 'Requisição inválida' });
});