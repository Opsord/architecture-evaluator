# Stage 1: Build the Spring Boot fat JAR with Java 21
FROM eclipse-temurin:21-jdk-alpine AS builder

WORKDIR /app

# Copy Maven wrapper and pom.xml for dependency resolution
COPY backend/mvnw .
COPY backend/mvnw.cmd .
COPY backend/.mvn .mvn
COPY backend/pom.xml .

# Make Maven wrapper executable
RUN chmod +x mvnw

# Download dependencies (cached if pom.xml doesn't change)
RUN ./mvnw dependency:go-offline -B

# Copy source code and package application
COPY backend/src src
RUN ./mvnw clean package -DskipTests -B

# Stage 2: Build the TypeScript / JavaScript auxiliary AST extractor bundle
FROM node:22-alpine AS extractor-builder

WORKDIR /extractor
COPY analyzers/ts-extractor/package.json ./
COPY analyzers/ts-extractor/src ./src
RUN npm install --no-audit --no-fund && npm run build

# Stage 3: Lightweight non-root runtime with JRE 21 + Node.js for TS/JS extraction
FROM eclipse-temurin:21-jre-alpine AS runtime

WORKDIR /app

RUN apk add --no-cache nodejs \
    && addgroup -S app && adduser -S app -G app

# Copy packaged JAR and TS/JS extractor bundle
COPY --chown=app:app --from=builder /app/target/architecture_evaluator_backend-*.jar /app/app.jar
COPY --chown=app:app --from=extractor-builder /extractor/dist/ts-extractor.cjs /app/analyzers/ts-extractor.cjs

ENV ARCHEV_NODE_EXTRACTOR_SCRIPT_PATH=/app/analyzers/ts-extractor.cjs

USER app

# Expose the port that Spring Boot uses (default 8080)
EXPOSE 8080

# Health check using 127.0.0.1 to avoid Alpine IPv6 resolution issues
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=5 \
    CMD wget -qO- http://127.0.0.1:8080/actuator/health | grep -q '"status":"UP"' || exit 1

# Run the application
CMD ["java", "-jar", "/app/app.jar"]
