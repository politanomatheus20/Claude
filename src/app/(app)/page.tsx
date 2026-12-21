import { redirect } from "next/navigation";

/** Sem painel: a página inicial é a lista de clientes. */
export default function HomePage() {
  redirect("/clientes");
}
