# Mejoras del analizador hexagonal: guía de implementación

Guía para corregir la detección de violaciones hexagonales de ArchEv. La implementan **dos agentes en paralelo**: backend (sección 5) y frontend (sección 6). Ambos deben leer también las secciones 1 a 4. Los números de línea cambian: localiza por nombre de símbolo.

## 1. Contexto

Se contrastó el reporte de un backend real (Java 21, Spring Boot, hexagonal + DDD, unas mil clases) con una revisión manual.

| Resultado | Valor |
|---|---|
| Violaciones reportadas | 31, en 19 clases |
| Dependencias inexistentes | 0 |
| Fugas serias / menores | 9 / 9 |
| Clases mal ubicadas, para las que "crear un puerto" es mal consejo | 13 |
| Clases con rol equivocado | 34: 17 de `domain` (P1) y 17 de `application` (16 por P2 y 1 por P3) |
| Violaciones omitidas por rol equivocado | 2 |
| Clases con framework o SDK filtrado, no reportadas | 16, más 3 de `domain` con Spring |

La extracción de dependencias funciona bien. Fallan la clasificación de roles, el alcance de las reglas y la utilidad de las recomendaciones.

| Id | Problema | Paquete |
|---|---|---|
| P1 | `domain/services` se clasifica como APPLICATION | Backend |
| P2 | `application/listeners` se clasifica como DRIVING_ADAPTER y queda exento | Backend |
| P3 | `@Schema` de Swagger se confunde con el de Mongoose | Backend |
| P4 | Las dependencias externas no generan violaciones | Frontend |
| P5 | Todas las violaciones reciben el mismo consejo y peso | Frontend |
| P7 | La lógica de roles está duplicada en el frontend | Frontend |
| P8 | El reporte no permite juzgar su fiabilidad | Frontend, con datos del backend |
| P6, P9 | Módulos DDD y archivo de configuración | **Diferidos** (sección 8): no implementar |

> El proyecto analizado es privado. No incluyas nombres, rutas ni código de clientes en este repositorio. Usa ejemplos sintéticos con `com.acme`.

## 2. Reglas para ambos agentes

**Archivos del dueño con cambios sin confirmar. No los edites, reviertas, formatees ni confirmes:**

- `backend/.../orchestrator/controllers/OrchestratorController.java`
- `backend/.../orchestrator/services/`: `OrchestratorService`, `ProjectIngestionService`, `AnalysisCancelledException`, `AnalysisJobService`, `AnalysisProgressListener`
- `backend/.../orchestrator/instances/AnalysisJobStatusDTO.java`
- `backend/src/test/.../orchestrator/`: `OrchestratorControllerTest`, `AnalysisJobServiceTest`
- `frontend/src/components/`: `Layout.tsx`, `Layout.test.tsx`, `GlobalAnalysisBanner.tsx`
- `frontend/src/context/`: `AnalysisContext.tsx`, `AnalysisContext.test.tsx`
- `frontend/src/pages/ProjectLoad/**`
- `frontend/src/services/`: `api.ts`, `folderZipper.ts`

Antes de empezar, ejecuta `git status --short`. Si un archivo que necesitas ya aparece modificado y no es tuyo, detente y avisa.

**Otras restricciones:**

- Cada agente edita solo los archivos de su paquete. Nadie hace commit, `stash`, `reset` ni `checkout`.
- No agregues endpoints, persistencia ni código fuente a la respuesta JSON.
- Mantén el recorrido de clases y dependencias en O(n).
- El extractor TypeScript (`analyzers/`) y `desktop/` no se modifican. El `app.jar` de escritorio es un artefacto ignorado por git; el dueño lo regenera al publicar.
- Los textos visibles van en inglés, tal como aparecen en esta guía.

## 3. Mapa del código

Prefijo backend: `backend/src/main/java/io/github/opsord/architecture_evaluator_backend/modules/api/`.
Prefijo frontend: `frontend/src/pages/DashboardV2/components/canvas/layouts/`.

| Responsabilidad | Ubicación |
|---|---|
| Rol, pureza y puertos | `processor/services/parts/ArchitecturalSignalsService.java`: `analyzeSignals`, `resolveHexagonalRole`, `isDomainPure`, `isPortInterface` |
| Segunda pasada con el grafo | mismo archivo: `refineSignalsWithProjectGraph` |
| Capa por anotación (Java) | `parser/services/class_instance/ClassVisitor.java`: `setAnnotationsAndLayer` |
| Capa por decorador, nombre o carpeta (TS) | `analyzers/ts-extractor/src/layerClassifier.ts` (solo lectura) |
| Categoría de imports | `processor/services/parts/ImportClassifierService.java` |
| Rol en el frontend y regla de aristas | `shared.ts`: `inferHexagonalRole`, `isHexagonalViolation` |
| Anillos | `concentricLayout.ts` |
| Reporte | `violationReport.ts` |

