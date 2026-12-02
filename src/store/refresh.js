import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const OITO_HORAS = 8 * 60 * 60 * 1000;

// Requisições em paralelo podem usar o mesmo refresh quase ao mesmo tempo
// (várias abas, imagens de uma página). Dentro dessa janela, não é ataque.
const TOLERANCIA_MS = 10_000;

/**
 * Refresh tokens com rotação e detecção de reuso.
 * "familia" = todos os tokens que nasceram do mesmo login.
 * O parâmetro "agora" existe para os testes controlarem o relógio.
 */
export function criarRepositorioRefresh(caminho, { duracaoMs = OITO_HORAS, agora = () => Date.now() } = {}) {
  const db = new DatabaseSync(caminho);

  db.exec(`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      hash        TEXT PRIMARY KEY,
      familia     TEXT NOT NULL,
      usuario     TEXT NOT NULL,
      metodo      TEXT NOT NULL,
      expira_em   INTEGER NOT NULL,
      usado_em    INTEGER,
      revogado_em INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_refresh_familia ON refresh_tokens (familia);
  `);

  const sql = {
    inserir: db.prepare(
      'INSERT INTO refresh_tokens (hash, familia, usuario, metodo, expira_em) VALUES (?, ?, ?, ?, ?)',
    ),
    buscar: db.prepare('SELECT * FROM refresh_tokens WHERE hash = ?'),
    marcarUsado: db.prepare('UPDATE refresh_tokens SET usado_em = ? WHERE hash = ? AND usado_em IS NULL'),
    revogarFamilia: db.prepare(
      'UPDATE refresh_tokens SET revogado_em = ? WHERE familia = ? AND revogado_em IS NULL',
    ),
    limparVencidos: db.prepare('DELETE FROM refresh_tokens WHERE expira_em < ?'),
  };

  function novoToken(familia, usuario, metodo, expiraEm) {
    const token = randomBytes(32).toString('base64url');
    sql.inserir.run(hashDe(token), familia, JSON.stringify(usuario), metodo, expiraEm);
    return token;
  }

  function criar(usuario, metodo) {
    return novoToken(randomUUID(), usuario, metodo, agora() + duracaoMs);
  }

  function girar(token) {
    if (typeof token !== 'string' || !token) {
      return { ok: false, motivo: 'ausente' };
    }

    const linha = sql.buscar.get(hashDe(token));
    if (!linha) return { ok: false, motivo: 'desconhecido' };

    const momento = agora();
    if (linha.revogado_em !== null) return { ok: false, motivo: 'revogado' };
    if (linha.expira_em <= momento) return { ok: false, motivo: 'expirado' };

    if (linha.usado_em !== null && momento - linha.usado_em > TOLERANCIA_MS) {
      // Token já gasto aparecendo de novo: alguém copiou. Derruba o login inteiro.
      sql.revogarFamilia.run(momento, linha.familia);
      return { ok: false, motivo: 'reuso' };
    }

    sql.marcarUsado.run(momento, linha.hash);

    // O novo herda o vencimento da família: a sessão nunca passa de 8h desde o login
    const usuario = JSON.parse(linha.usuario);
    return {
      ok: true,
      usuario,
      metodo: linha.metodo,
      token: novoToken(linha.familia, usuario, linha.metodo, linha.expira_em),
    };
  }

  function revogar(token) {
    if (typeof token !== 'string' || !token) return;
    const linha = sql.buscar.get(hashDe(token));
    if (linha) sql.revogarFamilia.run(agora(), linha.familia);
  }

  function limparVencidos() {
    return Number(sql.limparVencidos.run(agora()).changes);
  }

  function fechar() {
    db.close();
  }

  return { criar, girar, revogar, limparVencidos, fechar };
}

// SHA-256 basta aqui: o token tem 256 bits aleatórios, impossível de adivinhar.
// O scrypt (lento) só é necessário para senhas escolhidas por pessoas.
function hashDe(token) {
  return createHash('sha256').update(token).digest('hex');
}