import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * A página do link não tem login: desde a 0132 só o servidor do app fala com
 * o banco por ela (service_role), e entrega ao navegador só o que o cliente vê.
 */
export async function clienteDoLinkPublico() {
  return process.env.PLAYWRIGHT_MOCK_SUPABASE === "1" ? createClient() : createAdminClient();
}