- `isHexagonalViolation` lo usan el reporte y `DependencyLinesLayer`.
- `inferHexagonalRole` lo usan el layout concéntrico, `ProcessedClassInfoCard` y `suggestDefaultLayout`.
- **Dirección de las aristas:** en `DependencyEdge`, `target` **depende de** `source`. El infractor es `target`.

## 4. Contrato entre backend y frontend

Es fijo: si un agente necesita cambiarlo, debe avisar antes. Todos los campos nuevos son **opcionales en el frontend**, porque los análisis guardados en IndexedDB no los tienen.

```ts
type HexagonalLayer = "DOMAIN" | "APPLICATION" | "INFRASTRUCTURE";

type RoleSource =
    | "ANNOTATION"      // evidencia: "@RestController"
    | "LAYER_TYPE"      // evidencia: "JpaRepository" o "SERVICE"
    | "PORT_RULE"       // evidencia: segmento o sufijo, p. ej. "ports" o "Port"
    | "EXPLICIT_LAYER"  // evidencia: segmento, p. ej. "domain"
    | "PACKAGE_HINT"    // evidencia: segmento débil, p. ej. "services"
    | "PURITY"          // DOMAIN solo porque no usa frameworks; sin evidencia
    | "GRAPH"           // evidencia: "implements inbound port", etc.
    | "NONE";           // UNKNOWN; sin evidencia

interface ArchitecturalSignals {
    hexagonalRole?: HexagonalRole | null; // sin cambios
    domainPure: boolean;                  // sin cambios
    port: boolean;                        // sin cambios
    explicitLayer?: HexagonalLayer | null;
    roleSource?: RoleSource | null;
    roleEvidence?: string | null;
}

interface ProcessedClassInstance {
    // classInstance y classAnalysisInstance, sin cambios
    filePath?: string | null; // relativo a la raíz del proyecto, con "/"
}
```

- El backend decide **roles y su motivo**. El frontend decide **violaciones, severidad y textos**.
- El backend siempre envía `roleSource`. Si falta, el análisis es de una versión anterior.
- Jackson ya omite los nulos (`non_null`).

## 5. Paquete backend: P1, P2, P3 y datos para P8

### 5.1 Archivos

| Archivo | Cambio |
|---|---|
| `ArchitecturalSignalsService.java` | Algoritmo de 5.3 a 5.5 |
| `processor/dto/parts/ArchitecturalSignalsDTO.java` | `explicitLayer`, `roleSource`, `roleEvidence` |
| `processor/dto/parts/HexagonalLayer.java`, `RoleSource.java` | Enums nuevos |
| `processor/dto/ProcessedClassInstance.java` | `filePath` |
| `processor/services/FileAnalysisService.java` | Copiar `FileInstance.filePath`, con `\` cambiado por `/`, en los dos métodos de análisis |
| `parser/instances/class_instance/ClassInstance.java` | `methodAnnotations`, con `@JsonIgnore` |
| `ClassVisitor.java` | Rellenar `methodAnnotations` y exponer la comprobación de supertipos Spring Data |

No cambies la firma de `analyzeSignals(classInstance, classifiedDependencies)` ni los constructores de estos servicios: varias pruebas dependen de ellos.

### 5.2 Causas confirmadas

- **P1:** `resolveHexagonalRole` evalúa `service(s)` antes que `domain`, y `extractPackageSegments` devuelve un `Set` sin orden.
- **P2:** `listener(s)` está en `EXPLICIT_DRIVING_SEGMENTS`, evaluado antes que `application`. Un adaptador puede depender de todo, así que esas clases no se analizan.
- **P2, oculta:** solo se leen anotaciones del tipo. `@KafkaListener` suele ir en el método y hoy no se detecta.
- **P3:** `normalizeAnnotations` conserva el nombre simple, y `"Schema"` está en `DRIVEN_ANNOTATIONS` y `FRAMEWORK_ANNOTATIONS`.
- **TypeScript:** `layerAnnotation` puede venir solo del nombre o la carpeta. `src/domain/entities/order.ts` recibe ENTITY y termina como DRIVEN_ADAPTER.
- **Direcciones:** la primera pasada solo reconoce `in`/`out`; la segunda también `input`/`output`.

### 5.3 Algoritmo de la primera pasada

Usa una `List` ordenada de segmentos en minúsculas.

```
EXPLICIT = domain | application | infrastructure, infra, adapter, adapters
L = último segmento EXPLICIT del paquete (el más interno), o ninguno
explicitLayer = DOMAIN | APPLICATION | INFRASTRUCTURE según L, o null

