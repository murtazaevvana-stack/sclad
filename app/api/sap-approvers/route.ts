import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { getCachedSapApprovers, sapApproversCacheTag } from "@/lib/cached-data";
import { parseSapApproverInput, serializeSapApprover } from "@/lib/sap-approver";
import { prisma } from "@/lib/prisma";

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function GET() {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getCachedSapApprovers());
}

export async function POST(request: Request) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseSapApproverInput(await request.formData());
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const approver = await prisma.sapApprover.create({ data: parsed.data });
    revalidateTag(sapApproversCacheTag, { expire: 0 });
    return NextResponse.json(serializeSapApprover(approver), { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Такой SAP-аккаунт уже есть в справочнике." },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "Не удалось сохранить SAP-согласующего." },
      { status: 500 },
    );
  }
}
