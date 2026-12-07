export type SapApproverInput = {
  employeeName: string;
  sapAccount: string;
  approvalScope: string | null;
};

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

export function parseSapApproverInput(form: FormData) {
  const employeeName = text(form, "employeeName");
  const sapAccount = text(form, "sapAccount");
  const approvalScope = text(form, "approvalScope") || null;

  if (!employeeName || !sapAccount) {
    return {
      ok: false as const,
      error: "Укажите имя сотрудника и SAP-аккаунт.",
    };
  }
  if (
    employeeName.length > 180 ||
    sapAccount.length > 120 ||
    (approvalScope?.length ?? 0) > 240
  ) {
    return {
      ok: false as const,
      error: "Проверьте длину введённых данных.",
    };
  }

  return {
    ok: true as const,
    data: { employeeName, sapAccount, approvalScope } satisfies SapApproverInput,
  };
}

export function serializeSapApprover<T extends SapApproverInput & { id: string; updatedAt: Date }>(
  approver: T,
) {
  return { ...approver, updatedAt: approver.updatedAt.toISOString() };
}