Evidencia fuerte:
  driving: anotación de clase en DRIVING_ANNOTATIONS, o KafkaListener,
           RabbitListener o JmsListener en un método
  driven:  anotación de clase en DRIVEN_ANNOTATIONS;
           layerAnnotation ENTITY o DOCUMENT junto con una anotación
           Entity, Document, Schema, Table o Model;
           supertipo Spring Data (JpaRepository, MongoRepository, etc.)

1. layerAnnotation = TESTING  → TESTING
2. evidencia fuerte driving   → DRIVING_ADAPTER
3. evidencia fuerte driven    → DRIVEN_ADAPTER
4. es puerto (5.4)            → PORT
5. L = domain                 → DOMAIN
   L = application            → APPLICATION
   L = infraestructura        → la primera condición que se cumpla:
       layerAnnotation CONTROLLER                      → DRIVING_ADAPTER
       layerAnnotation REPOSITORY, ENTITY o DOCUMENT   → DRIVEN_ADAPTER
       out, output o EXPLICIT_DRIVEN_SEGMENTS          → DRIVEN_ADAPTER
       in, input o EXPLICIT_DRIVING_SEGMENTS           → DRIVING_ADAPTER
       TECH_DRIVING_SEGMENTS                           → DRIVING_ADAPTER
       ninguna                                         → DRIVEN_ADAPTER
6. sin L → orden actual sin cambios: layerAnnotation, segmentos
           driven, driving, web, aplicación, dominio, pureza, UNKNOWN
