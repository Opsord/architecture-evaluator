#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
BACKEND_DIR="${REPO_ROOT}/backend"
RESOURCES_DIR="${REPO_ROOT}/desktop/src-tauri/resources"
BACKEND_OUT_DIR="${RESOURCES_DIR}/backend"
JRE_OUT_DIR="${RESOURCES_DIR}/jre"
JRE_ARCHIVE="${RESOURCES_DIR}/jre.tar.gz"
JRE_STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "${JRE_STAGE_DIR}"' EXIT

SKIP_MAVEN_BUILD=false
if [[ "${1:-}" == "--skip-maven-build" ]]; then
    SKIP_MAVEN_BUILD=true
fi

if [[ "${SKIP_MAVEN_BUILD}" == "false" ]]; then
    echo "[prepare-backend] Building Spring Boot Fat JAR..."
    (
        cd "${BACKEND_DIR}"
        chmod +x ./mvnw
        ./mvnw clean package -DskipTests -B
    )
fi

shopt -s nullglob
JARS=()
for f in "${BACKEND_DIR}"/target/architecture_evaluator_backend-*.jar; do
    base="$(basename "$f")"
    if [[ "$base" != *-plain.jar && "$base" != *-sources.jar && "$base" != *-javadoc.jar ]]; then
        JARS+=("$f")
    fi
done
shopt -u nullglob

if [[ "${#JARS[@]}" -ne 1 ]]; then
    echo "Error: Expected exactly 1 runnable backend JAR in ${BACKEND_DIR}/target, found ${#JARS[@]}" >&2
    exit 1
fi

mkdir -p "${BACKEND_OUT_DIR}"
cp -f "${JARS[0]}" "${BACKEND_OUT_DIR}/app.jar"
echo "[prepare-backend] Copied $(basename "${JARS[0]}") -> ${BACKEND_OUT_DIR}/app.jar"

rm -rf "${JRE_OUT_DIR}" "${JRE_ARCHIVE}"

JLINK_MODULES="java.base,java.logging,java.xml,java.sql,java.desktop,java.management,java.naming,java.instrument,java.security.jgss,jdk.unsupported,jdk.crypto.ec,jdk.charsets"

echo "[prepare-backend] Generating custom JRE 21 via jlink..."
jlink \
    --add-modules "${JLINK_MODULES}" \
    --strip-debug \
    --no-man-pages \
    --no-header-files \
    --compress=zip-6 \
    --output "${JRE_STAGE_DIR}/jre"

chmod +x "${JRE_STAGE_DIR}/jre/bin/java"
if [[ -f "${JRE_STAGE_DIR}/jre/lib/jspawnhelper" ]]; then
    chmod +x "${JRE_STAGE_DIR}/jre/lib/jspawnhelper"
fi

echo "[prepare-backend] Archiving custom JRE into ${JRE_ARCHIVE}..."
tar -czf "${JRE_ARCHIVE}" -C "${JRE_STAGE_DIR}/jre" .

EXTRACTOR_DIR="${REPO_ROOT}/analyzers/ts-extractor"
ANALYZERS_OUT_DIR="${RESOURCES_DIR}/analyzers"
if [[ ! -f "${EXTRACTOR_DIR}/package.json" ]]; then
    echo "Error: Expected ts-extractor package.json not found at ${EXTRACTOR_DIR}" >&2
    exit 1
fi

echo "[prepare-backend] Building standalone Node SEA TypeScript extractor..."
(
    cd "${EXTRACTOR_DIR}"
    pnpm install
    pnpm run build:sea
)
SEA_BIN="${EXTRACTOR_DIR}/dist/ts-extractor"
if [[ ! -f "${SEA_BIN}" ]]; then
    echo "Error: Expected standalone extractor not found at ${SEA_BIN}" >&2
    exit 1
fi
rm -rf "${ANALYZERS_OUT_DIR}"
mkdir -p "${ANALYZERS_OUT_DIR}"
cp -f "${SEA_BIN}" "${ANALYZERS_OUT_DIR}/ts-extractor"
chmod +x "${ANALYZERS_OUT_DIR}/ts-extractor"
echo "[prepare-backend] Copied ts-extractor -> ${ANALYZERS_OUT_DIR}/ts-extractor"

echo "[prepare-backend] Done. Resources ready in ${RESOURCES_DIR}"
