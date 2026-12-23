package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AnalysisJobStatusDTO {
    private String jobId;
    private String status;
    private String stage;
    private int progress;
    private String detail;
    private ProjectAnalysisInstance result;
    private String error;
}
