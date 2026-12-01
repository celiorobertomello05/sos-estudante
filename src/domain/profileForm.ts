/**
 * Validação dos dados de perfil usada no cadastro, em "Completar cadastro"
 * e em "Dados pessoais". Função pura: as telas escolhem quais campos validar
 * e exibem as mensagens retornadas.
 */
import { isValidCep, isValidCnpj, isValidCpf, isValidPhone, isValidRg, parseBirthDate } from "../utils/validation";

export type ProfileFormField = "fullName" | "document" | "rg" | "birthDate" | "phone" | "postalCode" | "address";

export type ProfileFormValues = Partial<Record<ProfileFormField, string>>;

export interface ProfileFormOptions {
  /** Campos que devem ser validados nesta etapa. */
  fields: readonly ProfileFormField[];
  /** Doador pessoa jurídica: razão social e CNPJ, sem RG. */
  isCompany?: boolean;
  /** CEP só é conferido quando preenchido. */
  optionalPostalCode?: boolean;
}

export type ProfileFormErrors = Partial<Record<ProfileFormField, string>>;

function fieldIssue(field: ProfileFormField, value: string, options: ProfileFormOptions): string | null {
  const isCompany = Boolean(options.isCompany);
  switch (field) {
    case "fullName":
      if (value.trim().split(/\s+/).length >= 2) return null;
      return isCompany ? "Informe a razão social." : "Informe nome e sobrenome.";
    case "document":
      if (isCompany ? isValidCnpj(value) : isValidCpf(value)) return null;
      return isCompany ? "CNPJ inválido." : "CPF inválido.";
    case "rg":
      return isCompany || isValidRg(value) ? null : "Informe o número do RG.";
    case "birthDate":
      return parseBirthDate(value) ? null : "Data inválida. Use DD/MM/AAAA.";
    case "phone":
      return isValidPhone(value) ? null : "Telefone inválido.";
    case "postalCode":
      if (options.optionalPostalCode && !value) return null;
      return isValidCep(value) ? null : "CEP inválido.";
    case "address":
      return value.trim().length >= 5 ? null : "Informe o endereço.";
  }
}

/** Retorna as mensagens de erro por campo; objeto vazio quando tudo é válido. */
export function validateProfileForm(values: ProfileFormValues, options: ProfileFormOptions): ProfileFormErrors {
  const errors: ProfileFormErrors = {};
  for (const field of options.fields) {
    const issue = fieldIssue(field, values[field] ?? "", options);
    if (issue) errors[field] = issue;
  }
  return errors;
}
