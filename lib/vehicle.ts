import "server-only";
import { FuelType, VehiclePartCategory } from "@/lib/generated/prisma/enums";
import { serializeVehiclePart } from "@/lib/vehicle-part";

const fuelTypes = new Set<string>(Object.values(FuelType));

function optionalText(value: unknown) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized || null;
}

export function parseVehicleInput(value: unknown) {
  if (!value || typeof value !== "object")
    return { ok: false as const, error: "Некорректные данные" };
  const body = value as Record<string, unknown>;
  const model = optionalText(body.model);
  const plateNumber = optionalText(body.plateNumber)?.toUpperCase() ?? null;
  const vinOrChassis = optionalText(body.vinOrChassis)?.toUpperCase() ?? null;
  const engine = optionalText(body.engine);
  const imageFile = optionalText(body.imageFile);
  const notes = optionalText(body.notes);
  const year = body.year === "" || body.year == null ? null : Number(body.year);
  const fuelType =
    typeof body.fuelType === "string" && fuelTypes.has(body.fuelType)
      ? (body.fuelType as FuelType)
      : null;

  if (!model) return { ok: false as const, error: "Укажите модель автомобиля" };
  if (
    year !== null &&
    (!Number.isInteger(year) ||
      year < 1900 ||
      year > new Date().getFullYear() + 1)
  ) {
    return { ok: false as const, error: "Проверьте год выпуска" };
  }
  const unsafeImageName =
    imageFile &&
    (imageFile.length > 180 ||
      !imageFile.toLowerCase().endsWith(".webp") ||
      imageFile.includes("/") ||
      imageFile.includes("\\") ||
      imageFile === ".webp");
  if (unsafeImageName) {
    return {
      ok: false as const,
      error:
        "Укажите только имя файла из public/vehicles, обязательно с расширением .webp",
    };
  }

  return {
    ok: true as const,
    data: {
      model,
      plateNumber,
      vinOrChassis,
      year,
      fuelType,
      engine,
      imageFile,
      notes,
    },
  };
}

export function serializeVehicle(vehicle: {
  id: string;
  model: string;
  plateNumber: string | null;
  vinOrChassis: string | null;
  year: number | null;
  fuelType: FuelType | null;
  engine: string | null;
  imageFile: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  parts: Array<{
    id: string;
    stockCode: string;
    category: VehiclePartCategory;
    descriptionRu: string;
    descriptionEn: string | null;
    imagePath: string | null;
    createdAt: Date;
    updatedAt: Date;
  }>;
}) {
  return {
    id: vehicle.id,
    model: vehicle.model,
    plateNumber: vehicle.plateNumber,
    vinOrChassis: vehicle.vinOrChassis,
    year: vehicle.year,
    fuelType: vehicle.fuelType,
    engine: vehicle.engine,
    imageFile: vehicle.imageFile,
    notes: vehicle.notes,
    createdAt: vehicle.createdAt.toISOString(),
    updatedAt: vehicle.updatedAt.toISOString(),
    parts: vehicle.parts.map(serializeVehiclePart),
  };
}
