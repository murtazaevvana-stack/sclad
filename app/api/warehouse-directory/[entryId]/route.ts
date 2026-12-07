import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { warehouseDirectoryCacheTag } from "@/lib/cached-data";
import {
  parseWarehouseDirectoryInput,
  serializeWarehouseDirectoryEntry,
} from "@/lib/warehouse-directory";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ entryId: string }> };

async function isAuthorized() {
  const { data: session } = await auth.getSession();
  return Boolean(session?.user);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseWarehouseDirectoryInput(await request.formData());
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { entryId } = await params;
  try {
    const entry = await prisma.warehouseDirectoryEntry.update({
      where: { id: entryId },
      data: parsed.data,
    });
    revalidateTag(warehouseDirectoryCacheTag, { expire: 0 });
    return NextResponse.json(serializeWarehouseDirectoryEntry(entry));
  } catch (error) {
    if ((error as { code?: string }).code === "P2002")
      return NextResponse.json(
        { error: "Такой код склада уже есть в справочнике." },
        { status: 409 },
      );
    if ((error as { code?: string }).code === "P2025")
      return NextResponse.json({ error: "Склад не найден." }, { status: 404 });
    return NextResponse.json(
      { error: "Не удалось обновить склад." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized()))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { entryId } = await params;
  const removed = await prisma.warehouseDirectoryEntry.deleteMany({
    where: { id: entryId },
  });
  if (!removed.count)
    return NextResponse.json({ error: "Склад не найден." }, { status: 404 });
  revalidateTag(warehouseDirectoryCacheTag, { expire: 0 });
  return NextResponse.json({ ok: true });
}
