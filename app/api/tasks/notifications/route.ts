import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";

async function getOwnerId() {
  const { data } = await auth.getSession();
  return data?.user?.id ?? null;
}

export async function GET() {
  const ownerId = await getOwnerId();
  if (!ownerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const notifications = await prisma.userTaskNotification.findMany({
    where: { ownerId, readAt: null },
    include: { task: { select: { id: true, title: true, status: true } } },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return NextResponse.json(notifications.map(({ createdAt, ...item }) => ({ ...item, createdAt: createdAt.toISOString() })));
}

export async function PATCH() {
  const ownerId = await getOwnerId();
  if (!ownerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await prisma.userTaskNotification.updateMany({ where: { ownerId, readAt: null }, data: { readAt: new Date() } });
  return NextResponse.json({ ok: true });
}
