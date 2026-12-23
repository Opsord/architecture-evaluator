export type ExternalImportGroup = "WEB" | "PERSISTENCE" | "SDK" | "SPRING" | "NETWORK_IO";

const IMPORT_PREFIXES: Record<ExternalImportGroup, readonly string[]> = {
    WEB: [
        "jakarta.servlet.", "javax.servlet.", "jakarta.ws.rs.", "javax.ws.rs.",
        "org.springframework.web.", "org.springframework.http.",
    ],
    PERSISTENCE: [
        "jakarta.persistence.", "javax.persistence.", "org.hibernate.",
        "java.sql.", "javax.sql.", "org.springframework.dao.", "org.springframework.jdbc.",
        "org.springframework.orm.", "org.springframework.data.",
    ],
    SDK: [
        "software.amazon.awssdk.", "com.amazonaws.", "com.google.cloud.",
        "com.google.firebase.", "com.azure.", "com.stripe.", "com.mercadopago.",
        "com.paypal.", "com.twilio.", "com.sendgrid.", "jakarta.mail.", "javax.mail.",
        "org.springframework.mail.", "io.minio.", "okhttp3.", "retrofit2.",
        "org.apache.kafka.", "org.springframework.kafka.", "org.springframework.amqp.",
        "org.springframework.jms.",
    ],
    SPRING: ["org.springframework."],
    // Only used to rule out MISPLACED_TYPE; it never produces violations.
    // The wildcard hides which java.net types are used, so it counts as network access.
    NETWORK_IO: ["java.net.http.", "java.net.HttpURLConnection", "java.net.Socket", "java.net.*"],
};

// Pagination types (Page, Pageable) are accepted in application and port signatures.
const PERSISTENCE_EXCEPTION = "org.springframework.data.domain.";

export function matchesImportGroups(
    importName: string,
    groups: readonly ExternalImportGroup[],
): boolean {
    return groups.some(
        (group) =>
            IMPORT_PREFIXES[group].some((prefix) => importName.startsWith(prefix)) &&
            !(group === "PERSISTENCE" && importName.startsWith(PERSISTENCE_EXCEPTION)),
    );
}
