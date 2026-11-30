import { readdir, readFile } from 'node:fs/promises';
import { createPrivateKey, createPublicKey } from 'node:crypto';
import { join, extname, basename } from 'node:path';
import { FORMATO_KID } from '../config/index.js';

/**
 * Lê todas as chaves .key da pasta.
 * - ativa: a única que ASSINA tokens novos
 * - publicas: todas VALIDAM tokens (permite trocar a chave sem derrubar sessões)
 */
export async function carregarChaves(pasta, kidAtivo) {
  let arquivos;
  try {
    arquivos = await readdir(pasta);
  } catch (erro) {
    throw new Error(`Não foi possível ler a pasta de chaves em ${pasta} (${erro.code})`, { cause: erro });
  }

  const publicas = new Map();
  let ativa;

  for (const arquivo of arquivos) {
    if (extname(arquivo) !== '.key') continue;

    const kid = basename(arquivo, '.key');
    if (!FORMATO_KID.test(kid)) continue;

    const privateKey = createPrivateKey(await readFile(join(pasta, arquivo), 'utf8'));

    // P-256 aparece no Node com o nome técnico prime256v1
    if (privateKey.asymmetricKeyType !== 'ec' || privateKey.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
      throw new Error(`A chave ${kid} não é ES256 (P-256)`);
    }

    publicas.set(kid, createPublicKey(privateKey));
    if (kid === kidAtivo) {
      ativa = { kid, privateKey };
    }
  }

  if (!ativa) {
    throw new Error(`Chave ativa ${kidAtivo} não encontrada em ${pasta}`);
  }

  return { ativa, publicas };
}