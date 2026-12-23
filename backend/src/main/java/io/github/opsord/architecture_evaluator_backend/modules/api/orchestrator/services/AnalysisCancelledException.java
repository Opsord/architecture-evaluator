package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

public class AnalysisCancelledException extends RuntimeException {
    public AnalysisCancelledException() {
        super("Analysis job was cancelled");
    }
}
