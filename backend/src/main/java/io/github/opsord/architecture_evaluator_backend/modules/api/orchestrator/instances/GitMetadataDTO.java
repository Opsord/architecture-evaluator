package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GitMetadataDTO {
    private String repositoryUrl;
    private String branch;
    private String commitHash;
    private String sourceType;
}
