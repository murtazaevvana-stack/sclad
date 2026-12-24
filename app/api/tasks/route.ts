import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { getCachedTasks, tasksCacheTag } from "@/lib/cached-data";
import { parseTaskInput } from "@/lib/tasks";

async function getOwnerId() {
  const { data } = await auth.getSession();
  return data?.user?.id ?? null;
}

function serializeTask(task: {
  id: string; title: string; description: string | null; priority: string;
  status: string; dueAt: Date | null; reminderAt: Date | null;
  createdAt: Date; updatedAt: Date;
}) {
  return { ...task, dueAt: task.dueAt?.toISOString() ?? null, reminderAt: task.reminderAt?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(), updatedAt: task.updatedAt.toISOString() };
}

export async function GET() {
  const ownerId = await getOwnerId();
  if (!ownerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getCachedTasks(ownerId));
}

export async function POST(request: Request) {
  const ownerId = await getOwnerId();
  if (!ownerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseTaskInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const task = await prisma.userTask.create({
    data: {
      ownerId,
      title: parsed.data.title ?? "",
      description: parsed.data.description ?? null,
      priority: parsed.data.priority ?? "NORMAL",
      dueAt: parsed.data.dueAt ?? null,
      reminderAt: parsed.data.reminderAt ?? null,
    },
  });
  revalidateTag(tasksCacheTag(ownerId), { expire: 0 });
  return NextResponse.json(serializeTask(task), { status: 201 });
}
