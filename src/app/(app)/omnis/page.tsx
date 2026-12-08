import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { OmnisSection } from "./omnis-section";

export const metadata: Metadata = { title: "Omnis" };
/** A pesquisa com IA (web + redação) pode levar alguns minutos. */
export const maxDuration = 300;

export default async function OmnisPage() {
  const user = await requireUser();
  const row = await db.query.users.findFirst({ where: eq(users.id, user.id), columns: { anthropicKeyHint: true } });

  return (
    <>
      <PageHeader
        eyebrow="Proposta"
        title="Omnis"
        description="Preencha os usuários de cada faixa (a conta sai direto) e o nome do cliente. Com a sua chave da API do Claude, a IA pesquisa a empresa e escreve os casos de uso da proposta."
      />
      <OmnisSection keyHint={row?.anthropicKeyHint ?? null} />
    </>
  );
}
