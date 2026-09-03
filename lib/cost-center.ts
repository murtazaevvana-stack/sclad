export type CostCenterInput = {
  code: string;
  objectName: string;
  employees: string | null;
};

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

export function parseCostCenterInput(form: FormData) {
  const code = text(form, "code").toUpperCase();
  const objectName = text(form, "objectName");
  const employees = text(form, "employees") || null;
  if (!code || !objectName)
    return {
      ok: false as const,
      error: "Заполните код центра затрат и объект / отдел",
    };
  if (code.length > 40 || objectName.length > 180)
    return { ok: false as const, error: "Проверьте длину введённых данных" };
  return {
    ok: true as const,
    data: { code, objectName, employees } satisfies CostCenterInput,
  };
}

export function serializeCostCenter(center: {
  id: string;
  code: string;
  objectName: string;
  employees: string | null;
  updatedAt: Date;
}) {
  return { ...center, updatedAt: center.updatedAt.toISOString() };
}