```

- En el paso 5, para infraestructura, mira solo los segmentos posteriores al primer segmento de infraestructura que siga al último `domain` o `application`. En `infrastructure.adapters.input.rest` son `adapters`, `input` y `rest`.
- `app`, `core`, `service(s)`, `model(s)`, `config` y `listener(s)` son pistas débiles: no fijan L. Así no cambian proyectos TypeScript o React con `src/services`, `src/models` o `src/app`.
- `@Service`, `@Component` e `@Injectable` no son evidencia fuerte: no sacan a una clase de `domain`.
- **No** incluyas `@Scheduled` en métodos: eximiría del análisis a servicios de aplicación completos.
- **P3:** quita `"Schema"` de `DRIVEN_ANNOTATIONS` y `FRAMEWORK_ANNOTATIONS`. El extractor TypeScript ya asigna DOCUMENT a `@Schema`, y la impureza sale de sus imports. No separes conjuntos por lenguaje. `Module`, `Table`, `Injectable` y `Document` no cambian.

**Decisión: `@Entity` dentro de `domain` sigue siendo DRIVEN_ADAPTER.** La anotación prueba acoplamiento con persistencia. Lo mismo vale para cualquier evidencia fuerte, incluida `@Configuration`.

### 5.4 Regla de puerto

Solo para interfaces sin evidencia fuerte:

1. Si `layerAnnotation` es REPOSITORY o CONTROLLER y L no es `domain` ni `application` → no es puerto (como hoy).
2. Algún segmento `port`, `ports` o `spi` → puerto.
3. L es infraestructura → no es puerto.
4. Nombre terminado en `Port`, `UseCase` o `Gateway` → puerto.
5. Nombre terminado en `Repository`:
   - con L `domain` o `application` → puerto, **aunque no sea puro**. Si importa `Page`, sigue siendo un puerto;
   - sin L → condición actual: puro y con una pista de dominio o aplicación.

### 5.5 Segunda pasada

**Paso 0, nuevo: paquete raíz engañoso** (p. ej. `com.company.domain.app.orders...`).

1. Calcula el prefijo común de los paquetes de las clases que no son TESTING, ignorando paquetes vacíos.
2. Si contiene un segmento EXPLICIT y después de él aparecen al menos **dos capas explícitas distintas** en el proyecto, recalcula puerto, rol y capa de todas las clases usando solo los segmentos posteriores al prefijo.
3. En otro caso no hagas nada. Así un módulo Maven que solo contiene `domain` conserva su capa.

**Pasada 1 (dirección de puertos):** al omitir interfaces, sustituye la comprobación de `layerAnnotation` REPOSITORY/CONTROLLER por el criterio de 5.4, punto 1. El resto no cambia.

**Pasada 2 (promoción a APPLICATION):** hoy desharía P1. No promuevas una clase con `explicitLayer = DOMAIN`, salvo que haya un segmento `application` antes de ese `domain` (patrón `application.domain.service`). Conserva la promoción en los demás casos.

Cuando esta fase cambie el rol, usa `roleSource = GRAPH`. Evidencias: `implements inbound port`, `implemented by driven adapter`, `used by driving adapter` o `used by application or domain`. Si la dirección sale del paquete, usa `PORT_RULE` con el segmento.

**Limitación aceptada:** en un proyecto cuya raíz es `com.acme.application` y que no es hexagonal, una clase sin anotar en `repository` quedará APPLICATION.

### 5.6 Pruebas

En `ArchitecturalSignalsServiceTest`. "Falla hoy" indica las que deben escribirse primero y fallar.

| Clase | Resultado | Falla hoy |
|---|---|---|
| `com.acme.orders.domain.services.PricingService` | `DOMAIN`, `EXPLICIT_LAYER` | Sí |
| La misma, con `@Service`, capa SERVICE e import de Spring | `DOMAIN`, `domainPure = false` | Sí |
| La misma, implementando `application.ports.input.PricePort` | Sigue `DOMAIN` tras la segunda pasada | Sí |
| `com.acme.orders.application.domain.service.SendService`, que implementa un puerto de entrada | `APPLICATION` tras la segunda pasada | No |
| `com.acme.orders.application.services.OrderService` | `APPLICATION` | No |
| `com.acme.orders.application.listeners.OrderCreatedListener` | `APPLICATION` | Sí |
| La misma, con `KafkaListener` en `methodAnnotations` | `DRIVING_ADAPTER` | No |
| `com.acme.orders.infrastructure.listeners.OrderQueueListener` | `DRIVING_ADAPTER` | No |
| `com.acme.orders.application.dto.OrderDto` con `@Schema` | `APPLICATION`, `domainPure = true` | Sí |
| `src.orders.schemas`, `@Schema`, capa DOCUMENT | `DRIVEN_ADAPTER` | No |
| `src.domain.entities`, capa ENTITY, sin anotación | `DOMAIN` | Sí |
| `src.domain.repositories`, interfaz `OrderRepository`, capa REPOSITORY | Puerto | Sí |
| `src.infrastructure.http`, capa CONTROLLER, sin anotación | `DRIVING_ADAPTER` | No |
| `src.services`, capa SERVICE | `APPLICATION` | No |
| `com.acme.services.OrderService` | `APPLICATION` | No |
| `com.acme.domain.orders.infrastructure.jpa.OrderJpaEntity` | `DRIVEN_ADAPTER` | No |
| `com.acme.orders.domain.model.Order` con `@Entity` | `DRIVEN_ADAPTER` | No |
| `infrastructure.adapters.output.rest.PaymentClient` | `DRIVEN_ADAPTER` | Sí |
| `infrastructure.adapters.input.messaging.OrderConsumer` | `DRIVING_ADAPTER` | Sí |
| `com.acme.orders.domain.repositories.OrderRepository`, interfaz impura | Puerto | Sí |
| `application.ports.input.CreateOrderCommand`, record | `APPLICATION` | No |
| Raíz `com.company.domain.app` con `orders.application`, `orders.infrastructure` y `orders.service.X` | `X` es `APPLICATION` tras la segunda pasada | No |
| Proyecto con solo `com.acme.domain.model` y `com.acme.domain.services` | Todas `DOMAIN` | Sí |

Además:

- **`ClassVisitorTest`:** `@KafkaListener` en un método aparece en `methodAnnotations` y no en `annotations`.
- **`FileAnalysisServiceTest`:** `filePath` se copia con `/`.
- **`DomainPipelineIntegrationTest`:** proyecto hexagonal sintético con un servicio de dominio, un caso de uso, un listener con `@KafkaListener` en el método, un puerto de salida, un adaptador JPA y un DTO con `@Schema`. Verifica rol, `roleSource` y `filePath`.

Las pruebas actuales de roles deben pasar **sin modificarlas**.

### 5.7 Verificación

```bash
# Desde backend/ (en Windows: mvnw.cmd)
./mvnw test
```

## 6. Paquete frontend: P7, P5, P4 y P8, en ese orden

No necesita el backend terminado: las pruebas usan fixtures con los campos del contrato.

### 6.1 Archivos

| Archivo | Cambio |
|---|---|
| `src/types/analysis/ArchitecturalSignals.ts`, `src/types/ProcessedClassInstance.ts` | Contrato (sección 4) |
| `layouts/types.ts` | `explicitLayer?` en `CubeRingInfo` |
| `layouts/shared.ts`, `layouts/concentricLayout.ts` | P7 |
| `layouts/externalDependencyRules.ts` | Nuevo: prefijos de 6.4 |
| `layouts/violationReport.ts`, `layouts/index.ts` | P4, P5, P8 y exportación de tipos |
| `canvas/LayerLabelsOverlay.tsx`, `legend/DashboardLegend.tsx` (en `DashboardV2/components/`), `src/pages/Instructions/index.tsx` | Interfaz (6.6) |
| `src/test/fixtures.ts` | Opciones `domainPure`, `explicitLayer`, `roleSource`, `annotations`, `superClasses`, `classifiedDependencies`, `filePath` |
| `layouts.test.ts`, `violationReport.test.ts`, `LayerLabelsOverlay.test.tsx` | Pruebas |
| `frontend/AGENTS.md` | Corregir la frase que dice que no hay script de pruebas |

### 6.2 P7: el backend es la única fuente de roles

**`inferHexagonalRole`:**

1. TESTING, como hoy.
2. Si el backend envió un rol, **incluido `UNKNOWN`**, úsalo. Hoy `UNKNOWN` se recalcula.
3. Si falta (`null` o `undefined`), conserva la heurística actual como ruta heredada. No le agregues las reglas de la sección 5. Su único cambio es el valor final, hoy siempre `DOMAIN`: `DOMAIN` si hay un segmento `domain`, `model(s)`, `core`, `entity`, `entities` o `valueobject`; si no, `UNKNOWN`.

La ruta heredada es necesaria: `response-zip.json` y los análisis antiguos no traen roles.

**`concentricLayout.ts`:** las clases `UNKNOWN` se dibujan en el anillo 0 y conservan `role: "UNKNOWN"`. Hay cuatro puntos, y omitir uno las hace desaparecer o las vuelve a marcar como dominio:

- la conversión de `UNKNOWN` a `DOMAIN` en `computeConcentricLayout`;
- el caso `default` de `assignRoleToSector`;
- `domainCount`;
- `domainItems`, en la rama sin sectores.

`addCubeToConcentricScene` copia `explicitLayer` a `ringByCubeId`.

**`isHexagonalViolation`:** antes de las reglas actuales, devuelve `false` si alguno de los extremos tiene rol `UNKNOWN`. En el caso dominio → puerto de entrada, devuelve `false` si el puerto tiene `explicitLayer = "DOMAIN"`. `DependencyLinesLayer` hereda ambos cambios sin editarse.

### 6.3 P5: tipo, severidad y recomendación

```ts
type ViolationSeverity = "HIGH" | "MEDIUM" | "LOW";
type ViolationKind =
    | "PERSISTENCE_LEAK" | "CONFIG_LEAK" | "MISPLACED_TYPE" | "ADAPTER_DEPENDENCY"
    | "INWARD_RULE" | "EXTERNAL_DEPENDENCY" | "LAYER_ORDER";
