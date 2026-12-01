import { envBase } from './ambiente.js';

// Faz o login completo como o navegador: GET (pega o token) + POST
export async function logar(agent, usuario, senha = 'senha-correta') {
  const pagina = await agent.get('/login');
  const token = pagina.text.match(/name="_csrf" value="([^"]+)"/)[1];

  return agent
    .post('/login')
    .type('form')
    .set('Origin', envBase.PUBLIC_URL)
    .send({ _csrf: token, usuario, senha });
}