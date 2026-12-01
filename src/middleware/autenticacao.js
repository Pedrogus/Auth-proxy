
export function exigirLogin({ tokens, sessao }) {
  return async (req, res, next) => {
    const resultado = await tokens.validar(sessao.ler(req));

    if (!resultado.ok) {
      if (req.accepts(['html', 'json']) === 'html') {
        return res.redirect(302, '/login');
      }
      return res.status(401).json({ erro: 'Não autenticado' });
    }

    req.usuario = resultado.usuario;
    next();
  };
}


export function exigirGrupo(...grupos) {
  return (req, res, next) => {
    if (!req.usuario || !grupos.includes(req.usuario.grupo)) {
      return res.status(403).json({ erro: 'Acesso negado' });
    }
    next();
  };
}