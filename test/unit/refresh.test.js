import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarRepositorioRefresh } from '../../src/store/refresh.js';

const USUARIO = { nome: 'Ana Teste', email: 'ana.teste', grupo: 'User' };
const OITO_HORAS = 8 * 60 * 60 * 1000;

function criarComRelogio() {
  const relogio = { agora: 1_000_000 };
  const repo = criarRepositorioRefresh(':memory:', { agora: () => relogio.agora });
  return { repo, relogio };
}

test('girar devolve o usuário, o método e um token novo', () => {
  const { repo } = criarComRelogio();
  const token = repo.criar(USUARIO, 'local');

  const r = repo.girar(token);

  assert.equal(r.ok, true);
  assert.deepEqual(r.usuario, USUARIO);
  assert.equal(r.metodo, 'local');
  assert.notEqual(r.token, token);
});

test('reuso logo em seguida é aceito (requisições em paralelo)', () => {
  const { repo, relogio } = criarComRelogio();
  const token = repo.criar(USUARIO, 'local');
  repo.girar(token);

  relogio.agora += 2_000;

  assert.equal(repo.girar(token).ok, true);
});

test('reuso depois da tolerância derruba a família inteira', () => {
  const { repo, relogio } = criarComRelogio();
  const antigo = repo.criar(USUARIO, 'local');
  const { token: novo } = repo.girar(antigo);

  relogio.agora += 60_000;

  assert.deepEqual(repo.girar(antigo), { ok: false, motivo: 'reuso' });
  assert.deepEqual(repo.girar(novo), { ok: false, motivo: 'revogado' });
});

test('sessão vence 8 horas depois do login, mesmo girando no meio', () => {
  const { repo, relogio } = criarComRelogio();
  let token = repo.criar(USUARIO, 'local');

  relogio.agora += OITO_HORAS - 1_000;
  token = repo.girar(token).token;
  relogio.agora += 2_000;

  assert.deepEqual(repo.girar(token), { ok: false, motivo: 'expirado' });
});

test('token desconhecido ou ausente é recusado', () => {
  const { repo } = criarComRelogio();

  assert.equal(repo.girar('nao-existe').motivo, 'desconhecido');
  assert.equal(repo.girar('').motivo, 'ausente');
  assert.equal(repo.girar(undefined).motivo, 'ausente');
});

test('revogar derruba a família, inclusive tokens já girados', () => {
  const { repo } = criarComRelogio();
  const { token: novo } = repo.girar(repo.criar(USUARIO, 'local'));

  repo.revogar(novo);

  assert.equal(repo.girar(novo).motivo, 'revogado');
});

test('limparVencidos remove só o que já venceu', () => {
  const { repo, relogio } = criarComRelogio();
  repo.criar(USUARIO, 'local');
  relogio.agora += OITO_HORAS + 1;
  const atual = repo.criar(USUARIO, 'local');

  assert.equal(repo.limparVencidos(), 1);
  assert.equal(repo.girar(atual).ok, true);
});