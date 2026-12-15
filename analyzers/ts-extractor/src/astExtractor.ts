import path from "node:path";
import ts from "typescript";
import { classifyLayer } from "./layerClassifier.ts";
import type {
  ClassInstance,
  FileInstance,
  JavaFileType,
  MethodInstance,
  ParameterInstance,
  StatementInstance,
  StatementsInfo,
  VariableInstance,
} from "./types.ts";

function getScriptKind(filePath: string): ts.ScriptKind {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".ts":
    case ".mts":
    case ".cts":
      return ts.ScriptKind.TS;
    case ".tsx":
      return ts.ScriptKind.TSX;
    case ".jsx":
      return ts.ScriptKind.JSX;
    case ".js":
    case ".mjs":
    case ".cjs":
    default:
      return ts.ScriptKind.JS;
  }
}

function countLines(sourceFile: ts.SourceFile, node: ts.Node): number {
  const start = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line;
  const end = sourceFile.getLineAndCharacterOfPosition(node.getEnd()).line;
  return Math.max(1, end - start + 1);
}

function extractDecorators(node: ts.Node): string[] {
  if (!ts.canHaveDecorators(node)) {
    return [];
  }
  const decorators = ts.getDecorators(node);
  if (!decorators || decorators.length === 0) {
    return [];
  }
  const names: string[] = [];
  for (const dec of decorators) {
    const expr = dec.expression;
    if (ts.isCallExpression(expr)) {
      if (ts.isIdentifier(expr.expression)) {
        names.push(expr.expression.text);
      } else if (ts.isPropertyAccessExpression(expr.expression)) {
        names.push(expr.expression.name.text);
      }
    } else if (ts.isIdentifier(expr)) {
      names.push(expr.text);
    } else if (ts.isPropertyAccessExpression(expr)) {
      names.push(expr.name.text);
    }
  }
  return names;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  if (!ts.canHaveModifiers(node)) {
    return false;
  }
  const modifiers = ts.getModifiers(node);
  return modifiers ? modifiers.some((m) => m.kind === kind) : false;
}

function isInsideJsxExpression(node: ts.Node): boolean {
  let current: ts.Node | undefined = node.parent;
  while (current) {
    if (ts.isJsxExpression(current)) {
      return true;
    }
    if (
      ts.isBlock(current) ||
      ts.isArrowFunction(current) ||
      ts.isFunctionExpression(current) ||
      ts.isFunctionDeclaration(current) ||
      ts.isMethodDeclaration(current)
    ) {
      return false;
    }
    current = current.parent;
  }
  return false;
}

