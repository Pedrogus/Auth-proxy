export const provedorFalso = {
  chamadas: 0,
  async autenticar(login, senha) {
    this.chamadas += 1;
    if (senha !== 'senha-correta') return { ok: false, motivo: 'credenciais_invalidas' };

    const usuarios = {
      'ana.teste': { nome: 'Ana Teste', email: 'ana.teste', grupo: 'User' },
      'bia.admin': { nome: 'Bia Admin', email: 'bia.admin', grupo: 'Admin' },
    };
    if (usuarios[login]) return { ok: true, usuario: usuarios[login] };
    if (login === 'caio.inativo') return { ok: false, motivo: 'conta_desativada' };
    return { ok: false, motivo: 'credenciais_invalidas' };
  },
};