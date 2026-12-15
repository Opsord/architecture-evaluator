import type { LayerAnnotation } from "./types.ts";

const CONTROLLER_DECORATORS = new Set([
  "Controller",
  "RestController",
  "Resolver",
  "WebSocketGateway",
]);

const SERVICE_DECORATORS = new Set(["Injectable", "Service", "Provider"]);

const ENTITY_DECORATORS = new Set(["Entity", "Table", "Model"]);

const DOCUMENT_DECORATORS = new Set(["Schema", "Document"]);

const TEST_FILE_PATTERN = /(\.|-)((spec|test))\.(ts|tsx|js|jsx|mjs|cjs)$/i;

const NON_SERVICE_INJECTABLE_SUFFIXES = [
  "guard",
  "interceptor",
  "pipe",
  "filter",
  "middleware",
  "strategy",
];

const ODM_IMPORT_MARKERS = new Set([
  "mongoose",
  "@nestjs/mongoose",
  "mongodb",
  "@typegoose/typegoose",
]);

export function classifyLayer(
  relativeFilePath: string,
  unitName: string,
  decorators: string[],
  importedPackages: string[] = []
): LayerAnnotation {
  const normalizedPath = relativeFilePath.replace(/\\/g, "/").toLowerCase();
  const segments = normalizedPath.split("/");
  const fileName = segments[segments.length - 1] ?? "";
  const lowerName = unitName.toLowerCase();

  // 1. Tests first
  if (
    TEST_FILE_PATTERN.test(fileName) ||
    segments.includes("__tests__") ||
    segments.includes("test") ||
    segments.includes("tests")
  ) {
    return "TESTING";
  }

  // 2. Decorators (NestJS, TypeORM, Mongoose, Sequelize, etc.)
  for (const dec of decorators) {
    const clean = dec.replace(/^@/, "");
    if (CONTROLLER_DECORATORS.has(clean)) {
      return "CONTROLLER";
    }
    if (DOCUMENT_DECORATORS.has(clean)) {
      return "DOCUMENT";
    }
    if (ENTITY_DECORATORS.has(clean)) {
      return "ENTITY";
    }
  }

  // Check @Injectable: distinguish Repository, NestJS cross-cutting infra, and Service
  const hasInjectable = decorators.some((d) =>
    SERVICE_DECORATORS.has(d.replace(/^@/, ""))
  );
  if (hasInjectable) {
    if (
      lowerName.endsWith("repository") ||
      lowerName.endsWith("repo") ||
      lowerName.endsWith("dao") ||
      fileName.includes(".repository.") ||
      segments.includes("repositories") ||
      segments.includes("repository")
    ) {
      return "REPOSITORY";
    }
    if (NON_SERVICE_INJECTABLE_SUFFIXES.some((s) => lowerName.endsWith(s))) {
      return "OTHER";
    }
    return "SERVICE";
  }

  // 3. Naming & folder conventions (Express / Fastify / Clean / Hexagonal)
  if (
    fileName.includes(".controller.") ||
    fileName.includes(".route.") ||
    fileName.includes(".routes.") ||
    lowerName.endsWith("controller") ||
    lowerName.endsWith("router") ||
    segments.includes("controllers") ||
    segments.includes("controller") ||
    segments.includes("routes")
  ) {
    return "CONTROLLER";
  }

  if (
    fileName.includes(".repository.") ||
    fileName.includes(".repo.") ||
    fileName.includes(".dao.") ||
    lowerName.endsWith("repository") ||
    lowerName.endsWith("repo") ||
    lowerName.endsWith("dao") ||
    segments.includes("repositories") ||
    segments.includes("repository")
  ) {
    return "REPOSITORY";
  }

  if (
    fileName.includes(".service.") ||
    fileName.includes(".usecase.") ||
    fileName.includes(".use-case.") ||
    lowerName.endsWith("service") ||
    lowerName.endsWith("usecase") ||
    segments.includes("services") ||
    segments.includes("service") ||
    segments.includes("usecases") ||
    segments.includes("use-cases")
  ) {
    return "SERVICE";
  }

  // Classify schemas as DOCUMENT only when ODM imports (e.g. mongoose) are present
  const hasOdmImport = importedPackages.some((imp) =>
    ODM_IMPORT_MARKERS.has(imp) || imp.startsWith("mongoose/")
  );
  if (
    hasOdmImport &&
    (fileName.includes(".schema.") ||
      lowerName.endsWith("schema") ||
      segments.includes("schemas"))
  ) {
    return "DOCUMENT";
  }

  if (
    fileName.includes(".entity.") ||
    fileName.includes(".model.") ||
    lowerName.endsWith("entity") ||
    segments.includes("entities") ||
    segments.includes("entity") ||
    segments.includes("models")
  ) {
    return "ENTITY";
  }

  return "OTHER";
}
