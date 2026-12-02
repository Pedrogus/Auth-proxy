import express, { Router  } from "express";
import { origemValida } from '../security/csrf.js';
import { paginaLogin } from '../views/login.js';

const MENSAGENS = { csrf: 'Sua sessão de login expirou. Tente novamente.',
  credenciais_invalidas: 'Usuário ou senha inválidos.',
  conta_desativada: 'Conta desativada. Procure a TI.'
};

const STATUS = {
  credenciais_invalidas: 401,
  conta_desativada: 403,
};

export function loginRouter({ csrf, publicUrl, provedor, tokens, sessao, refresh }) {
  const router = Router();

  // limite baixo: o formulário tem 3 campos curtos
  const lerFormulario = express.urlencoded({ extended: false, limit: '10kb' });

  function enviarPagina(res, status, erro) {
    const csrfToken = csrf.emitir(res);
    res.set('Cache-Control', 'no-store');
    res.status(status).type('html').send(paginaLogin({ csrfToken, erro }));
  }

  router.get('/login', (_req, res) => {
    enviarPagina(res, 200);
  });

  router.post('/login', lerFormulario, async (req, res) => {

    if (!origemValida(req, publicUrl) || !csrf.validar(req)) {
      return enviarPagina(res, 403, MENSAGENS.csrf);
    }

    const resultado = await provedor.autenticar(req.body.usuario, req.body.senha);

    if (!resultado.ok) {
      return enviarPagina(res, STATUS[resultado.motivo] ?? 401, MENSAGENS[resultado.motivo]);
    }
  csrf.limpar(res);
    const jwt = await tokens.emitir(resultado.usuario, { metodo: 'local' });
    sessao.gravar(res, jwt, refresh.criar(resultado.usuario, 'local'));

    // 303: depois de um POST, o navegador faz GET no destino.
    // Assim, apertar F5 não reenvia o formulário com a senha.
    res.redirect(303, '/me')
  });

  return router;
}