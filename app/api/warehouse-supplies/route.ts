import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { getCachedWarehouseSupplies, warehouseSuppliesCacheTag } from "@/lib/cached-data";
import { parseWarehouseSupplyInput, serializeWarehouseSupply } from "@/lib/warehouse-supply";
import { prisma } from "@/lib/prisma";

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function GET() {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getCachedWarehouseSupplies());
}

export async function POST(request: Request) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseWarehouseSupplyInput(await request.formData());
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const item = await prisma.warehouseSupply.create({ data: parsed.data });
    revalidateTag(warehouseSuppliesCacheTag, { expire: 0 });
    return NextResponse.json(serializeWarehouseSupply(item), { status: 201 });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json({ error: "Такой код уже используется." }, { status: 409 });
    return NextResponse.json({ error: "Не удалось сохранить принадлежность." }, { status: 500 });
  }
}
