import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { sapApproversCacheTag } from "@/lib/cached-data";
import { parseSapApproverInput, serializeSapApprover } from "@/lib/sap-approver";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ approverId: string }> };

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseSapApproverInput(await request.formData());
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { approverId } = await params;
  try {
    const approver = await prisma.sapApprover.update({
      where: { id: approverId },
      data: parsed.data,
    });
    revalidateTag(sapApproversCacheTag, { expire: 0 });
    return NextResponse.json(serializeSapApprover(approver));
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Такой SAP-аккаунт уже есть в справочнике." },
        { status: 409 },
      );
    if ((error as { code?: string }).code === "P2025")
      return NextResponse.json({ error: "Запись не найдена." }, { status: 404 });
    return NextResponse.json(
      { error: "Не удалось обновить запись." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { approverId } = await params;
  const removed = await prisma.sapApprover.deleteMany({
    where: { id: approverId },
  });
  if (!removed.count)
    return NextResponse.json({ error: "Запись не найдена." }, { status: 404 });
  revalidateTag(sapApproversCacheTag, { expire: 0 });
  return NextResponse.json({ ok: true });
}
