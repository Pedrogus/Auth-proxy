import { SignJWT, jwtVerify } from 'jose';
import { randomUUID } from 'node:crypto';

const ALGORITMO = 'ES256';
export const AUDIENCIA = 'auth-proxy';

export function criarServicoToken({ chaves, issuer, duracao = '15m' }) {
  async function emitir(usuario, { metodo = 'local' } = {}) {
    return new SignJWT({
      name: usuario.nome,
      email: usuario.email,
      roles: [usuario.grupo],
      amr: [metodo],
    })
      .setProtectedHeader({ alg: ALGORITMO, kid: chaves.ativa.kid, typ: 'JWT' })
      .setSubject(usuario.email)
      .setIssuer(issuer)
      .setAudience(AUDIENCIA)
      .setIssuedAt()
      .setExpirationTime(duracao)
      .setJti(randomUUID())
      .sign(chaves.ativa.privateKey);
  }

  async function validar(token) {
    try {
      const { payload } = await jwtVerify(
        token,
        (cabecalho) => {
          const chave = chaves.publicas.get(cabecalho.kid);
          if (!chave) throw new Error('kid desconhecido');
          return chave;
        },
        {
          algorithms: [ALGORITMO], // nunca confiar no "alg" que vem no token
          issuer,
          audience: AUDIENCIA,
          typ: 'JWT',
          clockTolerance: 5, // segundos de folga pra relógios levemente diferentes
        },
      );

      return {
        ok: true,
        usuario: { nome: payload.name, email: payload.sub, grupo: payload.roles?.[0] },
      };
    } catch (erro) {
      return { ok: false, motivo: erro.code ?? 'invalido' };
    }
  }

  return { emitir, validar };
}