```

Si el destino está en el **anillo 3**, usa el primer `kind` que se cumpla:

| Orden | `kind` | Condición en el destino | Severidad |
|---|---|---|---|
| 1 | `PERSISTENCE_LEAK` | Anotación `Entity`, `Document`, `Repository`, `Embeddable` o `MappedSuperclass`, o capa ENTITY, DOCUMENT o REPOSITORY | HIGH |
| 2 | `CONFIG_LEAK` | `Configuration` o `ConfigurationProperties` | MEDIUM |
| 3 | `MISPLACED_TYPE` | Ver abajo | LOW |
| 4 | `ADAPTER_DEPENDENCY` | Cualquier otro caso | HIGH |

En los demás casos:

| Regla | `kind` | Severidad |
|---|---|---|
| `HEX_DOMAIN_TO_APPLICATION`, `HEX_DOMAIN_TO_INBOUND_PORT` | `INWARD_RULE` | HIGH |
| Reglas externas (6.4) | `EXTERNAL_DEPENDENCY` | Según la regla |
| `LAYER_REVERSE_DEPENDENCY` | `LAYER_ORDER` | MEDIUM |

Compara anotaciones por nombre simple: pueden venir con paquete.

**`MISPLACED_TYPE` exige todo esto.** `domainPure` no basta: un cliente de pagos sin anotaciones también es "puro", y para él sí conviene un puerto.

- El proyecto es Java (`language` ausente cuenta como Java).
- `domainPure === true`.
- `superClasses` e `implementedInterfaces` están vacíos.
- Ningún import coincide con `WEB`, `PERSISTENCE`, `SDK` ni `NETWORK_IO` (6.4).
- Ninguna de sus `classDependencies` tiene rol de adaptador. Consulta un mapa de roles de **todo el proyecto**, construido una vez, para que el filtro de módulo no cambie el resultado.

Una `@Configuration` usada solo por sus constantes queda como `CONFIG_LEAK`: no se registra qué miembro se usa.

**Textos.** Si el `kind` es uno de los tres primeros, sustituye la recomendación de la regla:

| `kind` | `remediationHint` |
|---|---|
| `PERSISTENCE_LEAK` | `Depend on an outbound port that exposes domain types, and keep persistence types inside the adapter.` |
| `CONFIG_LEAK` | `Inject a small typed object with only the values this class needs instead of the configuration class.` |
| `MISPLACED_TYPE` | `This class is probably misplaced: it has no framework, SDK or adapter dependencies. Confirm it holds no infrastructure details, then move it to Domain, Application or a shared module. Do not create a port for it.` |

Los demás conservan los textos actuales de `classifyHexagonalViolation` y `classifyLayerViolation`.

### 6.4 P4: dependencias externas

**Causa:** las reglas solo recorren aristas entre clases del proyecto. `classifiedDependencies` ya llega al frontend, pero no se usa.

**Prefijos**, en `externalDependencyRules.ts`:

```ts
WEB = ["jakarta.servlet.", "javax.servlet.", "jakarta.ws.rs.", "javax.ws.rs.",
  "org.springframework.web.", "org.springframework.http."]

