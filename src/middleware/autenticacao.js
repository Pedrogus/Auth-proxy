
export function exigirLogin({ tokens, sessao, refresh }) {
  return async (req, res, next) => {
    let resultado = await tokens.validar(sessao.lerJwt(req));

    // JWT inválido ou vencido: tenta renovar com o refresh
    if (!resultado.ok) {
      const girado = refresh.girar(sessao.lerRefresh(req));

      if (girado.ok) {
        const jwt = await tokens.emitir(girado.usuario, { metodo: girado.metodo });
        sessao.gravar(res, jwt, girado.token);
        resultado = { ok: true, usuario: girado.usuario };
      } else if (girado.motivo !== 'ausente') {
        // tinha refresh, mas não serve mais: limpa os cookies velhos
        sessao.limpar(res);
      }
    }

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