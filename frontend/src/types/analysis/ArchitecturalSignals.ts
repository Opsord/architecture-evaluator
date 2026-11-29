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

export interface ArchitecturalSignals {
    hexagonalRole?: HexagonalRole | null;
    domainPure: boolean;
    port: boolean;
}
