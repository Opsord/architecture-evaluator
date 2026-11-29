# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two primary audiences with equal weight:

- **Java / Spring Boot developers and tech leads** auditing existing monolithic codebases to spot architectural smells, coupling hotspots, and technical debt quickly.
- **Software engineering students, educators, and researchers** evaluating object-oriented software metrics and layered/hexagonal architecture in academic projects.

## Product Purpose

ArchEv is a stateless full-stack static analysis web application that evaluates the architectural quality and maintainability of monolithic Java / Spring Boot applications and visualizes the results in an interactive 3D WebGL dashboard.

A session succeeds when a user uploads an archive or pastes a GitHub repository URL and immediately inspects architectural layers, object-oriented metrics, and inter-class dependencies in 3D without configuration overhead or manual metric-table crunching.

## Positioning

Zero-setup, stateless 3D architectural visualization by Spring Boot layer with interactive dependency inspection—unlike heavyweight static-analysis platforms (such as SonarQube) or raw metric tables, ArchEv requires no database, no login, and no project configuration: upload a `.zip`/`.tar` or provide a public GitHub URL and see architectural smells right away.

## Operating Context

- **Ingestion workflows:** Upload `.zip` or `.tar` project archives (up to 150 MB), analyze public GitHub repositories via HTTPS URL (`main` with `master` fallback), or analyze a local directory path in development (`dev` profile).
- **Navigation and session model:** Single-page web app with in-memory views (`home`, `instructions`, `load`, `dashboard`). Analysis results live in browser memory for the current session and are not persisted across page refreshes.
- **3D inspection workflow:** Classes are parsed via Java 21 AST (JavaParser), classified into Spring Boot layers (`Entity`, `Document`, `Repository`, `Service`, `Controller`, `Test`, `Other`), and rendered as 3D blocks encoding size (LOC, methods, attributes, statements), complexity (McCabe CC), coupling/instability ($C_a$, $C_e$, $I$), and cohesion (LCOM1–LCOM5). Selecting a class highlights incoming, outgoing, and bidirectional dependencies and opens a detailed metrics panel; dependency visibility supports `Auto`, `All`, `Violations` (Hexagonal view), and `Selected`.
- **Deployment environments:** Local development via Vite (`http://localhost:5173`) proxying `/api/orchestrator` to Spring Boot (`:8080`), or full-stack Docker Compose behind Nginx on port `80`.

## Capabilities and Constraints

- **Stateless architecture:** No user accounts, no authentication, and no runtime database. Uploaded archives and cloned repositories are extracted into isolated temporary directories and cleaned up after analysis.
- **Target scope:** Exclusive focus on static structural analysis of monolithic Java / Spring Boot applications (Maven `pom.xml` and Gradle `build.gradle` / `build.gradle.kts`). No non-Java languages, no cross-service microservice aggregation, and no runtime/dynamic profiling.
- **Ingestion safety:** Enforces archive limits (150 MB upload cap, 300 MB extracted cap, 20 MB per entry, 10,000 entries, Zip Slip and symlink/hardlink protection) and returns RFC 7807 `ProblemDetail` errors.
- **Frontend boundaries:** In-memory navigation (no React Router), no persisting the full analysis DTO in `localStorage`, and development mock dataset (`frontend/src/services/MockData/response-zip.json`) excluded from production builds.
- **Open / undecided:** UI language policy (Spanish, English, or bilingual) is not yet formally locked.

## Brand Commitments

- **Name:** ArchEv (Architecture Evaluator for Spring Boot Applications).
- **Identity asset:** Existing icon at `frontend/public/archev-icon.svg` (also built to `frontend/dist/archev-icon.svg`).

## Evidence on Hand

- **Interactive mock dataset (dev only):** `frontend/src/services/MockData/response-zip.json` for exploring the 3D dashboard without running a live backend analysis.
- **User manual:** `frontend/Manual ArchEv.pdf`.
- **Sample repository links:** `frontend/RepositoryLinks.txt`.
- **Performance test fixtures:** `backend/JMeter/ArchEv Performance Tests.jmx` and `backend/JMeter/PerformanceTest.csv`.
- **Absences (do not fabricate):** No customer testimonials, case studies, press quotes, pricing tiers, or production usage benchmarks exist.

## Product Principles

1. **Instant architectural insight over setup:** Keep ingestion frictionless—no accounts, no database, and no configuration required to go from repository to 3D map.
2. **Spatial clarity over raw tables:** Use the 3D layered map and selective dependency highlighting to make coupling, complexity, and cohesion smells legible at a glance.
3. **Dual-audience legibility:** Serve both practicing Spring Boot engineers and academic/didactic users—metrics and architectural terms must remain rigorous yet approachable.
4. **Honest scope and stateless simplicity:** Stay focused on monolithic Java / Spring Boot static analysis and clean, ephemeral sessions without creeping into persistence or multi-language sprawl.