PERSISTENCE = ["jakarta.persistence.", "javax.persistence.", "org.hibernate.",
  "java.sql.", "javax.sql.", "org.springframework.dao.", "org.springframework.jdbc.",
  "org.springframework.orm.", "org.springframework.data."]
// Excepción: "org.springframework.data.domain." (Page, Pageable) no es PERSISTENCE

SDK = ["software.amazon.awssdk.", "com.amazonaws.", "com.google.cloud.",
  "com.google.firebase.", "com.azure.", "com.stripe.", "com.mercadopago.",
  "com.paypal.", "com.twilio.", "com.sendgrid.", "jakarta.mail.", "javax.mail.",
  "org.springframework.mail.", "io.minio.", "okhttp3.", "retrofit2.",
  "org.apache.kafka.", "org.springframework.kafka.", "org.springframework.amqp.",
  "org.springframework.jms."]

SPRING = ["org.springframework."]

// Solo para descartar MISPLACED_TYPE; no genera violaciones
NETWORK_IO = ["java.net.http.", "java.net.HttpURLConnection", "java.net.Socket"]
```

| Regla | Rol | Prefijos | Severidad | `ruleTitle` |
|---|---|---|---|---|
| `HEX_DOMAIN_USES_FRAMEWORK` | `DOMAIN` | SPRING, WEB, PERSISTENCE, SDK | HIGH | `Domain uses a framework or SDK` |
| `HEX_APPLICATION_USES_SDK` | `APPLICATION` | SDK | HIGH | `Application uses an external SDK` |
| `HEX_APPLICATION_USES_WEB_OR_PERSISTENCE` | `APPLICATION` | WEB, PERSISTENCE | MEDIUM | `Application uses web or persistence types` |
| `HEX_PORT_EXPOSES_FRAMEWORK` | Los tres roles de puerto | WEB, PERSISTENCE, SDK | HIGH | `Port exposes framework types` |

| Regla | `remediationHint` |
|---|---|
| `HEX_DOMAIN_USES_FRAMEWORK` | `Keep Domain free of frameworks: register the class as a bean from configuration, or move the technical code to an adapter behind an outbound port.` |
| `HEX_APPLICATION_USES_SDK` | `Hide the SDK behind an outbound port and call it only from an adapter.` |
| `HEX_APPLICATION_USES_WEB_OR_PERSISTENCE` | `Pass plain values or application DTOs into the use case and handle web or persistence types in adapters.` |
| `HEX_PORT_EXPOSES_FRAMEWORK` | `Use domain types or port-level DTOs in the port signature.` |

**Condiciones:**

- Solo proyectos Java, con el mismo criterio de 6.3 (`language` ausente cuenta como Java). En NestJS, `@Injectable` equivale a `@Service` y generaría ruido.
- Solo clases con `roleSource`. Los roles heredados no son fiables para estas reglas.
- Excluye `roleSource = "PURITY"`: esa clase no declara ser dominio.
- Revisa todas las categorías de `classifiedDependencies` y filtra **por prefijo**. `jakarta.*` se clasifica como `JAVA_STANDARD`, y `EXTERNAL_KNOWN` solo significa "declarado en el build". El campo puede faltar.
- Una violación por par (clase, regla), con todos los imports como evidencia.
- La lista prohibida es la única referencia. `@Service`, `@Transactional`, `@Cacheable`, `@Value`, eventos de Spring, validación, Lombok y logging se permiten en aplicación porque no aparecen en ella.

**Cómo representarla:** `dependsOn` es obligatorio y la interfaz lo usa sin comprobar. Usa un extremo sintético a partir del primer import en orden alfabético:

```ts
edgeKey: `external:${cubeId}:${ruleId}`
dependsOn: { id: `external:${firstImport}`, name: simpleName, qualifiedName: firstImport,
             packageName: importPackage, zone: "External", role: "EXTERNAL" }
