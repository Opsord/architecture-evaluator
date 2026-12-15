package io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances;

import java.io.File;

public record DetectedProject(
        File projectRoot,
        String relativePath,
        ProjectLanguage language
) {
}
