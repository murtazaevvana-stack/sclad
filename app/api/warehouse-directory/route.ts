import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  getCachedWarehouseDirectory,
  warehouseDirectoryCacheTag,
} from "@/lib/cached-data";
import {
  parseWarehouseDirectoryInput,
  serializeWarehouseDirectoryEntry,
} from "@/lib/warehouse-directory";
import { prisma } from "@/lib/prisma";

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function GET() {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getCachedWarehouseDirectory());
}

export async function POST(request: Request) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseWarehouseDirectoryInput(await request.formData());
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const entry = await prisma.warehouseDirectoryEntry.create({
      data: parsed.data,
    });
    revalidateTag(warehouseDirectoryCacheTag, { expire: 0 });
    return NextResponse.json(serializeWarehouseDirectoryEntry(entry), {
      status: 201,
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Такой код склада уже есть в справочнике." },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "Не удалось сохранить склад." },
      { status: 500 },
    );
  }
}
