package io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts;

import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.ClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.parts.JavaFileType;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.parts.LayerAnnotation;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.services.class_instance.ClassVisitor;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.ProcessedClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.ArchitecturalSignalsDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.HexagonalLayer;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.HexagonalRole;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.ImportCategory;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.RoleSource;
import org.springframework.stereotype.Service;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class ArchitecturalSignalsService {

    private static final String ANNOTATION_REPOSITORY = "Repository";
    private static final String ANNOTATION_ENTITY = "Entity";
    private static final String ANNOTATION_DOCUMENT = "Document";
    private static final String ANNOTATION_KAFKA_LISTENER = "KafkaListener";
    private static final String ANNOTATION_RABBIT_LISTENER = "RabbitListener";
    private static final String ANNOTATION_JMS_LISTENER = "JmsListener";
    private static final String SEGMENT_APPLICATION = "application";

    private static final Set<String> FRAMEWORK_ANNOTATIONS = Set.of(
            "Controller", "RestController", "ControllerAdvice", "RestControllerAdvice",
            "Service", ANNOTATION_REPOSITORY, "Component", "Configuration", "Bean",
            "SpringBootApplication", ANNOTATION_ENTITY, ANNOTATION_DOCUMENT, "Table", "Embeddable",
            "MappedSuperclass", "FeignClient", ANNOTATION_KAFKA_LISTENER, ANNOTATION_RABBIT_LISTENER,
            ANNOTATION_JMS_LISTENER, "Scheduled", "EnableWebSecurity", "WebFilter",
            "Injectable", "Module", "Resolver", "WebSocketGateway"
    );

    private static final Set<String> DRIVING_ANNOTATIONS = Set.of(
            "Controller", "RestController", "ControllerAdvice", "RestControllerAdvice",
            ANNOTATION_KAFKA_LISTENER, ANNOTATION_RABBIT_LISTENER, ANNOTATION_JMS_LISTENER,
            "Scheduled", "WebFilter", "Resolver", "WebSocketGateway"
    );

    private static final Set<String> DRIVEN_ANNOTATIONS = Set.of(
            ANNOTATION_REPOSITORY, ANNOTATION_ENTITY, ANNOTATION_DOCUMENT,
            "Configuration", "FeignClient", "EnableWebSecurity"
    );

    // @Scheduled is left out on purpose: it would exempt whole application services from the analysis
    private static final Set<String> DRIVING_METHOD_ANNOTATIONS = Set.of(
            ANNOTATION_KAFKA_LISTENER, ANNOTATION_RABBIT_LISTENER, ANNOTATION_JMS_LISTENER
    );

    // Names shared with other libraries (e.g. Swagger's @Schema): they count only with an ENTITY/DOCUMENT layer
    private static final Set<String> PERSISTENCE_LAYER_ANNOTATIONS = Set.of(
            ANNOTATION_ENTITY, ANNOTATION_DOCUMENT, "Schema", "Table", "Model"
    );

    private static final Set<String> INFRASTRUCTURE_IMPORT_PREFIXES = Set.of(
            "org.springframework.",
            "jakarta.persistence.",
            "javax.persistence.",
            "org.hibernate.",
            "java.sql.",
            "javax.sql.",
            "jakarta.servlet.",
            "javax.servlet.",
            "jakarta.ws.rs.",
            "javax.ws.rs.",
            "org.apache.kafka.",
            "org.mongodb.",
            "software.amazon.awssdk.",
            "com.amazonaws.",
            "com.google.cloud.",
            "com.google.firebase.",
            "com.azure.",
            "com.stripe.",
            "com.mercadopago.",
            "com.paypal.",
            "com.twilio.",
            "com.sendgrid.",
            "jakarta.mail.",
            "javax.mail.",
            "io.minio.",
            "okhttp3.",
            "retrofit2.",
            "@nestjs/",
            "express",
            "fastify",
            "koa",
            "@hapi/",
            "hono",
            "next",
            "typeorm",
            "prisma",
            "@prisma/client",
            "mongoose",
            "sequelize",
            "drizzle-orm",
            "knex",
            "pg",
            "mysql2",
            "mongodb",
            "ioredis",
            "redis",
            "kafkajs",
            "amqplib",
            "@aws-sdk/",
            "aws-sdk",
            "@google-cloud/",
            "firebase-admin",
            "@azure/",
            "stripe",
            "mercadopago",
            "twilio",
            "@sendgrid/",
            "nodemailer"
    );

    private static final Set<String> PORT_PACKAGE_SEGMENTS = Set.of(
            "port", "ports", "spi"
    );

    private static final List<String> PORT_NAME_SUFFIXES = List.of("Port", "UseCase", "Gateway");

    private static final Set<String> INBOUND_DIRECTION_SEGMENTS = Set.of("in", "inbound", "input");

    private static final Set<String> OUTBOUND_DIRECTION_SEGMENTS = Set.of("out", "outbound", "output");

    private static final Set<String> ADAPTER_CONTAINER_SEGMENTS = Set.of(
            "adapter", "adapters", "infrastructure", "infra"
    );

    private static final Set<String> EXPLICIT_DRIVEN_SEGMENTS = Set.of(
            "outbound", "driven", "client", "clients", "persistence",
            "repository", "repositories", "config", "configuration", "db", "database", "jpa", "mongo"
    );

    private static final Set<String> EXPLICIT_DRIVING_SEGMENTS = Set.of(
            "inbound", "driving", "entrypoint", "entrypoints", "controller", "controllers",
            "cli", "listener", "listeners"
    );

    private static final Set<String> TECH_DRIVING_SEGMENTS = Set.of(
            "web", "rest", "graphql", "grpc"
    );

    private static final Set<String> APPLICATION_PACKAGE_SEGMENTS = Set.of(
            SEGMENT_APPLICATION, "app", "usecase", "usecases", "service", "services", "orchestrator"
    );

    private static final Set<String> DOMAIN_PACKAGE_SEGMENTS = Set.of(
            "domain", "model", "models", "core", "entity", "entities", "valueobject"
    );

    public ArchitecturalSignalsDTO analyzeSignals(
            ClassInstance classInstance,
            Map<ImportCategory, List<String>> classifiedDependencies) {
        ArchitecturalSignalsDTO signals = new ArchitecturalSignalsDTO();
        if (classInstance == null) {
            setRole(signals, new RoleDecision(HexagonalRole.UNKNOWN, RoleSource.NONE, null));
            return signals;
        }

        boolean domainPure = isDomainPure(
                normalizeAnnotations(classInstance.getAnnotations()), classifiedDependencies);
        applyRole(signals, classInstance, extractPackageSegments(classInstance), domainPure);
        return signals;
    }

    /**
     * Second-pass structural refinement using the full project dependency & implementation graph.
     * Distinguishes INBOUND_PORT vs OUTBOUND_PORT vs APPLICATION without relying solely on naming conventions.
     */
    public void refineSignalsWithProjectGraph(List<ProcessedClassInstance> processedClasses) {
        if (processedClasses == null || processedClasses.isEmpty()) {
            return;
        }

        // Pass 0: re-evaluate roles without a root package whose name looks like a layer
        List<String> misleadingRoot = findMisleadingRoot(processedClasses);
        reevaluateWithoutMisleadingRoot(processedClasses, misleadingRoot);

        Map<String, ProcessedClassInstance> byId = indexById(processedClasses);
        Map<String, Set<String>> directImplementorsByInterfaceId = new HashMap<>();
        Map<String, Set<String>> subclassesBySuperId = new HashMap<>();
        buildInheritanceGraph(processedClasses, byId, directImplementorsByInterfaceId, subclassesBySuperId);

        Map<String, List<ProcessedClassInstance>> implementorsByInterfaceId =
                expandImplementorsTransitively(directImplementorsByInterfaceId, subclassesBySuperId, byId);

        // Pass 1: classify interfaces structurally into INBOUND_PORT / OUTBOUND_PORT
        classifyPortsFromGraph(processedClasses, byId, implementorsByInterfaceId, misleadingRoot);

        // Pass 2: promote concrete/abstract classes implementing an INBOUND_PORT to APPLICATION
        promoteInboundPortImplementors(byId, implementorsByInterfaceId, misleadingRoot);
    }

    private void reevaluateWithoutMisleadingRoot(
            List<ProcessedClassInstance> processedClasses, List<String> misleadingRoot) {
        if (misleadingRoot.isEmpty()) {
            return;
        }
        for (ProcessedClassInstance pci : processedClasses) {
            ArchitecturalSignalsDTO signals = getSignals(pci);
            if (signals != null && pci.getClassInstance() != null) {
                ClassInstance cls = pci.getClassInstance();
                applyRole(signals, cls, segmentsAfterRoot(cls, misleadingRoot), signals.isDomainPure());
            }
        }
    }

    private Map<String, ProcessedClassInstance> indexById(List<ProcessedClassInstance> processedClasses) {
        Map<String, ProcessedClassInstance> byId = new HashMap<>();
        for (ProcessedClassInstance pci : processedClasses) {
            String id = resolveId(pci);
            if (id != null) {
                byId.put(id, pci);
            }
        }
        return byId;
    }

    private void buildInheritanceGraph(
            List<ProcessedClassInstance> processedClasses,
            Map<String, ProcessedClassInstance> byId,
            Map<String, Set<String>> directImplementorsByInterfaceId,
            Map<String, Set<String>> subclassesBySuperId) {
        for (ProcessedClassInstance pci : processedClasses) {
            String clsId = resolveId(pci);
            ClassInstance cls = pci != null ? pci.getClassInstance() : null;
            if (clsId == null || cls == null) {
                continue;
            }
            List<String> deps = cls.getClassDependencies() != null ? cls.getClassDependencies() : Collections.emptyList();
            recordImplementedInterfaces(clsId, cls, deps, byId, directImplementorsByInterfaceId);
            recordSuperTypes(clsId, cls, deps, byId, directImplementorsByInterfaceId, subclassesBySuperId);
        }
    }

    private void recordImplementedInterfaces(
            String clsId,
            ClassInstance cls,
            List<String> deps,
            Map<String, ProcessedClassInstance> byId,
            Map<String, Set<String>> directImplementorsByInterfaceId) {
        if (cls.getImplementedInterfaces() == null) {
            return;
        }
        for (String rawIface : cls.getImplementedInterfaces()) {
            String matchedId = resolveRelatedTypeId(rawIface, deps, byId, JavaFileType.INTERFACE);
            if (matchedId != null) {
                directImplementorsByInterfaceId
                        .computeIfAbsent(matchedId, k -> new LinkedHashSet<>())
                        .add(clsId);
            }
        }
    }

    private void recordSuperTypes(
            String clsId,
            ClassInstance cls,
            List<String> deps,
            Map<String, ProcessedClassInstance> byId,
            Map<String, Set<String>> directImplementorsByInterfaceId,
            Map<String, Set<String>> subclassesBySuperId) {
        if (cls.getSuperClasses() == null) {
            return;
        }
        boolean isInterface = cls.getJavaFileType() == JavaFileType.INTERFACE;
        for (String rawSuper : cls.getSuperClasses()) {
            JavaFileType requiredType = isInterface ? JavaFileType.INTERFACE : null;
            String matchedId = resolveRelatedTypeId(rawSuper, deps, byId, requiredType);
            if (matchedId != null) {
                Map<String, Set<String>> targetMap = isInterface ? directImplementorsByInterfaceId : subclassesBySuperId;
                targetMap.computeIfAbsent(matchedId, k -> new LinkedHashSet<>()).add(clsId);
            }
        }
    }

    private Map<String, List<ProcessedClassInstance>> expandImplementorsTransitively(
            Map<String, Set<String>> directImplementorsByInterfaceId,
            Map<String, Set<String>> subclassesBySuperId,
            Map<String, ProcessedClassInstance> byId) {
        Map<String, List<ProcessedClassInstance>> implementorsByInterfaceId = new HashMap<>();
        for (Map.Entry<String, Set<String>> entry : directImplementorsByInterfaceId.entrySet()) {
            Set<String> allImplIds = collectTransitiveImplementorIds(
                    entry.getValue(), directImplementorsByInterfaceId, subclassesBySuperId);
            List<ProcessedClassInstance> implList = allImplIds.stream()
                    .map(byId::get)
                    .filter(Objects::nonNull)
                    .toList();
            implementorsByInterfaceId.put(entry.getKey(), implList);
        }
        return implementorsByInterfaceId;
    }

    private Set<String> collectTransitiveImplementorIds(
            Set<String> seedIds,
            Map<String, Set<String>> directImplementorsByInterfaceId,
            Map<String, Set<String>> subclassesBySuperId) {
        Set<String> allImplIds = new LinkedHashSet<>();
        Deque<String> queue = new ArrayDeque<>(seedIds);
        while (!queue.isEmpty()) {
            String currentId = queue.poll();
            if (allImplIds.add(currentId)) {
                enqueueUnvisited(queue, allImplIds, subclassesBySuperId.getOrDefault(currentId, Collections.emptySet()));
                enqueueUnvisited(queue, allImplIds, directImplementorsByInterfaceId.getOrDefault(currentId, Collections.emptySet()));
            }
        }
        return allImplIds;
    }

    private void enqueueUnvisited(Deque<String> queue, Set<String> visited, Set<String> candidates) {
        for (String candidate : candidates) {
            if (!visited.contains(candidate)) {
                queue.add(candidate);
            }
        }
    }

    private void classifyPortsFromGraph(
            List<ProcessedClassInstance> processedClasses,
            Map<String, ProcessedClassInstance> byId,
            Map<String, List<ProcessedClassInstance>> implementorsByInterfaceId,
            List<String> misleadingRoot) {
        for (ProcessedClassInstance pci : processedClasses) {
            if (isEligiblePortInterface(pci)) {
                classifySinglePortInterface(pci, byId, implementorsByInterfaceId, misleadingRoot);
            }
        }
    }

    private boolean isEligiblePortInterface(ProcessedClassInstance pci) {
        if (pci == null) {
            return false;
        }
        ClassInstance cls = pci.getClassInstance();
        ArchitecturalSignalsDTO signals = getSignals(pci);
        if (cls == null || signals == null || cls.getJavaFileType() != JavaFileType.INTERFACE) {
            return false;
        }
        HexagonalRole initialRole = signals.getHexagonalRole();
        if (initialRole == HexagonalRole.TESTING
                || initialRole == HexagonalRole.DRIVEN_ADAPTER
                || initialRole == HexagonalRole.DRIVING_ADAPTER
                || cls.getLayerAnnotation() == LayerAnnotation.TESTING
                || isAdapterLayerOutsideCore(cls.getLayerAnnotation(), signals.getExplicitLayer())) {
            return false;
        }
        Set<String> normalizedAnnotations = normalizeAnnotations(cls.getAnnotations());
        return !hasAnySegment(normalizedAnnotations, DRIVING_ANNOTATIONS)
                && !hasAnySegment(normalizedAnnotations, DRIVEN_ANNOTATIONS);
    }

    private void classifySinglePortInterface(
            ProcessedClassInstance pci,
            Map<String, ProcessedClassInstance> byId,
            Map<String, List<ProcessedClassInstance>> implementorsByInterfaceId,
            List<String> misleadingRoot) {
        ClassInstance cls = pci.getClassInstance();
        ArchitecturalSignalsDTO signals = getSignals(pci);
        if (cls == null || signals == null) {
            return;
        }
        HexagonalRole initialRole = signals.getHexagonalRole();
        String ifaceId = resolveId(pci);
        List<ProcessedClassInstance> implementors = ifaceId != null
                ? implementorsByInterfaceId.getOrDefault(ifaceId, Collections.emptyList())
                : Collections.emptyList();
        List<ProcessedClassInstance> consumers = collectNonImplementorConsumers(cls, implementors, byId);

        boolean implementedByDriven = implementors.stream().anyMatch(this::isDrivenLike);
        boolean implementedByAppOrDomain = implementors.stream()
                .filter(impl -> impl.getClassInstance() != null
                        && impl.getClassInstance().getJavaFileType() != JavaFileType.INTERFACE)
                .anyMatch(this::isAppOrDomainOrUnknown);
        boolean usedByDriving = consumers.stream().anyMatch(this::isDrivingLike);
        boolean usedByAppOrDomain = consumers.stream().anyMatch(this::isAppOrDomainOrUnknown);

        if (usedByDriving && implementedByAppOrDomain && !implementedByDriven) {
            signals.setPort(true);
            setRole(signals, RoleDecision.fromGraph(HexagonalRole.INBOUND_PORT, "used by driving adapter"));
        } else if (implementedByDriven && (!implementedByAppOrDomain || usedByAppOrDomain)) {
            signals.setPort(true);
            setRole(signals, RoleDecision.fromGraph(HexagonalRole.OUTBOUND_PORT, "implemented by driven adapter"));
        } else if (signals.isPort() || initialRole == HexagonalRole.PORT) {
            applyPortDirectionFallback(cls, signals, misleadingRoot, usedByDriving, usedByAppOrDomain);
        }
    }

    private List<ProcessedClassInstance> collectNonImplementorConsumers(
            ClassInstance cls,
            List<ProcessedClassInstance> implementors,
            Map<String, ProcessedClassInstance> byId) {
        if (cls.getDependentClasses() == null) {
            return List.of();
        }
        Set<String> implementorIds = implementors.stream()
                .map(this::resolveId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        List<ProcessedClassInstance> consumers = new ArrayList<>();
        for (String depId : cls.getDependentClasses()) {
            ProcessedClassInstance consumer = implementorIds.contains(depId) ? null : byId.get(depId);
            if (consumer != null) {
                consumers.add(consumer);
            }
        }
        return consumers;
    }

    private void applyPortDirectionFallback(
            ClassInstance cls,
            ArchitecturalSignalsDTO signals,
            List<String> misleadingRoot,
            boolean usedByDriving,
            boolean usedByAppOrDomain) {
        signals.setPort(true);
        List<String> pkgSegments = segmentsAfterRoot(cls, misleadingRoot);
        String pkgInbound = findMatch(pkgSegments, INBOUND_DIRECTION_SEGMENTS);
        String pkgOutbound = findMatch(pkgSegments, OUTBOUND_DIRECTION_SEGMENTS);
        if (pkgInbound != null) {
            setRole(signals, new RoleDecision(HexagonalRole.INBOUND_PORT, RoleSource.PORT_RULE, pkgInbound));
        } else if (pkgOutbound != null) {
            setRole(signals, new RoleDecision(HexagonalRole.OUTBOUND_PORT, RoleSource.PORT_RULE, pkgOutbound));
        } else if (usedByDriving) {
            setRole(signals, RoleDecision.fromGraph(HexagonalRole.INBOUND_PORT, "used by driving adapter"));
        } else if (usedByAppOrDomain) {
            setRole(signals, RoleDecision.fromGraph(HexagonalRole.OUTBOUND_PORT, "used by application or domain"));
        } else {
            signals.setHexagonalRole(HexagonalRole.PORT);
        }
    }

    private void promoteInboundPortImplementors(
            Map<String, ProcessedClassInstance> byId,
            Map<String, List<ProcessedClassInstance>> implementorsByInterfaceId,
            List<String> misleadingRoot) {
        for (Map.Entry<String, List<ProcessedClassInstance>> entry : implementorsByInterfaceId.entrySet()) {
            ArchitecturalSignalsDTO ifaceSignals = getSignals(byId.get(entry.getKey()));
            if (ifaceSignals == null || ifaceSignals.getHexagonalRole() != HexagonalRole.INBOUND_PORT) {
                continue;
            }
            for (ProcessedClassInstance impl : entry.getValue()) {
                promoteSingleImplementor(impl, misleadingRoot);
            }
        }
    }

    private void promoteSingleImplementor(ProcessedClassInstance impl, List<String> misleadingRoot) {
        ClassInstance cls = impl != null ? impl.getClassInstance() : null;
        ArchitecturalSignalsDTO implSignals = getSignals(impl);
        if (cls == null || implSignals == null || cls.getJavaFileType() == JavaFileType.INTERFACE) {
            return;
        }
        HexagonalRole implRole = implSignals.getHexagonalRole();
        if ((implRole == HexagonalRole.DOMAIN || implRole == HexagonalRole.UNKNOWN)
                && !isDeclaredDomain(cls, implSignals, misleadingRoot)) {
            setRole(implSignals, RoleDecision.fromGraph(HexagonalRole.APPLICATION, "implements inbound port"));
        }
    }

    /** False for the application.domain.service layout, where that package holds the use cases. */
    private boolean isDeclaredDomain(
            ClassInstance classInstance, ArchitecturalSignalsDTO signals, List<String> misleadingRoot) {
        if (signals.getExplicitLayer() != HexagonalLayer.DOMAIN) {
            return false;
        }
        List<String> segments = segmentsAfterRoot(classInstance, misleadingRoot);
        return !segments.subList(0, lastExplicitLayerIndex(segments)).contains(SEGMENT_APPLICATION);
    }

    private String resolveRelatedTypeId(
            String rawTypeName,
            List<String> classDependencies,
            Map<String, ProcessedClassInstance> byId,
            JavaFileType requiredType) {
        if (rawTypeName == null || rawTypeName.isBlank()) {
            return null;
        }
        String stripped = stripGenerics(rawTypeName);
        if (stripped.isEmpty()) {
            return null;
        }
        // 1. Exact FQN match first (avoids ambiguity with homonymous simple names)
        ProcessedClassInstance direct = byId.get(stripped);
        if (direct != null && matchesRequiredType(direct, requiredType)) {
            return stripped;
        }
        // 2. Match by simple name restricted to this class's resolved dependencies
        String targetSimple = simpleName(stripped);
        String matched = null;
        int matchCount = 0;
        for (String depId : classDependencies) {
            ProcessedClassInstance candidate = byId.get(depId);
            if (candidate == null || !matchesRequiredType(candidate, requiredType)) {
                continue;
            }
            String candidateName = candidate.getClassInstance() != null ? candidate.getClassInstance().getName() : null;
            if (targetSimple.equals(candidateName)) {
                matched = depId;
                matchCount++;
            }
        }
        return matchCount == 1 ? matched : null;
    }

    private boolean matchesRequiredType(ProcessedClassInstance pci, JavaFileType requiredType) {
        if (pci == null || pci.getClassInstance() == null) {
            return false;
        }
        return requiredType == null || pci.getClassInstance().getJavaFileType() == requiredType;
    }

    private ArchitecturalSignalsDTO getSignals(ProcessedClassInstance pci) {
        if (pci == null || pci.getClassAnalysisInstance() == null) {
            return null;
        }
        return pci.getClassAnalysisInstance().getArchitecturalSignals();
    }

    private String resolveId(ProcessedClassInstance pci) {
        if (pci == null || pci.getClassInstance() == null) {
            return null;
        }
        ClassInstance cls = pci.getClassInstance();
        String qn = cls.getQualifiedName();
        if (qn != null && !qn.isBlank()) {
            return qn;
        }
        return ClassVisitor.buildQualifiedName(cls.getPackageName(), cls.getName());
    }

    private String stripGenerics(String raw) {
        int genericIdx = raw.indexOf('<');
        String withoutGenerics = genericIdx >= 0 ? raw.substring(0, genericIdx) : raw;
        return withoutGenerics.trim();
    }

    private String simpleName(String raw) {
        if (raw == null) {
            return "";
        }
        String clean = stripGenerics(raw);
        int lastDot = clean.lastIndexOf('.');
        return lastDot >= 0 ? clean.substring(lastDot + 1) : clean;
    }

    private Set<String> normalizeAnnotations(List<String> annotations) {
        if (annotations == null || annotations.isEmpty()) {
            return Collections.emptySet();
        }
        Set<String> normalized = new LinkedHashSet<>();
        for (String annotation : annotations) {
            if (annotation != null && !annotation.isBlank()) {
                normalized.add(simpleName(annotation));
            }
        }
        return normalized;
    }

    private boolean isDrivingLike(ProcessedClassInstance pci) {
        return getRole(pci) == HexagonalRole.DRIVING_ADAPTER;
    }

    private boolean isDrivenLike(ProcessedClassInstance pci) {
        return getRole(pci) == HexagonalRole.DRIVEN_ADAPTER;
    }

    private boolean isAppOrDomainOrUnknown(ProcessedClassInstance pci) {
        HexagonalRole role = getRole(pci);
        return role == HexagonalRole.APPLICATION
                || role == HexagonalRole.DOMAIN
                || role == HexagonalRole.UNKNOWN;
    }

    private HexagonalRole getRole(ProcessedClassInstance pci) {
        ArchitecturalSignalsDTO signals = getSignals(pci);
        return signals != null && signals.getHexagonalRole() != null
                ? signals.getHexagonalRole()
                : HexagonalRole.UNKNOWN;
    }

    private boolean isDomainPure(
            Set<String> normalizedAnnotations,
            Map<ImportCategory, List<String>> classifiedDependencies) {
        if (hasAnySegment(normalizedAnnotations, FRAMEWORK_ANNOTATIONS)) {
            return false;
        }
        if (classifiedDependencies == null || classifiedDependencies.isEmpty()) {
            return true;
        }
        if (hasNonEmptyCategory(classifiedDependencies, ImportCategory.SPRING)
                || hasNonEmptyCategory(classifiedDependencies, ImportCategory.NODE_FRAMEWORK)) {
            return false;
        }
        return classifiedDependencies.values().stream().noneMatch(this::hasInfrastructureImport);
    }

    private boolean hasNonEmptyCategory(
            Map<ImportCategory, List<String>> classifiedDependencies, ImportCategory category) {
        List<String> imports = classifiedDependencies.get(category);
        return imports != null && !imports.isEmpty();
    }

    private boolean hasInfrastructureImport(List<String> imports) {
        if (imports == null) {
            return false;
        }
        for (String imp : imports) {
            if (imp != null && matchesInfrastructurePrefix(imp)) {
                return true;
            }
        }
        return false;
    }

    private boolean matchesInfrastructurePrefix(String imp) {
        for (String prefix : INFRASTRUCTURE_IMPORT_PREFIXES) {
            boolean matches = (prefix.endsWith(".") || prefix.endsWith("/"))
                    ? imp.startsWith(prefix)
                    : (imp.equals(prefix) || imp.startsWith(prefix + "/"));
            if (matches) {
                return true;
            }
        }
        return false;
    }

    private void applyRole(
            ArchitecturalSignalsDTO signals,
            ClassInstance classInstance,
            List<String> packageSegments,
            boolean domainPure) {
        int layerIndex = lastExplicitLayerIndex(packageSegments);
        HexagonalLayer explicitLayer = layerIndex >= 0 ? toExplicitLayer(packageSegments.get(layerIndex)) : null;
        RoleDecision decision = resolveRole(classInstance, packageSegments, layerIndex, explicitLayer, domainPure);

        signals.setDomainPure(domainPure);
        signals.setExplicitLayer(explicitLayer);
        signals.setPort(decision.role() == HexagonalRole.PORT);
        setRole(signals, decision);
    }

    private void setRole(ArchitecturalSignalsDTO signals, RoleDecision decision) {
        signals.setHexagonalRole(decision.role());
        signals.setRoleSource(decision.source());
        signals.setRoleEvidence(decision.evidence());
    }

    private RoleDecision resolveRole(
            ClassInstance classInstance,
            List<String> packageSegments,
            int layerIndex,
            HexagonalLayer explicitLayer,
            boolean domainPure) {
        if (classInstance.getLayerAnnotation() == LayerAnnotation.TESTING) {
            return RoleDecision.fromLayerType(HexagonalRole.TESTING, LayerAnnotation.TESTING);
        }
        RoleDecision strongEvidence = resolveStrongEvidence(classInstance);
        if (strongEvidence != null) {
            return strongEvidence;
        }
        String portEvidence = findPortEvidence(classInstance, packageSegments, explicitLayer, domainPure);
        if (portEvidence != null) {
            return new RoleDecision(HexagonalRole.PORT, RoleSource.PORT_RULE, portEvidence);
        }
        if (explicitLayer == null) {
            return resolveRoleFromHints(classInstance.getLayerAnnotation(), packageSegments, domainPure);
        }
        return switch (explicitLayer) {
            case DOMAIN -> new RoleDecision(
                    HexagonalRole.DOMAIN, RoleSource.EXPLICIT_LAYER, packageSegments.get(layerIndex));
            case APPLICATION -> new RoleDecision(
                    HexagonalRole.APPLICATION, RoleSource.EXPLICIT_LAYER, packageSegments.get(layerIndex));
            case INFRASTRUCTURE -> resolveInfrastructureRole(
                    classInstance.getLayerAnnotation(), packageSegments, layerIndex);
        };
    }

    /** Evidence that prevails over the package: annotations and Spring Data supertypes, never a bare layer. */
    private RoleDecision resolveStrongEvidence(ClassInstance classInstance) {
        Set<String> annotations = normalizeAnnotations(classInstance.getAnnotations());
        String driving = findMatch(annotations, DRIVING_ANNOTATIONS);
        if (driving == null) {
            driving = findMatch(
                    normalizeAnnotations(classInstance.getMethodAnnotations()), DRIVING_METHOD_ANNOTATIONS);
        }
        if (driving != null) {
            return new RoleDecision(HexagonalRole.DRIVING_ADAPTER, RoleSource.ANNOTATION, "@" + driving);
        }

        String driven = findMatch(annotations, DRIVEN_ANNOTATIONS);
        LayerAnnotation layer = classInstance.getLayerAnnotation();
        if (driven == null && (layer == LayerAnnotation.ENTITY || layer == LayerAnnotation.DOCUMENT)) {
            driven = findMatch(annotations, PERSISTENCE_LAYER_ANNOTATIONS);
        }
        if (driven != null) {
            return new RoleDecision(HexagonalRole.DRIVEN_ADAPTER, RoleSource.ANNOTATION, "@" + driven);
        }
        // Spring Data does not exist in TypeScript: there, a CrudRepository supertype is the project's own type
        if (isTypeScriptUnit(classInstance)) {
            return null;
        }
        return ClassVisitor.findSpringDataSupertype(classInstance)
                .map(type -> new RoleDecision(HexagonalRole.DRIVEN_ADAPTER, RoleSource.LAYER_TYPE, type))
                .orElse(null);
    }

    /** The TypeScript extractor identifies types as "path/file.ts#Name"; Java names never contain '#'. */
    private boolean isTypeScriptUnit(ClassInstance classInstance) {
        String qualifiedName = classInstance.getQualifiedName();
        return qualifiedName != null && qualifiedName.indexOf('#') >= 0;
    }

    /** Returns the segment or name suffix that makes the interface a port, or null when it is not one. */
    private String findPortEvidence(
            ClassInstance classInstance,
            List<String> packageSegments,
            HexagonalLayer explicitLayer,
            boolean domainPure) {
        if (classInstance.getJavaFileType() != JavaFileType.INTERFACE
                || isAdapterLayerOutsideCore(classInstance.getLayerAnnotation(), explicitLayer)) {
            return null;
        }
        String portSegment = findMatch(packageSegments, PORT_PACKAGE_SEGMENTS);
        if (portSegment != null) {
            return portSegment;
        }
        // Auxiliary interfaces inside adapter/infrastructure packages are not ports unless under port/ports/spi
        if (explicitLayer == HexagonalLayer.INFRASTRUCTURE) {
            return null;
        }
        String name = classInstance.getName() != null ? classInstance.getName() : "";
        for (String suffix : PORT_NAME_SUFFIXES) {
            if (name.endsWith(suffix)) {
                return suffix;
            }
        }
        boolean repositoryPort = name.endsWith(ANNOTATION_REPOSITORY)
                && (explicitLayer != null
                        || (domainPure
                                && (hasAnySegment(packageSegments, DOMAIN_PACKAGE_SEGMENTS)
                                        || hasAnySegment(packageSegments, APPLICATION_PACKAGE_SEGMENTS))));
        return repositoryPort ? ANNOTATION_REPOSITORY : null;
    }

    private boolean isAdapterLayerOutsideCore(LayerAnnotation layer, HexagonalLayer explicitLayer) {
        return (layer == LayerAnnotation.REPOSITORY || layer == LayerAnnotation.CONTROLLER)
                && explicitLayer != HexagonalLayer.DOMAIN
                && explicitLayer != HexagonalLayer.APPLICATION;
    }

    private RoleDecision resolveInfrastructureRole(
            LayerAnnotation layer,
            List<String> packageSegments,
            int layerIndex) {
        if (layer == LayerAnnotation.CONTROLLER) {
            return RoleDecision.fromLayerType(HexagonalRole.DRIVING_ADAPTER, layer);
        }
        if (isPersistenceLayer(layer)) {
            return RoleDecision.fromLayerType(HexagonalRole.DRIVEN_ADAPTER, layer);
        }

        // Segments before the infrastructure block name modules, not adapter directions
        int infrastructureStart = layerIndex;
        for (int i = layerIndex - 1; i >= 0; i--) {
            HexagonalLayer segmentLayer = toExplicitLayer(packageSegments.get(i));
            if (segmentLayer == HexagonalLayer.INFRASTRUCTURE) {
                infrastructureStart = i;
            } else if (segmentLayer != null) {
                break;
            }
        }
        List<String> adapterSegments = packageSegments.subList(infrastructureStart + 1, packageSegments.size());

        // Evaluate explicit directional cues BEFORE ambiguous technology segments (web/rest/grpc)
        String driven = findMatch(adapterSegments, OUTBOUND_DIRECTION_SEGMENTS);
        if (driven == null) {
            driven = findMatch(adapterSegments, EXPLICIT_DRIVEN_SEGMENTS);
        }
        if (driven != null) {
            return new RoleDecision(HexagonalRole.DRIVEN_ADAPTER, RoleSource.EXPLICIT_LAYER, driven);
        }
        String driving = findMatch(adapterSegments, INBOUND_DIRECTION_SEGMENTS);
        if (driving == null) {
            driving = findMatch(adapterSegments, EXPLICIT_DRIVING_SEGMENTS);
        }
        if (driving == null) {
            driving = findMatch(adapterSegments, TECH_DRIVING_SEGMENTS);
        }
        if (driving != null) {
            return new RoleDecision(HexagonalRole.DRIVING_ADAPTER, RoleSource.EXPLICIT_LAYER, driving);
        }
        return new RoleDecision(
                HexagonalRole.DRIVEN_ADAPTER, RoleSource.EXPLICIT_LAYER, packageSegments.get(layerIndex));
    }

    private RoleDecision resolveRoleFromHints(
            LayerAnnotation layer,
            List<String> packageSegments,
            boolean domainPure) {
        if (layer == LayerAnnotation.CONTROLLER) {
            return RoleDecision.fromLayerType(HexagonalRole.DRIVING_ADAPTER, layer);
        }
        if (isPersistenceLayer(layer)) {
            return RoleDecision.fromLayerType(HexagonalRole.DRIVEN_ADAPTER, layer);
        }
        String driven = findMatch(packageSegments, EXPLICIT_DRIVEN_SEGMENTS);
        if (driven != null) {
            return new RoleDecision(HexagonalRole.DRIVEN_ADAPTER, RoleSource.PACKAGE_HINT, driven);
        }
        String driving = findMatch(packageSegments, EXPLICIT_DRIVING_SEGMENTS);
        if (driving == null) {
            driving = findMatch(packageSegments, TECH_DRIVING_SEGMENTS);
        }
        if (driving != null) {
            return new RoleDecision(HexagonalRole.DRIVING_ADAPTER, RoleSource.PACKAGE_HINT, driving);
        }
        if (layer == LayerAnnotation.SERVICE) {
            return RoleDecision.fromLayerType(HexagonalRole.APPLICATION, layer);
        }
        String application = findMatch(packageSegments, APPLICATION_PACKAGE_SEGMENTS);
        if (application != null) {
            return new RoleDecision(HexagonalRole.APPLICATION, RoleSource.PACKAGE_HINT, application);
        }
        String domain = findMatch(packageSegments, DOMAIN_PACKAGE_SEGMENTS);
        if (domain != null) {
            return new RoleDecision(HexagonalRole.DOMAIN, RoleSource.PACKAGE_HINT, domain);
        }
        return domainPure
                ? new RoleDecision(HexagonalRole.DOMAIN, RoleSource.PURITY, null)
                : new RoleDecision(HexagonalRole.UNKNOWN, RoleSource.NONE, null);
    }

    private boolean isPersistenceLayer(LayerAnnotation layer) {
        return layer == LayerAnnotation.REPOSITORY
                || layer == LayerAnnotation.ENTITY
                || layer == LayerAnnotation.DOCUMENT;
    }

    private HexagonalLayer toExplicitLayer(String segment) {
        if ("domain".equals(segment)) {
            return HexagonalLayer.DOMAIN;
        }
        if (SEGMENT_APPLICATION.equals(segment)) {
            return HexagonalLayer.APPLICATION;
        }
        return ADAPTER_CONTAINER_SEGMENTS.contains(segment) ? HexagonalLayer.INFRASTRUCTURE : null;
    }

    private int lastExplicitLayerIndex(List<String> packageSegments) {
        for (int i = packageSegments.size() - 1; i >= 0; i--) {
            if (toExplicitLayer(packageSegments.get(i)) != null) {
                return i;
            }
        }
        return -1;
    }

    /**
     * Returns the common package prefix when it contains a layer name that does not describe the project,
     * as in com.company.domain.app.orders.application; otherwise an empty list.
     */
    private List<String> findMisleadingRoot(List<ProcessedClassInstance> processedClasses) {
        List<List<String>> packages = collectNonTestPackages(processedClasses);
        if (packages.isEmpty()) {
            return List.of();
        }
        List<String> prefix = packages.get(0);
        for (int i = 1; i < packages.size(); i++) {
            prefix = commonPrefix(prefix, packages.get(i));
        }
        if (lastExplicitLayerIndex(prefix) < 0) {
            return List.of();
        }
        return countDistinctLayersAfterPrefix(packages, prefix) >= 2 ? prefix : List.of();
    }

    private List<List<String>> collectNonTestPackages(List<ProcessedClassInstance> processedClasses) {
        List<List<String>> packages = new ArrayList<>();
        for (ProcessedClassInstance pci : processedClasses) {
            ClassInstance cls = pci != null ? pci.getClassInstance() : null;
            if (cls != null && cls.getLayerAnnotation() != LayerAnnotation.TESTING) {
                List<String> segments = extractPackageSegments(cls);
                if (!segments.isEmpty()) {
                    packages.add(segments);
                }
            }
        }
        return packages;
    }

    private int countDistinctLayersAfterPrefix(List<List<String>> packages, List<String> prefix) {
        Set<HexagonalLayer> layersAfterPrefix = new HashSet<>();
        for (List<String> segments : packages) {
            List<String> remainder = segments.subList(prefix.size(), segments.size());
            int layerIndex = lastExplicitLayerIndex(remainder);
            if (layerIndex >= 0) {
                layersAfterPrefix.add(toExplicitLayer(remainder.get(layerIndex)));
            }
        }
        return layersAfterPrefix.size();
    }

    private List<String> commonPrefix(List<String> left, List<String> right) {
        int max = Math.min(left.size(), right.size());
        int length = 0;
        while (length < max && left.get(length).equals(right.get(length))) {
            length++;
        }
        return left.subList(0, length);
    }

    private List<String> segmentsAfterRoot(ClassInstance classInstance, List<String> root) {
        List<String> segments = extractPackageSegments(classInstance);
        boolean insideRoot = segments.size() >= root.size() && segments.subList(0, root.size()).equals(root);
        return insideRoot ? segments.subList(root.size(), segments.size()) : segments;
    }

    private List<String> extractPackageSegments(ClassInstance classInstance) {
        String pkg = classInstance.getPackageName();
        if (pkg == null || pkg.isBlank() || "default".equals(pkg)) {
            return List.of();
        }
        return Arrays.stream(pkg.toLowerCase(Locale.ROOT).split("[./\\\\]+"))
                .filter(s -> !s.isBlank())
                .toList();
    }

    private boolean hasAnySegment(Collection<String> elements, Set<String> candidates) {
        return findMatch(elements, candidates) != null;
    }

    private String findMatch(Collection<String> elements, Set<String> candidates) {
        for (String elem : elements) {
            if (candidates.contains(elem)) {
                return elem;
            }
        }
        return null;
    }

    private record RoleDecision(HexagonalRole role, RoleSource source, String evidence) {

        static RoleDecision fromLayerType(HexagonalRole role, LayerAnnotation layer) {
            return new RoleDecision(role, RoleSource.LAYER_TYPE, layer.name());
        }

        static RoleDecision fromGraph(HexagonalRole role, String evidence) {
            return new RoleDecision(role, RoleSource.GRAPH, evidence);
        }
    }
}
