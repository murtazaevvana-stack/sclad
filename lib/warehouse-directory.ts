export type WarehouseDirectoryInput = {
  code: string;
  name: string;
  supervisorName: string | null;
  supervisorEmail: string | null;
  responsibleName: string | null;
  responsibleEmail: string | null;
};

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function emailOrNull(value: string) {
  return value ? value.toLowerCase() : null;
}

export function parseWarehouseDirectoryInput(form: FormData) {
  const code = text(form, "code").toUpperCase();
  const name = text(form, "name");
  const supervisorName = text(form, "supervisorName") || null;
  const supervisorEmail = emailOrNull(text(form, "supervisorEmail"));
  const responsibleName = text(form, "responsibleName") || null;
  const responsibleEmail = emailOrNull(text(form, "responsibleEmail"));

  if (!code || !name) {
    return {
      ok: false as const,
      error: "Укажите код и название склада.",
    };
  }

  if (
    code.length > 40 ||
    name.length > 180 ||
    (supervisorName?.length ?? 0) > 160 ||
    (responsibleName?.length ?? 0) > 160 ||
    (supervisorEmail?.length ?? 0) > 254 ||
    (responsibleEmail?.length ?? 0) > 254
  ) {
    return {
      ok: false as const,
      error: "Проверьте длину введённых данных.",
    };
  }

  const emails = [supervisorEmail, responsibleEmail].filter(
    (email): email is string => email !== null,
  );
  if (emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return {
      ok: false as const,
      error: "Проверьте формат email.",
    };
  }

  return {
    ok: true as const,
    data: {
      code,
      name,
      supervisorName,
      supervisorEmail,
      responsibleName,
      responsibleEmail,
    } satisfies WarehouseDirectoryInput,
  };
}

export function serializeWarehouseDirectoryEntry<
  T extends WarehouseDirectoryInput & { id: string; updatedAt: Date },
>(entry: T) {
  return { ...entry, updatedAt: entry.updatedAt.toISOString() };
}
