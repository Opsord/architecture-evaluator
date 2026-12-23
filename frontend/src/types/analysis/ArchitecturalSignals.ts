export type HexagonalRole =
    | "DOMAIN"
    | "PORT"
    | "INBOUND_PORT"
    | "OUTBOUND_PORT"
    | "APPLICATION"
    | "DRIVING_ADAPTER"
    | "DRIVEN_ADAPTER"
    | "TESTING"
    | "UNKNOWN";

export type HexagonalLayer = "DOMAIN" | "APPLICATION" | "INFRASTRUCTURE";

export type RoleSource =
    | "ANNOTATION"
    | "LAYER_TYPE"
    | "PORT_RULE"
    | "EXPLICIT_LAYER"
    | "PACKAGE_HINT"
    | "PURITY"
    | "GRAPH"
    | "NONE";

export interface ArchitecturalSignals {
    hexagonalRole?: HexagonalRole | null;
    domainPure: boolean;
    port: boolean;
    explicitLayer?: HexagonalLayer | null;
    /** Always sent by current backends; missing in analyses saved by older versions. */
    roleSource?: RoleSource | null;
    roleEvidence?: string | null;
}
