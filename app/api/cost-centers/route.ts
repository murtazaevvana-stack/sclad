import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { costCentersCacheTag, getCachedCostCenters } from "@/lib/cached-data";
import { parseCostCenterInput, serializeCostCenter } from "@/lib/cost-center";
import { prisma } from "@/lib/prisma";

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function GET() {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getCachedCostCenters());
}

export async function POST(request: Request) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseCostCenterInput(await request.formData());
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const center = await prisma.costCenter.create({ data: parsed.data });
    revalidateTag(costCentersCacheTag, { expire: 0 });
    return NextResponse.json(serializeCostCenter(center), { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Такой центр затрат уже существует" },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "Не удалось сохранить центр затрат" },
      { status: 500 },
    );
  }
}
