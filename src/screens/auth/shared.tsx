import type { UserRole } from "../../domain/models";

export const CONFIGURATION_ERROR =
  "O Supabase não está configurado e o modo demonstração está desativado. Configure as variáveis públicas do Supabase ou habilite explicitamente a demonstração.";

/** Perfis oferecidos no cadastro. O admin não aparece: é promovido manualmente no banco. */
export const roles: Exclude<UserRole, "admin">[] = ["student", "donor", "collector"];
