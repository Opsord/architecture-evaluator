export type ExternalRuleLanguage = "JAVA" | "NODE";

export type ExternalImportGroup = "WEB" | "PERSISTENCE" | "SDK" | "FRAMEWORK" | "NETWORK_IO";

const JAVA_IMPORT_PREFIXES: Record<ExternalImportGroup, readonly string[]> = {
    WEB: [
        "jakarta.servlet.", "javax.servlet.", "jakarta.ws.rs.", "javax.ws.rs.",
        "org.springframework.web.", "org.springframework.http.",
    ],
    PERSISTENCE: [
        "jakarta.persistence.", "javax.persistence.", "org.hibernate.",
        "java.sql.", "javax.sql.", "org.mongodb.",
        "org.springframework.dao.", "org.springframework.jdbc.",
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
    FRAMEWORK: ["org.springframework."],
    // Only used to rule out MISPLACED_TYPE; it never produces violations.
    // The wildcard hides which java.net types are used, so it counts as network access.
    NETWORK_IO: ["java.net.http.", "java.net.HttpURLConnection", "java.net.Socket", "java.net.*"],
};

const NODE_IMPORT_PREFIXES: Record<ExternalImportGroup, readonly string[]> = {
    WEB: [
        "express", "fastify", "koa", "@hapi/", "hono", "next",
        "@nestjs/common", "@nestjs/platform-",
    ],
    PERSISTENCE: [
        "typeorm", "prisma", "@prisma/client", "mongoose", "sequelize",
        "drizzle-orm", "knex", "pg", "mysql2", "mongodb", "ioredis", "redis",
    ],
    SDK: [
        "@aws-sdk/", "aws-sdk", "@google-cloud/", "firebase-admin", "@azure/",
        "stripe", "mercadopago", "twilio", "@sendgrid/", "nodemailer",
        "kafkajs", "amqplib", "axios", "got",
    ],
    FRAMEWORK: ["@nestjs/"],
    // Only used to rule out MISPLACED_TYPE; it never produces violations.
    NETWORK_IO: ["http", "https", "net", "tls", "node:http", "node:https", "node:net", "node:tls", "undici"],
};

// Pagination types (Page, Pageable) are accepted in application and port signatures.
const JAVA_PERSISTENCE_EXCEPTION = "org.springframework.data.domain.";

function matchesPrefix(importName: string, prefix: string, language: ExternalRuleLanguage): boolean {
    if (language === "JAVA") {
        return importName.startsWith(prefix);
    }
    if (prefix.endsWith("/") || prefix.endsWith("-")) {
        return importName.startsWith(prefix);
    }
    return importName === prefix || importName.startsWith(`${prefix}/`);
}

export function matchesImportGroups(
    importName: string,
    groups: readonly ExternalImportGroup[],
    language: ExternalRuleLanguage = "JAVA",
): boolean {
    const table = language === "NODE" ? NODE_IMPORT_PREFIXES : JAVA_IMPORT_PREFIXES;
    return groups.some(
        (group) =>
            table[group].some((prefix) => matchesPrefix(importName, prefix, language)) &&
            !(
                language === "JAVA" &&
                group === "PERSISTENCE" &&
                importName.startsWith(JAVA_PERSISTENCE_EXCEPTION)
            ),
    );
}
