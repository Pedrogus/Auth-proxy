import { Router } from 'express';
import { exigirLogin, exigirGrupo } from '../middleware/autenticacao.js';

export function sessaoRouter({ tokens, sessao, refresh }) {
  const router = Router();
  const logado = exigirLogin({ tokens, sessao, refresh });

  // Quem sou eu? Útil pro front e pros testes.
  router.get('/me', logado, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(req.usuario);
  });

  // Exemplo de rota só para Admin. No Épico 4, as rotas reais vêm do proxy.
  router.get('/admin', logado, exigirGrupo('Admin'), (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ status: 'ok', area: 'admin' });
  });

  return router;
}