```

### 6.5 P8: reporte v2

Conserva todos los campos actuales y añade:

```ts
interface ViolationDependency {
    severity: ViolationSeverity;
    kind: ViolationKind;
    evidence: { filePath?: string; imports: string[]; sharedFile: boolean };
}
interface ViolationReport {
    schemaVersion: 2;
    edgeViolationCount: number;
    externalViolationCount: number;   // la suma de ambos es totalViolations
    summaryBySeverity: Record<ViolationSeverity, number>;
    topTargets: { qualifiedName: string; count: number }[];
    coverage?: { totalClasses: number; byRole: Partial<Record<HexagonalRole, number>>;
                 unclassified: number; domainByPurityOnly: number };
    legacyRoles: boolean;
}
```

- **`evidence.filePath`:** archivo del infractor, si el backend lo envió.
- **`evidence.imports`:** en violaciones externas, los imports coincidentes. En aristas, los imports del infractor que coinciden con el destino: exacto, estático o comodín de su paquete. Puede quedar vacío, porque las clases del mismo paquete no necesitan import. No se incluye número de línea.
- **`evidence.sharedFile`:** `classCount + interfaceCount > 1`. Los imports son por archivo y no prueban qué clase los usa.
- **`topTargets`:** destinos del proyecto con 2 o más violaciones; máximo 10.
- **`coverage`:** solo en modo hexagonal, sin pruebas y dentro del filtro de módulo. `unclassified` cuenta `UNKNOWN`; `domainByPurityOnly` cuenta `DOMAIN` con `roleSource = "PURITY"`.
- **`legacyRoles`:** `true` en modo hexagonal si alguna clase que no es de prueba no tiene `roleSource`.
- **Orden de grupos:** severidad máxima, número de violaciones y nombre. **Dentro de cada grupo:** severidad, regla y nombre.

**Markdown.** Conserva las líneas actuales y añade:

```markdown
- **Severity:** 5 high, 2 medium, 1 low
- **Coverage:** 120 classes, 4 unclassified, 9 assumed Domain only because they use no framework
> Roles come from an older analysis. Re-run the analysis to apply the current rules.

## Most Repeated Targets
- `com.acme.infra.DateUtils`: 8 violations

- [HIGH] Depends on `...` (Adapters · DRIVEN_ADAPTER) — `HEX_APPLICATION_TO_ADAPTER` / `PERSISTENCE_LEAK`: <hint>
  - Evidence: `src/main/java/com/acme/OrderService.java`; imports `com.acme.infra.OrderEntity`
