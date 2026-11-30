export const SEGREDO_TESTE = 'segredo-teste-com-mais-de-32-caracteres';

export const envBase = Object.freeze({
    NODE_ENV: 'test',
    PUBLIC_URL: 'http://localhost:3000',
    CSRF_SECRET: SEGREDO_TESTE,
    JWT_ACTIVE_KID: 'kid-de-teste',
});