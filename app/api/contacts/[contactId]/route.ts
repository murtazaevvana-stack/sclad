import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { contactsCacheTag } from "@/lib/cached-data";
import { parseContactInput, serializeContact } from "@/lib/contact";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ contactId: string }> };

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseContactInput(await request.formData());
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { contactId } = await params;
  try {
    const contact = await prisma.contact.update({
      where: { id: contactId },
      data: parsed.data,
    });
    revalidateTag(contactsCacheTag, { expire: 0 });
    return NextResponse.json(serializeContact(contact));
  } catch {
    return NextResponse.json(
      { error: "Не удалось обновить контакт" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { contactId } = await params;
  const removed = await prisma.contact.deleteMany({ where: { id: contactId } });
  if (!removed.count)
    return NextResponse.json({ error: "Контакт не найден" }, { status: 404 });
  revalidateTag(contactsCacheTag, { expire: 0 });
  return NextResponse.json({ ok: true });
}
