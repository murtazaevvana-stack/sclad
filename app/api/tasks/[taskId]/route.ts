import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { tasksCacheTag } from "@/lib/cached-data";
import { parseTaskInput } from "@/lib/tasks";

type Context = { params: Promise<{ taskId: string }> };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function getOwnerId() {
  const { data } = await auth.getSession();
  return data?.user?.id ?? null;
}

export async function PATCH(request: Request, { params }: Context) {
  const ownerId = await getOwnerId();
  if (!ownerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { taskId } = await params;
  if (!uuidPattern.test(taskId)) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });
  const parsed = parseTaskInput(await request.json().catch(() => null), true);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const result = await prisma.userTask.updateMany({ where: { id: taskId, ownerId }, data: parsed.data });
  if (!result.count) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });
  const task = await prisma.userTask.findFirst({ where: { id: taskId, ownerId } });
  revalidateTag(tasksCacheTag(ownerId), { expire: 0 });
  return NextResponse.json(task);
}

export async function DELETE(_request: Request, { params }: Context) {
  const ownerId = await getOwnerId();
  if (!ownerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { taskId } = await params;
  if (!uuidPattern.test(taskId)) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });
  const result = await prisma.userTask.deleteMany({ where: { id: taskId, ownerId } });
  if (!result.count) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });
  revalidateTag(tasksCacheTag(ownerId), { expire: 0 });
  return new NextResponse(null, { status: 204 });
}
