package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.DetectedProject;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.ProjectLanguage;

import java.io.IOException;

public interface LanguageAnalyzer {
    boolean supports(ProjectLanguage language);

    ProjectAnalysisInstance analyze(DetectedProject detectedProject) throws IOException;

    default ProjectAnalysisInstance analyze(
            DetectedProject detectedProject,
            AnalysisProgressListener progressListener) throws IOException {
        return analyze(detectedProject);
    }
}
