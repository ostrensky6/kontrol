import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

import { createAdminClientUntyped } from "./admin";

/**
 * Cliente de serviço (ignora RLS), só para o que o servidor grava ou lê em nome
 * do app depois de conferir a permissão. No mock E2E, o mesmo armazém das telas.
 */
export async function clienteServico(): Promise<SupabaseClient> {
  if (process.env.PLAYWRIGHT_MOCK_SUPABASE === "1") {
    const { createMockAdminClient } = await import("@/lib/testing/mock-supabase");
    return createMockAdminClient() as unknown as SupabaseClient;
  }
  return createAdminClientUntyped();
}
