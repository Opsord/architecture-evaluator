package io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts;

import lombok.Data;

@Data
public class ArchitecturalSignalsDTO {
    private HexagonalRole hexagonalRole;
    private boolean domainPure;
    private boolean port;
    private HexagonalLayer explicitLayer;
    private RoleSource roleSource;
    private String roleEvidence;
}
