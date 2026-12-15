import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { extractProject } from "../src/cli.ts";

function createTempProject(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "archev-ts-test-"));
  for (const [relPath, content] of Object.entries(files)) {
    const full = path.join(dir, relPath);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content, "utf-8");
  }
  return dir;
}

describe("ts-extractor", () => {
  it("extracts NestJS classes, decorators, DI fields, dependencies, and layers", () => {
    const dir = createTempProject({
      "package.json": JSON.stringify({
        name: "nest-demo",
        version: "1.0.0",
        dependencies: { "@nestjs/common": "^10.0.0" },
      }),
      "tsconfig.json": JSON.stringify({
        compilerOptions: { baseUrl: ".", paths: { "@/*": ["src/*"] } },
      }),
      "src/users/user.entity.ts": `
        import { Entity } from 'typeorm';
        @Entity()
        export class UserEntity {
          id!: string;
          name!: string;
        }
      `,
      "src/users/users.service.ts": `
        import { Injectable } from '@nestjs/common';
        import { UserEntity } from '@/users/user.entity';

        @Injectable()
        export class UsersService {
          constructor(private readonly repo: any) {}

          findOne(id: string): UserEntity | null {
            if (!id) {
              return null;
            }
            return this.lookup(id);
          }

          private lookup(id: string): UserEntity | null {
            return this.repo.find(id);
          }
        }
      `,
      "src/users/users.controller.ts": `
        import { Controller } from '@nestjs/common';
        import { UsersService } from './users.service';

        @Controller('users')
        export class UsersController {
          constructor(private readonly usersService: UsersService) {}

          getUser(id: string) {
            return this.usersService.findOne(id);
          }
        }
      `,
    });

    try {
      const result = extractProject(dir);
      assert.equal(result.language, "TYPESCRIPT");
      assert.equal(result.packageJson?.name, "nest-demo");
      assert.equal(result.files.length, 3);

      const serviceFile = result.files.find((f) => f.fileName === "users.service.ts");
      assert.ok(serviceFile);
      const serviceCls = serviceFile.classes[0];
      assert.equal(serviceCls.layerAnnotation, "SERVICE");
      assert.deepEqual(serviceCls.annotations, ["Injectable"]);
      assert.equal(serviceCls.classVariables.length, 1);
      assert.equal(serviceCls.classVariables[0].name, "repo");
      assert.ok(serviceCls.classDependencies.includes("src/users/user.entity.ts#UserEntity"));
      assert.ok(serviceCls.dependentClasses.includes("src/users/users.controller.ts#UsersController"));

      const findOne = serviceCls.methods.find((m) => m.name === "findOne");
      assert.ok(findOne);
      assert.equal(findOne.statementsInfo.numberOfControlStatements, 1);
      assert.ok(findOne.invokedMethods.includes("lookup"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("extracts Express functional modules as MODULE and resolves barrel index.ts", () => {
    const dir = createTempProject({
      "package.json": JSON.stringify({ name: "express-demo", dependencies: { express: "^4.19.0" } }),
      "src/services/index.ts": `export * from './auth.service';`,
      "src/services/auth.service.ts": `
        export function verifyToken(token: string): boolean {
          return Boolean(token && token.length > 10);
        }
      `,
      "src/routes/auth.routes.ts": `
        import { verifyToken } from '../services';
        export const handleAuth = (token: string) => {
          if (!verifyToken(token)) {
            return 401;
          }
          return 200;
        };
      `,
    });

    try {
      const result = extractProject(dir);
      const routeFile = result.files.find((f) => f.fileName === "auth.routes.ts");
      assert.ok(routeFile);
      assert.equal(routeFile.classes[0].javaFileType, "MODULE");
      assert.equal(routeFile.classes[0].layerAnnotation, "CONTROLLER");
      assert.ok(routeFile.classes[0].classDependencies.length > 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("excludes pure JSX conditional render operators from McCabe complexity", () => {
    const dir = createTempProject({
      "package.json": JSON.stringify({ name: "react-demo", dependencies: { react: "^19.0.0" } }),
      "tsconfig.json": JSON.stringify({ compilerOptions: { jsx: "react-jsx" } }),
      "src/components/Banner.tsx": `
        import React from 'react';
        export function Banner({ loading, error }: { loading: boolean; error?: string }) {
          if (error) {
            return <div>{error}</div>;
          }
          return (
            <div>
              {loading && <span>Loading...</span>}
              {error ? <span>Err</span> : <span>Ok</span>}
            </div>
          );
        }
      `,
    });

    try {
      const result = extractProject(dir);
      const bannerFile = result.files.find((f) => f.fileName === "Banner.tsx");
      assert.ok(bannerFile);
      const fn = bannerFile.classes[0].methods.find((m) => m.name === "Banner");
      assert.ok(fn);
      // Only the `if (error)` counts; JSX `loading && ...` and `error ? ... : ...` are excluded
      assert.equal(fn.statementsInfo.numberOfControlStatements, 1);
      assert.equal(fn.statementsInfo.numberOfLogicalOperators, 0);
      assert.equal(fn.statementsInfo.numberOfTernaryOperators, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
