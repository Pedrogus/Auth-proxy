const QUINZE_MINUTOS = 15 * 60 * 1000;
const OITO_HORAS = 8 * 60 * 60 * 1000;


export function criarCookieSessao({ secure }) {
  const prefixo = secure ? '__Host-' : '';
  const nomes = { sessao: `${prefixo}sessao`, refresh: `${prefixo}refresh` };
  const opcoes = { httpOnly: true, secure, sameSite: 'lax', path: '/' };
  
  return {
    nomes,
    gravar(res, jwt, refresh) {
      res.cookie(nomes.sessao, jwt, { ...opcoes, maxAge: QUINZE_MINUTOS });
      res.cookie(nomes.refresh, refresh, { ...opcoes, maxAge: OITO_HORAS });
    },
    lerJwt(req) {
      return req.cookies?.[nomes.sessao];
    },
    lerRefresh(req) {
      return req.cookies?.[nomes.refresh];
    },
    limpar(res) {
      res.clearCookie(nomes.sessao, opcoes);
      res.clearCookie(nomes.refresh, opcoes);
    },
  };
}
