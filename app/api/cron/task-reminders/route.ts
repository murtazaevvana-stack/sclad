import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getTaskLocalDay } from "@/lib/tasks";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Cron is not configured" }, { status: 503 });
  const authorization = request.headers.get("authorization") ?? "";
  if (authorization !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const now = new Date();
  const localDay = getTaskLocalDay(now);
  const created = await prisma.$transaction(async (tx) => {
    const tasks = await tx.userTask.findMany({
      where: {
        status: { not: "DONE" },
        OR: [
          { reminderAt: { lte: now } },
          { dueAt: { lte: now } },
        ],
      },
      select: { id: true, ownerId: true, reminderAt: true, dueAt: true },
    });
    const notifications = tasks.flatMap((task) => {
      const entries = [];
      if (task.reminderAt && task.reminderAt <= now) {
        entries.push({
          taskId: task.id,
          ownerId: task.ownerId,
          type: "REMINDER" as const,
          dedupeKey: `task-reminder:${task.id}`,
        });
      }
      if (task.dueAt && task.dueAt <= now) {
        entries.push({
          taskId: task.id,
          ownerId: task.ownerId,
          type: "OVERDUE" as const,
          dedupeKey: `task-overdue:${task.id}:${localDay}`,
        });
      }
      return entries;
    });
    if (!notifications.length) return 0;
    const result = await tx.userTaskNotification.createMany({ data: notifications, skipDuplicates: true });
    return result.count;
  }, { isolationLevel: "Serializable" });

  return NextResponse.json({ created });
}