function analyzeBody(
  body: ts.Node | undefined,
  instanceFieldNames: Set<string>
): {
  statementsInfo: StatementsInfo;
  methodVariables: VariableInstance[];
  invokedMethods: string[];
} {
  const statements: StatementInstance[] = [];
  let numberOfControlStatements = 0;
  let numberOfSwitchCases = 0;
  let numberOfCatchClauses = 0;
  let numberOfLogicalOperators = 0;
  let numberOfTernaryOperators = 0;

  const accessedFields = new Set<string>();
  const invokedMethods = new Set<string>();

  if (body) {
    const visit = (node: ts.Node) => {
      if (ts.isIfStatement(node)) {
        numberOfControlStatements++;
        statements.push({ type: "IF" });
      } else if (ts.isForStatement(node)) {
        numberOfControlStatements++;
        statements.push({ type: "FOR" });
      } else if (ts.isForOfStatement(node) || ts.isForInStatement(node)) {
        numberOfControlStatements++;
        statements.push({ type: "FOR_EACH" });
      } else if (ts.isWhileStatement(node)) {
        numberOfControlStatements++;
        statements.push({ type: "WHILE" });
      } else if (ts.isDoStatement(node)) {
        numberOfControlStatements++;
        statements.push({ type: "DO_WHILE" });
      } else if (ts.isSwitchStatement(node)) {
        statements.push({ type: "SWITCH" });
      } else if (ts.isCaseClause(node)) {
        numberOfSwitchCases++;
      } else if (ts.isTryStatement(node)) {
        statements.push({ type: "TRY" });
      } else if (ts.isCatchClause(node)) {
        numberOfCatchClauses++;
        statements.push({ type: "CATCH" });
      } else if (ts.isReturnStatement(node)) {
        statements.push({ type: "RETURN" });
      } else if (ts.isThrowStatement(node)) {
        statements.push({ type: "THROW" });
      } else if (ts.isExpressionStatement(node)) {
        statements.push({ type: "EXPRESSION" });
      } else if (ts.isVariableStatement(node)) {
        statements.push({ type: "EXPRESSION" });
      } else if (ts.isConditionalExpression(node)) {
        if (!isInsideJsxExpression(node)) {
          numberOfTernaryOperators++;
        }
      } else if (ts.isBinaryExpression(node)) {
        const op = node.operatorToken.kind;
        if (
          (op === ts.SyntaxKind.AmpersandAmpersandToken ||
            op === ts.SyntaxKind.BarBarToken ||
            op === ts.SyntaxKind.QuestionQuestionToken ||
            op === ts.SyntaxKind.AmpersandAmpersandEqualsToken ||
            op === ts.SyntaxKind.BarBarEqualsToken ||
            op === ts.SyntaxKind.QuestionQuestionEqualsToken) &&
          !isInsideJsxExpression(node)
        ) {
          numberOfLogicalOperators++;
        }
      } else if (ts.isCallExpression(node)) {
        if (
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.expression.kind === ts.SyntaxKind.ThisKeyword
        ) {
          invokedMethods.add(node.expression.name.text);
        } else if (ts.isIdentifier(node.expression)) {
          invokedMethods.add(node.expression.text);
        }
      } else if (
        ts.isPropertyAccessExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ThisKeyword
      ) {
        const fieldName = node.name.text;
        if (instanceFieldNames.has(fieldName)) {
          accessedFields.add(fieldName);
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(body);
  }

  const methodVariables: VariableInstance[] = Array.from(accessedFields).map(
    (name) => ({
      name,
      type: "unknown",
      scope: "instance",
    })
  );

  return {
    statementsInfo: {
      numberOfControlStatements,
      numberOfSwitchCases,
      numberOfCatchClauses,
      numberOfLogicalOperators,
      numberOfTernaryOperators,
      statements,
    },
    methodVariables,
    invokedMethods: Array.from(invokedMethods),
  };
}

function extractParameters(
  params: ts.NodeArray<ts.ParameterDeclaration>,
  sourceFile: ts.SourceFile
): ParameterInstance[] {
  return params.map((p) => ({
    name: p.name.getText(sourceFile),
    type: p.type ? p.type.getText(sourceFile) : "any",
  }));
}

function extractReturnParameters(
  typeNode: ts.TypeNode | undefined,
  sourceFile: ts.SourceFile
): ParameterInstance[] {
  if (!typeNode) {
    return [];
  }
  const text = typeNode.getText(sourceFile);
  if (text === "void" || text === "Promise<void>") {
    return [];
  }
  return [{ name: "return", type: text }];
}

function buildPackageName(relativeFilePath: string): string {
  const dir = path.posix.dirname(relativeFilePath.replace(/\\/g, "/"));
  if (!dir || dir === ".") {
    return "root";
  }
  return dir.replace(/\//g, ".");
}

function deriveModuleName(relativeFilePath: string): string {
  const base = path.posix.basename(
    relativeFilePath.replace(/\\/g, "/"),
    path.posix.extname(relativeFilePath)
  );
  if (base === "index") {
    const parent = path.posix.basename(
      path.posix.dirname(relativeFilePath.replace(/\\/g, "/"))
    );
    return parent && parent !== "." ? `${parent}Index` : "index";
  }
  return base;
}

export function extractFileInstance(
  absoluteFilePath: string,
  relativeFilePath: string,
  sourceText: string
): FileInstance {
  const normalizedRelPath = relativeFilePath.replace(/\\/g, "/");
  const sourceFile = ts.createSourceFile(
    absoluteFilePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    getScriptKind(absoluteFilePath)
  );

  const packageName = buildPackageName(normalizedRelPath);
  const importedPackages: string[] = [];
  const classes: ClassInstance[] = [];
  const topLevelFunctions: MethodInstance[] = [];
  const topLevelStatements: StatementInstance[] = [];

  // Collect imports (ES import, export-from, CommonJS require)
  const collectImports = (node: ts.Node) => {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      importedPackages.push(node.moduleSpecifier.text);
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      importedPackages.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "require" &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      importedPackages.push(node.arguments[0].text);
    }
    ts.forEachChild(node, collectImports);
  };
  collectImports(sourceFile);

  const uniqueImports = Array.from(new Set(importedPackages));

  for (const stmt of sourceFile.statements) {
    if (ts.isClassDeclaration(stmt)) {
      const className = stmt.name ? stmt.name.text : deriveModuleName(normalizedRelPath);
      const decorators = extractDecorators(stmt);
      const isAbstract = hasModifier(stmt, ts.SyntaxKind.AbstractKeyword);
      const fileType: JavaFileType = isAbstract ? "ABSTRACT_CLASS" : "CLASS";

      const superClasses: string[] = [];
      const implementedInterfaces: string[] = [];
      if (stmt.heritageClauses) {
        for (const clause of stmt.heritageClauses) {
          const targets = clause.types.map((t) =>
            t.expression.getText(sourceFile)
          );
          if (clause.token === ts.SyntaxKind.ExtendsKeyword) {
            superClasses.push(...targets);
          } else if (clause.token === ts.SyntaxKind.ImplementsKeyword) {
            implementedInterfaces.push(...targets);
          }
        }
      }

      const classVariables: VariableInstance[] = [];
      const instanceFieldNames = new Set<string>();

      for (const member of stmt.members) {
        if (ts.isPropertyDeclaration(member) && member.name) {
          // Arrow/function expression properties are methods, not data fields
          if (
            member.initializer &&
            (ts.isArrowFunction(member.initializer) ||
              ts.isFunctionExpression(member.initializer))
          ) {
            continue;
          }
          const isStatic = hasModifier(member, ts.SyntaxKind.StaticKeyword);
          const name = member.name.getText(sourceFile).replace(/^['"`]|['"`]$/g, "");
          const scope = isStatic ? "static" : "instance";
          if (!isStatic) {
            instanceFieldNames.add(name);
          }
          classVariables.push({
            name,
            type: member.type ? member.type.getText(sourceFile) : "any",
            scope,
          });
        } else if (ts.isConstructorDeclaration(member)) {
          // TypeScript parameter properties (e.g. constructor(private readonly repo: Repo))
          for (const param of member.parameters) {
            const isProp =
              hasModifier(param, ts.SyntaxKind.PrivateKeyword) ||
              hasModifier(param, ts.SyntaxKind.ProtectedKeyword) ||
              hasModifier(param, ts.SyntaxKind.PublicKeyword) ||
              hasModifier(param, ts.SyntaxKind.ReadonlyKeyword);
            if (isProp && ts.isIdentifier(param.name)) {
              const name = param.name.text;
              if (!instanceFieldNames.has(name)) {
                instanceFieldNames.add(name);
                classVariables.push({
                  name,
                  type: param.type ? param.type.getText(sourceFile) : "any",
                  scope: "instance",
                });
              }
            }
          }
          // JS / classic TS field assignments in constructor (this.foo = ...)
          if (member.body) {
            const visitCtor = (node: ts.Node) => {
              if (
                ts.isBinaryExpression(node) &&
                node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
                ts.isPropertyAccessExpression(node.left) &&
                node.left.expression.kind === ts.SyntaxKind.ThisKeyword
              ) {
                const name = node.left.name.text;
                if (!instanceFieldNames.has(name)) {
                  instanceFieldNames.add(name);
                  classVariables.push({
                    name,
                    type: "any",
                    scope: "instance",
                  });
                }
              }
              ts.forEachChild(node, visitCtor);
            };
            visitCtor(member.body);
          }
        }
      }

      const methods: MethodInstance[] = [];
      const allStatements: StatementInstance[] = [];

      for (const member of stmt.members) {
        if (
          (ts.isMethodDeclaration(member) ||
            ts.isGetAccessorDeclaration(member) ||
            ts.isSetAccessorDeclaration(member)) &&
          member.name
        ) {
          const methodName = member.name.getText(sourceFile).replace(/^['"`]|['"`]$/g, "");
          const isStatic = hasModifier(member, ts.SyntaxKind.StaticKeyword);
          const hasBody = Boolean(member.body);
          const bodyAnalysis = analyzeBody(member.body, instanceFieldNames);
          allStatements.push(...bodyAnalysis.statementsInfo.statements);

          methods.push({
            name: methodName,
            basicInfo: {
              returnType: member.type ? member.type.getText(sourceFile) : undefined,
              isStatic,
              hasBody,
            },
            statementsInfo: bodyAnalysis.statementsInfo,
            inputParameters: extractParameters(member.parameters, sourceFile),
            outputParameters: extractReturnParameters(member.type, sourceFile),
            methodMetrics: {
              linesOfCode: countLines(sourceFile, member),
              mcCabeComplexity: 0,
            },
            methodVariables: bodyAnalysis.methodVariables,
            invokedMethods: bodyAnalysis.invokedMethods,
          });
        } else if (
          ts.isPropertyDeclaration(member) &&
          member.name &&
          member.initializer &&
          (ts.isArrowFunction(member.initializer) ||
            ts.isFunctionExpression(member.initializer))
        ) {
          const fn = member.initializer;
          const methodName = member.name.getText(sourceFile).replace(/^['"`]|['"`]$/g, "");
          const isStatic = hasModifier(member, ts.SyntaxKind.StaticKeyword);
          const bodyAnalysis = analyzeBody(fn.body, instanceFieldNames);
          allStatements.push(...bodyAnalysis.statementsInfo.statements);

          methods.push({
            name: methodName,
            basicInfo: {
              returnType: fn.type ? fn.type.getText(sourceFile) : undefined,
              isStatic,
              hasBody: true,
            },
            statementsInfo: bodyAnalysis.statementsInfo,
            inputParameters: extractParameters(fn.parameters, sourceFile),
            outputParameters: extractReturnParameters(fn.type, sourceFile),
            methodMetrics: {
              linesOfCode: countLines(sourceFile, member),
              mcCabeComplexity: 0,
            },
            methodVariables: bodyAnalysis.methodVariables,
            invokedMethods: bodyAnalysis.invokedMethods,
          });
        }
      }

      classes.push({
        name: className,
        packageName,
        qualifiedName: `${normalizedRelPath}#${className}`,
        javaFileType: fileType,
        layerAnnotation: classifyLayer(normalizedRelPath, className, decorators, uniqueImports),
        superClasses,
        implementedInterfaces,
        annotations: decorators,
        methods,
        statements: allStatements,
        classVariables,
        usedClasses: [],
        classDependencies: [],
        dependentClasses: [],
        linesOfCode: countLines(sourceFile, stmt),
      });
    } else if (ts.isInterfaceDeclaration(stmt)) {
      const name = stmt.name.text;
      const superClasses: string[] = [];
      if (stmt.heritageClauses) {
        for (const clause of stmt.heritageClauses) {
          superClasses.push(
            ...clause.types.map((t) => t.expression.getText(sourceFile))
          );
        }
      }
      const methods: MethodInstance[] = [];
      for (const member of stmt.members) {
        if (ts.isMethodSignature(member) && member.name) {
          methods.push({
            name: member.name.getText(sourceFile),
            basicInfo: {
              returnType: member.type ? member.type.getText(sourceFile) : undefined,
              isStatic: false,
              hasBody: false,
            },
            statementsInfo: {
              numberOfControlStatements: 0,
              numberOfSwitchCases: 0,
              numberOfCatchClauses: 0,
              numberOfLogicalOperators: 0,
              numberOfTernaryOperators: 0,
              statements: [],
            },
            inputParameters: extractParameters(member.parameters, sourceFile),
            outputParameters: extractReturnParameters(member.type, sourceFile),
            methodMetrics: { linesOfCode: 1, mcCabeComplexity: 0 },
            methodVariables: [],
            invokedMethods: [],
          });
        }
      }

      classes.push({
        name,
        packageName,
        qualifiedName: `${normalizedRelPath}#${name}`,
        javaFileType: "INTERFACE",
        layerAnnotation: classifyLayer(normalizedRelPath, name, []),
        superClasses,
        implementedInterfaces: [],
        annotations: [],
        methods,
        statements: [],
        classVariables: [],
        usedClasses: [],
        classDependencies: [],
        dependentClasses: [],
        linesOfCode: countLines(sourceFile, stmt),
      });
    } else if (ts.isEnumDeclaration(stmt)) {
      const name = stmt.name.text;
      classes.push({
        name,
        packageName,
        qualifiedName: `${normalizedRelPath}#${name}`,
        javaFileType: "ENUM",
        layerAnnotation: classifyLayer(normalizedRelPath, name, []),
        superClasses: [],
        implementedInterfaces: [],
        annotations: [],
        methods: [],
        statements: [],
        classVariables: [],
        usedClasses: [],
        classDependencies: [],
        dependentClasses: [],
        linesOfCode: countLines(sourceFile, stmt),
      });
    } else if (ts.isFunctionDeclaration(stmt) && stmt.body) {
      const fnName = stmt.name ? stmt.name.text : "default";
      const bodyAnalysis = analyzeBody(stmt.body, new Set());
      topLevelStatements.push(...bodyAnalysis.statementsInfo.statements);
      topLevelFunctions.push({
        name: fnName,
        basicInfo: {
          returnType: stmt.type ? stmt.type.getText(sourceFile) : undefined,
          isStatic: false,
          hasBody: true,
        },
        statementsInfo: bodyAnalysis.statementsInfo,
        inputParameters: extractParameters(stmt.parameters, sourceFile),
        outputParameters: extractReturnParameters(stmt.type, sourceFile),
        methodMetrics: {
          linesOfCode: countLines(sourceFile, stmt),
          mcCabeComplexity: 0,
        },
        methodVariables: [],
        invokedMethods: bodyAnalysis.invokedMethods,
      });
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (
          ts.isIdentifier(decl.name) &&
          decl.initializer &&
          (ts.isArrowFunction(decl.initializer) ||
            ts.isFunctionExpression(decl.initializer))
        ) {
          const fn = decl.initializer;
          const bodyAnalysis = analyzeBody(fn.body, new Set());
          topLevelStatements.push(...bodyAnalysis.statementsInfo.statements);
          topLevelFunctions.push({
            name: decl.name.text,
            basicInfo: {
              returnType: fn.type ? fn.type.getText(sourceFile) : undefined,
              isStatic: false,
              hasBody: true,
            },
            statementsInfo: bodyAnalysis.statementsInfo,
            inputParameters: extractParameters(fn.parameters, sourceFile),
            outputParameters: extractReturnParameters(fn.type, sourceFile),
            methodMetrics: {
              linesOfCode: countLines(sourceFile, decl),
              mcCabeComplexity: 0,
            },
            methodVariables: [],
            invokedMethods: bodyAnalysis.invokedMethods,
          });
        }
      }
    }
  }

  // If the file has no classes (typical in Express/Fastify/React functional modules), create a MODULE unit
  if (classes.length === 0 && (topLevelFunctions.length > 0 || uniqueImports.length > 0)) {
    const moduleName = deriveModuleName(normalizedRelPath);
    classes.push({
      name: moduleName,
      packageName,
      qualifiedName: `${normalizedRelPath}#${moduleName}`,
      javaFileType: "MODULE",
      layerAnnotation: classifyLayer(normalizedRelPath, moduleName, [], uniqueImports),
      superClasses: [],
      implementedInterfaces: [],
      annotations: [],
      methods: topLevelFunctions,
      statements: topLevelStatements,
      classVariables: [],
      usedClasses: [],
      classDependencies: [],
      dependentClasses: [],
      linesOfCode: countLines(sourceFile, sourceFile),
    });
  }

  const totalLines = sourceText.length === 0 ? 0 : sourceText.split(/\r?\n/).length;

  return {
    fileName: path.posix.basename(normalizedRelPath),
    filePath: normalizedRelPath,
    packageName,
    importedPackages: uniqueImports,
    staticImports: [],
    fileAnnotations: [],
    classes,
    linesOfCode: totalLines,
    importCount: uniqueImports.length,
  };
}