```

- El aviso solo aparece si `legacyRoles`.
- Omite la línea `Evidence` si no hay archivo ni imports.
- Con `sharedFile`, añade a la evidencia `(the file declares several types)`.
- Bajo cada infractor, si existe `roleSource`, añade `- Role reason: EXPLICIT_LAYER (domain)`.
- En "Rules Checked", modo hexagonal, reemplaza las tres líneas por:

```markdown
- **Domain (Ring 0)** may only depend on Domain, Outbound/generic Ports, or Inbound Ports declared in Domain. It must not use frameworks or SDKs.
- **Application (Ring 1)** and **Ports (Ring 2)** may not depend on **Adapters (Ring 3)**, web, persistence or SDK types.
- **Adapters (Ring 3)** may depend on any inner ring.
- Unclassified classes are not evaluated. Framework and SDK rules apply to Java projects only.
```

### 6.6 Interfaz

- **`LayerLabelsOverlay`:** muestra la severidad de cada violación, el número de clases sin clasificar y el aviso de `legacyRoles`. El contador sigue siendo `totalViolations`. Como las violaciones externas no tienen línea roja, desglosa bajo el total: `N between classes, M external`.
- **`DashboardLegend`:** `Outward ring (Hexagonal) / Reverse tier (Layers). External dependencies appear only in the report.`
- **Instructions, sección Hexagonal**, añade: `Also reports framework and SDK types used in Domain, Application or Ports, with a severity and a suggested fix.`

### 6.7 Pruebas

En `layouts.test.ts`:

| Caso | Resultado |
|---|---|
| Rol `UNKNOWN` del backend, con paquete `services` | `UNKNOWN` |
| Sin rol y paquete `com.acme.util`, capa OTHER | `UNKNOWN` |
| Clase `UNKNOWN`, con y sin sectores | Tiene cubo en el anillo 0 y rol `UNKNOWN` |
| `UNKNOWN` → adaptador | Sin violación |
| Dominio → puerto de entrada con `explicitLayer: "DOMAIN"` | Sin violación |
| Dominio → puerto de entrada con `explicitLayer: "APPLICATION"` o ausente | Violación |

En `violationReport.test.ts`:

| Dependencia | Resultado |
|---|---|
| Aplicación → `@Entity` | `PERSISTENCE_LEAK`, HIGH |
| Aplicación → `@Configuration` | `CONFIG_LEAK`, MEDIUM |
| Aplicación → utilidad pura en `infrastructure.utils` | `MISPLACED_TYPE`, LOW, con el texto de 6.3 |
| Aplicación → clase "pura" que importa `com.stripe.` | `ADAPTER_DEPENDENCY`, HIGH |
| Aplicación → clase pura que depende de un adaptador fuera del filtro de módulo | `ADAPTER_DEPENDENCY` |
| Aplicación → adaptador sin `domainPure` | `ADAPTER_DEPENDENCY` |
| Dominio → aplicación, con destino puro | `INWARD_RULE`, HIGH |
| Violación en modo capas | `LAYER_ORDER`, MEDIUM; `coverage` ausente |
| Dominio con dos imports de Spring | Una `HEX_DOMAIN_USES_FRAMEWORK` con dos imports |
| Dominio con `roleSource: "PURITY"` e import de SDK | Sin violación externa |
| Aplicación con `com.stripe.` | `HEX_APPLICATION_USES_SDK` |
| Aplicación con `jakarta.servlet.` | `HEX_APPLICATION_USES_WEB_OR_PERSISTENCE` |
| Aplicación con solo `@Service`, `@Transactional` y `Page` | Sin violación |
| Puerto con `Page` / con `HttpServletRequest` | Sin violación / `HEX_PORT_EXPOSES_FRAMEWORK` |
| Proyecto TypeScript con `@nestjs/common` en dominio | Sin violación externa |
| Clase sin `roleSource` ni `classifiedDependencies` | Sin error ni violación externa; `legacyRoles: true` |

**Pruebas existentes que cambian:** `schemaVersion` pasa a 2 en `violationReport.test.ts`, y `SAMPLE_REPORT` de `LayerLabelsOverlay.test.tsx` necesita los campos nuevos. En `LayerLabelsOverlay.test.tsx`, cubre también una violación externa. Las demás deben pasar sin modificarse.

### 6.8 Verificación

```bash
# Desde frontend/
pnpm run test
pnpm run lint
pnpm run build
```

## 7. Integración y resultado de referencia

Cuando ambos paquetes estén terminados, desde `backend/`:

```bash
./mvnw package -DskipTests
java -jar target/architecture_evaluator_backend-0.0.1-SNAPSHOT.jar --server.port=18099 --archev.local-analysis.enabled=true
curl -X POST -G --data-urlencode "projectPath=<ruta>" --compressed -o <archivo-fuera-del-repo>.json http://localhost:18099/api/orchestrator/analyze
```

Comprueba que cada clase trae `roleSource`, que el frontend abre el resultado y que un análisis guardado antes de este cambio sigue abriendo.

**Las cifras siguientes son una referencia, no un criterio de aceptación.** Explica cada diferencia y no ajustes las reglas para acercarte a ellas.

- **Violaciones entre clases:** de 31 a unas **33**. La simulación solo aplicó "la capa explícita decide"; no incluyó la segunda pasada ni las reglas nuevas para puertos.
- **Pueden desaparecer violaciones:** dominio → `domain.services` se reportaba como `HEX_DOMAIN_TO_APPLICATION` y era un falso positivo.
- **Violaciones externas:** unas **16** clases con tipos web, de persistencia o SDK, y **3** de dominio con Spring. Dependen de los prefijos de 6.4.

Que el total suba es esperable: antes había falsos negativos.

## 8. Diferido: no implementar

**P6, reglas entre módulos DDD**

- El prefijo anterior a la capa no identifica el módulo en paquetes por capas: `com.acme.domain.orders` y `com.acme.domain.billing` darían el mismo.
- Falta definir qué es código compartido. `shared.infrastructure` haría que casi todo fuera "entre módulos".
- Aplicación → infraestructura de otro módulo ya se reporta, y se contaría dos veces.
- `extractTopModuleKey` solo devuelve el primer segmento y no distingue submódulos.
- Una regla estricta de dominio → puerto de `application` necesitaría configuración (P9).

**P9, archivo `archev.config.json`**

- La carga por carpeta y el filtro de archivos comprimidos lo descartarían; admitirlo exige tocar `folderZipper.ts`, que tiene cambios del dueño.
- Es entrada no confiable: necesita esquema, límites de tamaño y no aceptar expresiones regulares.
- Conviene decidirlo después de medir el ruido de las reglas nuevas.

## 9. Terminado cuando

**Backend**

- [ ] Pasan las pruebas de 5.6 y las previas sin modificar.
- [ ] Ninguna clase en `domain` o `application` es adaptador solo por un subpaquete, por `@Schema` o por una capa sin anotación que la respalde.
- [ ] La segunda pasada no convierte clases de `domain` en APPLICATION, salvo `application.domain`.
- [ ] Cada clase lleva `roleSource`, y `filePath` usa `/`.

**Frontend**

- [ ] Pasan las pruebas de 6.7, el lint y la compilación.
- [ ] No se recalcula ningún rol enviado por el backend, incluido `UNKNOWN`.
- [ ] Ninguna clase `UNKNOWN` desaparece de la escena ni genera violaciones.
- [ ] Cada violación tiene severidad, `kind`, evidencia y una recomendación acorde con su destino.
- [ ] El reporte indica cuántas clases quedaron sin clasificar y abre análisis antiguos.

**Ambos**

- [ ] `git status --short` no muestra cambios nuevos en los archivos del dueño.
- [ ] P6 y P9 no se implementaron.
