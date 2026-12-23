package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

@FunctionalInterface
public interface AnalysisProgressListener {
    AnalysisProgressListener NOOP = (stage, progress, detail) -> {
    };

    void onProgress(String stage, int progress, String detail);
}
