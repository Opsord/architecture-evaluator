package io.github.opsord.architecture_evaluator_backend.modules.orchestrator;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.exceptions.GitHubDownloadException;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.GitMetadataDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.AnalysisProgressListener;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.GitMetadataService;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.NodeTypeScriptAnalyzer;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.services.class_instance.parts.statement.StatementService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.ClassAnalysisService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.FileAnalysisService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.ArchitecturalSignalsService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.CohesionMetricsService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.ComplexityMetricsService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.CouplingMetricsService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.ImportClassifierService;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.ProgramMetricsService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.DetectedProject;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.ProjectLanguage;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.services.ScannerService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class NodeTypeScriptAnalyzerTest {

    @Test
    void analyzesTypeScriptProjectEndToEnd(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), """
                {
                  "name": "sample-nest-api",
                  "version": "1.2.3",
                  "dependencies": {
                    "@nestjs/common": "^10.0.0",
                    "typeorm": "^0.3.0"
                  }
                }
                """);
        Files.writeString(tempDir.resolve("tsconfig.json"), """
                { "compilerOptions": { "target": "ES2022" } }
                """);

        Path usersDir = tempDir.resolve("src/users");
        Files.createDirectories(usersDir);
        Files.writeString(usersDir.resolve("user.entity.ts"), """
                import { Entity } from 'typeorm';
                @Entity()
                export class UserEntity {
                  id!: string;
                }
                """);
        Files.writeString(usersDir.resolve("users.service.ts"), """
                import { Injectable } from '@nestjs/common';
                import { UserEntity } from './user.entity';
                @Injectable()
                export class UsersService {
                  constructor(private readonly repo: any) {}
                  find(id: string): UserEntity | null {
                    if (!id) return null;
                    return this.repo.get(id);
                  }
                }
                """);
        Files.writeString(usersDir.resolve("users.controller.ts"), """
                import { Controller } from '@nestjs/common';
                import { UsersService } from './users.service';
                @Controller('users')
                export class UsersController {
                  constructor(private readonly svc: UsersService) {}
                  get(id: string) { return this.svc.find(id); }
                }
                """);

        ArchitecturalSignalsService signalsService = new ArchitecturalSignalsService();
        ClassAnalysisService classAnalysisService = new ClassAnalysisService(
                new ProgramMetricsService(new StatementService()),
                new ComplexityMetricsService(),
                new CouplingMetricsService(),
                new CohesionMetricsService(),
                signalsService
        );
        FileAnalysisService fileAnalysisService = new FileAnalysisService(
                classAnalysisService,
                new ImportClassifierService()
        );

        NodeTypeScriptAnalyzer analyzer = new NodeTypeScriptAnalyzer(
                fileAnalysisService,
                signalsService,
                new ObjectMapper()
        );

        DetectedProject detected = new DetectedProject(tempDir.toFile(), ".", ProjectLanguage.TYPESCRIPT);
        ProjectAnalysisInstance result = analyzer.analyze(detected);

        assertEquals("sample-nest-api", result.getProjectName());
        assertEquals(ProjectLanguage.TYPESCRIPT, result.getLanguage());
        assertNotNull(result.getPackageJsonFile());
        assertEquals("1.2.3", result.getPackageJsonFile().getVersion());
        assertEquals(1, result.getControllers().size());
        assertEquals(1, result.getServices().size());
        assertEquals(1, result.getEntities().size());
    }

    @Test
    void scannerDetectsMonorepoWithJavaAndTypeScript(@TempDir Path tempDir) throws IOException {
        Path javaDir = tempDir.resolve("backend");
        Files.createDirectories(javaDir.resolve("src/main/java"));
        Files.writeString(javaDir.resolve("pom.xml"), "<project/>");

        Path tsDir = tempDir.resolve("frontend");
        Files.createDirectories(tsDir.resolve("src"));
        Files.writeString(tsDir.resolve("package.json"), "{\"name\":\"web\"}");
        Files.writeString(tsDir.resolve("tsconfig.json"), "{}");
        Files.writeString(tsDir.resolve("src/App.tsx"), "export function App() { return null; }");

        ScannerService scanner = new ScannerService();
        List<DetectedProject> projects = scanner.detectProjects(tempDir.toFile());

        assertEquals(2, projects.size());
        assertEquals(ProjectLanguage.JAVA, projects.get(0).language());
        assertEquals("backend", projects.get(0).relativePath());
        assertEquals(ProjectLanguage.TYPESCRIPT, projects.get(1).language());
        assertEquals("frontend", projects.get(1).relativePath());
    }

    @Test
    void gitMetadataServiceExtractsBranchCommitAndOrigin(@TempDir Path tempDir) throws IOException {
        Path gitDir = tempDir.resolve(".git");
        Files.createDirectories(gitDir.resolve("refs/heads"));
        Files.writeString(gitDir.resolve("HEAD"), "ref: refs/heads/main\n");
        Files.writeString(gitDir.resolve("refs/heads/main"), "1234567890abcdef1234567890abcdef12345678\n");
        Files.writeString(gitDir.resolve("config"), """
                [core]
                    repositoryformatversion = 0
                [remote "origin"]
                    url = https://github.com/acme/demo.git
                """);

        GitMetadataService service = new GitMetadataService();
        Optional<GitMetadataDTO> metadata = service.extractFromDirectory(tempDir.toFile(), "LOCAL");

        assertTrue(metadata.isPresent());
        assertEquals("main", metadata.get().getBranch());
        assertEquals("12345678", metadata.get().getCommitHash());
        assertEquals("https://github.com/acme/demo.git", metadata.get().getRepositoryUrl());
    }

    @Test
    void supportsOnlyTypeScriptAndJavaScriptLanguages() {
        ArchitecturalSignalsService signalsService = new ArchitecturalSignalsService();
        ClassAnalysisService classAnalysisService = new ClassAnalysisService(
                new ProgramMetricsService(new StatementService()),
                new ComplexityMetricsService(),
                new CouplingMetricsService(),
                new CohesionMetricsService(),
                signalsService
        );
        FileAnalysisService fileAnalysisService = new FileAnalysisService(
                classAnalysisService,
                new ImportClassifierService()
        );
        NodeTypeScriptAnalyzer analyzer = new NodeTypeScriptAnalyzer(
                fileAnalysisService,
                signalsService,
                new ObjectMapper()
        );

        assertTrue(analyzer.supports(ProjectLanguage.TYPESCRIPT));
        assertTrue(analyzer.supports(ProjectLanguage.JAVASCRIPT));
        assertFalse(analyzer.supports(ProjectLanguage.JAVA));
    }

    @Test
    void nodeAnalyzerReportsProgressAndHandlesEmptyProject(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"empty-js\"}");

        ArchitecturalSignalsService signalsService = new ArchitecturalSignalsService();
        ClassAnalysisService classAnalysisService = new ClassAnalysisService(
                new ProgramMetricsService(new StatementService()),
                new ComplexityMetricsService(),
                new CouplingMetricsService(),
                new CohesionMetricsService(),
                signalsService
        );
        FileAnalysisService fileAnalysisService = new FileAnalysisService(
                classAnalysisService,
                new ImportClassifierService()
        );
        NodeTypeScriptAnalyzer analyzer = new NodeTypeScriptAnalyzer(
                fileAnalysisService,
                signalsService,
                new ObjectMapper()
        );

        List<String> stages = new java.util.ArrayList<>();
        DetectedProject detected = new DetectedProject(tempDir.toFile(), ".", ProjectLanguage.JAVASCRIPT);
        assertThrows(IOException.class, () -> analyzer.analyze(detected, (s, p, d) -> stages.add(s)));
        assertTrue(stages.contains("ANALYZING"));

        // Cover AnalysisProgressListener.orNoop(null) and GitHubDownloadException constructors
        AnalysisProgressListener.orNoop(null).onProgress("SCANNING", 10, "noop");
        GitHubDownloadException ex1 = new GitHubDownloadException("not found", 404);
        GitHubDownloadException ex2 = new GitHubDownloadException("io fail", 502, new IOException("cause"));
        assertEquals(404, ex1.getHttpStatus());
        assertEquals(502, ex2.getHttpStatus());
    }

    @Test
    void scannerDetectsJavaScriptProjectAndIgnoresNodeModules(@TempDir Path tempDir) throws IOException {
        Path jsDir = tempDir.resolve("js-app");
        Files.createDirectories(jsDir.resolve("src"));
        Files.createDirectories(jsDir.resolve("node_modules/pkg"));
        Files.writeString(jsDir.resolve("package.json"), "{\"name\":\"js-app\"}");
        Files.writeString(jsDir.resolve("src/index.js"), "export function hello() { return 'hi'; }");
        Files.writeString(jsDir.resolve("node_modules/pkg/index.ts"), "export const x = 1;");

        Path emptyNode = tempDir.resolve("empty-node");
        Files.createDirectories(emptyNode);
        Files.writeString(emptyNode.resolve("package.json"), "{\"name\":\"empty\"}");

        ScannerService scanner = new ScannerService();
        List<DetectedProject> projects = scanner.detectProjects(tempDir.toFile());

        assertEquals(1, projects.size());
        assertEquals(ProjectLanguage.JAVASCRIPT, projects.get(0).language());
        assertEquals("js-app", projects.get(0).relativePath());
    }
}
