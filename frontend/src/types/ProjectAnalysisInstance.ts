// ProjectAnalysisDTO.ts
import type { ProcessedClassInstance } from "./ProcessedClassInstance.ts";
import type { PomFileDTO } from "./PomFileInstance.ts";
import type { GradleFileInstance } from "./GradleFileInstance.ts";
import type { PackageJsonFileInstance } from "./PackageJsonFileInstance.ts";
import type { GitMetadataDTO } from "./GitMetadata.ts";

export type ProjectLanguage = "JAVA" | "TYPESCRIPT" | "JAVASCRIPT";

// --------------------------------------------------
// ProjectAnalysisDTO
// --------------------------------------------------
export interface ProjectAnalysisDTO {
    projectName: string;
    language?: ProjectLanguage;
    rootPath?: string;
    entities: ProcessedClassInstance[];
    documents: ProcessedClassInstance[];
    repositories: ProcessedClassInstance[];
    services: ProcessedClassInstance[];
    controllers: ProcessedClassInstance[];
    testClasses: ProcessedClassInstance[];
    otherClasses: ProcessedClassInstance[];
    pomFile?: PomFileDTO;
    gradleFile?: GradleFileInstance;
    packageJsonFile?: PackageJsonFileInstance;
    gitMetadata?: GitMetadataDTO;
    subProjects?: ProjectAnalysisDTO[];
}
