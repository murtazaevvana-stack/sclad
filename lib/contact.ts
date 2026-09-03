export type ContactInput = {
  name: string;
  email: string;
  phone1Label: string | null;
  phone1: string | null;
  phone2Label: string | null;
  phone2: string | null;
  phone3Label: string | null;
  phone3: string | null;
};

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

export function parseContactInput(form: FormData) {
  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const phones = ([1, 2, 3] as const).map((slot) => ({
    label: text(form, `phone${slot}Label`) || null,
    number: text(form, `phone${slot}`) || null,
  }));

  if (!name || !email)
    return { ok: false as const, error: "Укажите владельца и email" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { ok: false as const, error: "Проверьте формат email" };
  if (name.length > 160 || email.length > 254)
    return { ok: false as const, error: "Проверьте длину введённых данных" };
  if (
    phones.some(
      (phone) =>
        (phone.label?.length ?? 0) > 60 || (phone.number?.length ?? 0) > 40,
    )
  )
    return {
      ok: false as const,
      error: "Название или номер телефона слишком длинные",
    };

  return {
    ok: true as const,
    data: {
      name,
      email,
      phone1Label: phones[0].number ? phones[0].label || "Телефон" : null,
      phone1: phones[0].number,
      phone2Label: phones[1].number ? phones[1].label || "Телефон" : null,
      phone2: phones[1].number,
      phone3Label: phones[2].number ? phones[2].label || "Телефон" : null,
      phone3: phones[2].number,
    } satisfies ContactInput,
  };
}

export function serializeContact(
  contact: ContactInput & { id: string; updatedAt: Date },
) {
  return { ...contact, updatedAt: contact.updatedAt.toISOString() };
}
