const DURACAO_MS = 15 * 60 * 1000; // igual à validade do JWT

export function criarCookieSessao({ secure }) {
  const nome = secure ? '__Host-sessao' : 'sessao';
  const opcoes = { httpOnly: true, secure, sameSite: 'lax', path: '/' };

  return {
    nome,
    gravar(res, token) {
      res.cookie(nome, token, { ...opcoes, maxAge: DURACAO_MS });
    },
    ler(req) {
      return req.cookies?.[nome];
    },
    limpar(res) {
      res.clearCookie(nome, opcoes);
    },
  };
}