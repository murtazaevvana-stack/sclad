import { get } from "@vercel/blob";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { getCachedCatalogImagePaths } from "@/lib/cached-data";

type RouteContext = { params: Promise<{ materialId: string }> };
const browserCache = "private, max-age=2592000, immutable";

export async function GET(request: Request, { params }: RouteContext) {
  const { data: session } = await auth.getSession();
  if (!session?.user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { materialId } = await params;
  const materials = await getCachedCatalogImagePaths();
  const material = materials[materialId];
  const requestedSlot = Number(
    new URL(request.url).searchParams.get("slot") ?? "1",
  );
  const slot = requestedSlot === 2 || requestedSlot === 3 ? requestedSlot : 1;
  const imagePath =
    slot === 2
      ? material?.imagePath2
      : slot === 3
        ? material?.imagePath3
        : material?.imagePath;
  if (!imagePath)
    return NextResponse.json({ error: "Фото не найдено" }, { status: 404 });
  const result = await get(imagePath, {
    access: "private",
    ifNoneMatch: request.headers.get("if-none-match") ?? undefined,
  });
  if (!result)
    return NextResponse.json({ error: "Фото не найдено" }, { status: 404 });
  if (result.statusCode === 304)
    return new NextResponse(null, {
      status: 304,
      headers: { ETag: result.blob.etag, "Cache-Control": browserCache },
    });
  if (result.statusCode !== 200 || !result.stream)
    return NextResponse.json({ error: "Фото не найдено" }, { status: 404 });
  return new NextResponse(result.stream, {
    headers: {
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": browserCache,
      ETag: result.blob.etag,
    },
  });
}
