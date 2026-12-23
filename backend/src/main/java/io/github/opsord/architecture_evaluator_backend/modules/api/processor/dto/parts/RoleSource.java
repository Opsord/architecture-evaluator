package io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts;

/** Why a class received its {@link HexagonalRole}. */
public enum RoleSource {
    ANNOTATION,
    LAYER_TYPE,
    PORT_RULE,
    EXPLICIT_LAYER,
    PACKAGE_HINT,
    PURITY,
    GRAPH,
    NONE
}
