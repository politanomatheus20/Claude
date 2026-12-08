"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import type { OmnisContent } from "@/lib/omnis";
import { checkAnthropicKey, OmnisResearchError, researchOmnisContent } from "@/lib/omnis-research";
import { openSecret, sealSecret } from "@/lib/secret-box";

export type KeyResult = { ok: true; hint: string } | { ok: false; message: string };

/** Cadastra (ou troca) a chave da API do Claude do usuário logado, depois de testar que ela funciona. */
export async function saveAnthropicKey(raw: string): Promise<KeyResult> {
  const user = await requireUser();
  const key = raw.trim();
  if (!/^sk-ant-[\w-]{20,}$/.test(key)) {
    return { ok: false, message: 'A chave da API do Claude começa com "sk-ant-". Copie a chave inteira do console da Anthropic.' };
  }
  try {
    await checkAnthropicKey(key);
  } catch (err) {
    return { ok: false, message: err instanceof OmnisResearchError ? err.message : "Não foi possível testar a chave agora." };
  }
  const hint = key.slice(-4);
  await db
    .update(users)
    .set({ anthropicKeyEnc: await sealSecret(key), anthropicKeyHint: hint })
    .where(eq(users.id, user.id));
  revalidatePath("/omnis");
  return { ok: true, hint };
}

export async function removeAnthropicKey() {
  const user = await requireUser();
  await db.update(users).set({ anthropicKeyEnc: null, anthropicKeyHint: null }).where(eq(users.id, user.id));
  revalidatePath("/omnis");
}

export type ResearchResult =
  | { ok: true; content: OmnisContent; sources: { title: string; url: string }[] }
  | { ok: false; message: string };

/**
 * Pesquisa a empresa na web — priorizando o que o usuário pediu em `focus` — e
 * escreve todo o conteúdo variável da proposta Omnis (usa a chave do próprio usuário).
 */
export async function researchOmnis(clientName: string, focus = "", userCount = 0): Promise<ResearchResult> {
  const user = await requireUser();
  const name = clientName.trim().slice(0, 120);
  if (!name) return { ok: false, message: "Informe o nome do cliente." };

  const row = await db.query.users.findFirst({ where: eq(users.id, user.id), columns: { anthropicKeyEnc: true } });
  const key = await openSecret(row?.anthropicKeyEnc);
  if (!key) return { ok: false, message: "Cadastre a sua chave da API do Claude para usar a pesquisa." };

  try {
    const { content, sources } = await researchOmnisContent(key, name, String(focus ?? "").trim().slice(0, 1500), Math.max(0, Math.min(1_000_000, Math.floor(Number(userCount) || 0))));
    return { ok: true, content, sources };
  } catch (err) {
    if (err instanceof OmnisResearchError) return { ok: false, message: err.message };
    console.error("researchOmnis", err);
    return { ok: false, message: "Não foi possível pesquisar agora. Tente de novo." };
  }
}
