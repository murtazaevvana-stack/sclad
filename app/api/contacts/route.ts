import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { contactsCacheTag, getCachedContacts } from "@/lib/cached-data";
import { parseContactInput, serializeContact } from "@/lib/contact";
import { prisma } from "@/lib/prisma";

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function GET() {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getCachedContacts());
}

export async function POST(request: Request) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseContactInput(await request.formData());
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const contact = await prisma.contact.create({ data: parsed.data });
    revalidateTag(contactsCacheTag, { expire: 0 });
    return NextResponse.json(serializeContact(contact), { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Не удалось сохранить контакт" },
      { status: 500 },
    );
  }
}
