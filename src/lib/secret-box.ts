import "server-only";
import { databaseTokenFromEnv } from "./env";

/**
 * Criptografia de segredos guardados no banco (ex.: chave da API do Claude de
 * cada usuário). AES-256-GCM com chave derivada (HKDF-SHA256) do mesmo segredo
 * do servidor que assina a sessão: SESSION_SECRET, ou o token do banco Turso,
 * ou a chave de desenvolvimento. Sem esse segredo o valor no banco é inútil.
 *
 * Se o segredo do servidor mudar, a chave antiga não abre mais: `openSecret`
 * devolve null e o usuário cadastra de novo.
 */

let keyPromise: Promise<CryptoKey> | null = null;

function material(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  const token = databaseTokenFromEnv();
  if (token) return token;
  if (process.env.NODE_ENV !== "production") return s || "dev-only-secret-change-me-dev-only-secret";
  throw new Error("SESSION_SECRET ausente e banco Turso não conectado.");
}

function key() {
  if (!keyPromise) {
    keyPromise = (async () => {
      const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(material()), "HKDF", false, ["deriveKey"]);
      return crypto.subtle.deriveKey(
        { name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("datagroup-metas"), info: new TextEncoder().encode("secret-box-v1") },
        base,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
    })();
    keyPromise.catch(() => {
      keyPromise = null;
    });
  }
  return keyPromise;
}

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const unb64 = (s: string) => new Uint8Array(Buffer.from(s, "base64url"));

/** Texto → "v1.<iv>.<cifra>" */
export async function sealSecret(plain: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(plain));
  return `v1.${b64(iv)}.${b64(new Uint8Array(data))}`;
}

/** "v1.<iv>.<cifra>" → texto; null se inválido ou se o segredo do servidor mudou. */
export async function openSecret(sealed: string | null | undefined) {
  if (!sealed) return null;
  const [v, iv, data] = sealed.split(".");
  if (v !== "v1" || !iv || !data) return null;
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await key(), unb64(data));
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}
