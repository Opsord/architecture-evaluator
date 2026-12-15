export type ProjectLanguage = "TYPESCRIPT" | "JAVASCRIPT";

export type JavaFileType =
  | "CLASS"
  | "INTERFACE"
  | "ENUM"
  | "RECORD"
  | "ANNOTATION"
  | "EXCEPTION"
  | "ABSTRACT_CLASS"
  | "MODULE"
  | "UNKNOWN";

export type LayerAnnotation =
  | "CONTROLLER"
  | "SERVICE"
  | "REPOSITORY"
  | "ENTITY"
  | "DOCUMENT"
  | "OTHER"
  | "TESTING"
  | "UNKNOWN";

export type StatementType =
  | "IF"
  | "FOR"
  | "FOR_EACH"
  | "WHILE"
  | "DO_WHILE"
  | "SWITCH"
  | "EXPRESSION"
  | "RETURN"
  | "THROW"
  | "TRY"
  | "CATCH";

export interface ParameterInstance {
  name: string;
  type: string;
}

export interface VariableInstance {
  name: string;
  type: string;
  scope: "instance" | "static" | "local";
}

export interface StatementInstance {
  type: StatementType;
  structure?: string;
}

export interface StatementsInfo {
  numberOfControlStatements: number;
  numberOfSwitchCases: number;
  numberOfCatchClauses: number;
  numberOfLogicalOperators: number;
  numberOfTernaryOperators: number;
  statements: StatementInstance[];
}

export interface BasicInfo {
  returnType?: string;
  isStatic: boolean;
  hasBody: boolean;
}

export interface MethodMetrics {
  linesOfCode: number;
  mcCabeComplexity: number;
}

export interface MethodInstance {
  name: string;
  basicInfo: BasicInfo;
  statementsInfo: StatementsInfo;
  inputParameters: ParameterInstance[];
  outputParameters: ParameterInstance[];
  methodMetrics: MethodMetrics;
  methodVariables: VariableInstance[];
  invokedMethods: string[];
}

export interface ClassInstance {
  name: string;
  packageName: string;
  qualifiedName: string;
  javaFileType: JavaFileType;
  layerAnnotation: LayerAnnotation;
  superClasses: string[];
  implementedInterfaces: string[];
  annotations: string[];
  methods: MethodInstance[];
  statements: StatementInstance[];
  classVariables: VariableInstance[];
  usedClasses: string[];
  classDependencies: string[];
  dependentClasses: string[];
  linesOfCode: number;
}

export interface FileInstance {
  fileName: string;
  filePath: string;
  packageName: string;
  importedPackages: string[];
  staticImports: string[];
  fileAnnotations: string[];
  classes: ClassInstance[];
  linesOfCode: number;
  importCount: number;
}

export interface PackageJsonFileInstance {
  name?: string;
  version?: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

export interface TsExtractionResult {
  language: ProjectLanguage;
  packageJson?: PackageJsonFileInstance;
  files: FileInstance[];
}
