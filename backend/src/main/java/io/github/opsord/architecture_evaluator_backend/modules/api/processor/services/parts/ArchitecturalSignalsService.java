package io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts;

import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.ClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.parts.JavaFileType;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.parts.LayerAnnotation;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.services.class_instance.ClassVisitor;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.ProcessedClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.ArchitecturalSignalsDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.HexagonalRole;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.ImportCategory;
import org.springframework.stereotype.Service;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class ArchitecturalSignalsService {

    private static final Set<String> FRAMEWORK_ANNOTATIONS = Set.of(
            "Controller", "RestController", "ControllerAdvice", "RestControllerAdvice",
            "Service", "Repository", "Component", "Configuration", "Bean",
            "SpringBootApplication", "Entity", "Document", "Table", "Embeddable",
            "MappedSuperclass", "FeignClient", "KafkaListener", "RabbitListener",
            "JmsListener", "Scheduled", "EnableWebSecurity", "WebFilter",
            "Injectable", "Module", "Resolver", "WebSocketGateway", "Schema"
    );

    private static final Set<String> DRIVING_ANNOTATIONS = Set.of(
            "Controller", "RestController", "ControllerAdvice", "RestControllerAdvice",
            "KafkaListener", "RabbitListener", "JmsListener", "Scheduled", "WebFilter",
            "Resolver", "WebSocketGateway"
    );

    private static final Set<String> DRIVEN_ANNOTATIONS = Set.of(
            "Repository", "Entity", "Document", "Configuration", "FeignClient", "EnableWebSecurity",
            "Schema"
    );

    private static final Set<String> INFRASTRUCTURE_IMPORT_PREFIXES = Set.of(
            "org.springframework.",
            "jakarta.persistence.",
            "javax.persistence.",
            "org.hibernate.",
            "jakarta.servlet.",
            "javax.servlet.",
            "jakarta.ws.rs.",
            "org.apache.kafka.",
            "org.mongodb.",
            "@nestjs/",
            "express",
            "fastify",
            "typeorm",
            "prisma",
            "@prisma/client",
            "mongoose",
            "sequelize",
            "ioredis",
            "kafkajs"
    );

    private static final Set<String> PORT_PACKAGE_SEGMENTS = Set.of(
            "port", "ports", "spi"
    );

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
            "application", "app", "usecase", "usecases", "service", "services", "orchestrator"
    );

    private static final Set<String> DOMAIN_PACKAGE_SEGMENTS = Set.of(
            "domain", "model", "models", "core", "entity", "entities", "valueobject"
    );

    public ArchitecturalSignalsDTO analyzeSignals(
            ClassInstance classInstance,
            Map<ImportCategory, List<String>> classifiedDependencies) {
        ArchitecturalSignalsDTO signals = new ArchitecturalSignalsDTO();
        if (classInstance == null) {
            signals.setHexagonalRole(HexagonalRole.UNKNOWN);
            return signals;
        }

        Set<String> packageSegments = extractPackageSegments(classInstance);
        Set<String> normalizedAnnotations = normalizeAnnotations(classInstance.getAnnotations());

        boolean domainPure = isDomainPure(normalizedAnnotations, classifiedDependencies);
        boolean isPort = isPortInterface(classInstance, packageSegments, normalizedAnnotations, domainPure);
        HexagonalRole role = resolveHexagonalRole(
                classInstance, packageSegments, normalizedAnnotations, domainPure, isPort);

        signals.setDomainPure(domainPure);
        signals.setPort(isPort);
        signals.setHexagonalRole(role);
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

        Map<String, ProcessedClassInstance> byId = new HashMap<>();
        for (ProcessedClassInstance pci : processedClasses) {
            String id = resolveId(pci);
            if (id != null) {
                byId.put(id, pci);
            }
        }

        // Build direct interface-implementation and superclass-extension relationships
        Map<String, Set<String>> directImplementorsByInterfaceId = new HashMap<>();
        Map<String, Set<String>> subclassesBySuperId = new HashMap<>();

        for (ProcessedClassInstance pci : processedClasses) {
            if (pci == null) {
                continue;
            }
            String clsId = resolveId(pci);
            ClassInstance cls = pci.getClassInstance();
            if (clsId == null || cls == null) {
                continue;
            }
            List<String> deps = cls.getClassDependencies() != null ? cls.getClassDependencies() : Collections.emptyList();

            // Concrete/abstract classes implementing interfaces
            if (cls.getImplementedInterfaces() != null && !cls.getImplementedInterfaces().isEmpty()) {
                for (String rawIface : cls.getImplementedInterfaces()) {
                    String matchedId = resolveRelatedTypeId(rawIface, deps, byId, JavaFileType.INTERFACE);
                    if (matchedId != null) {
                        directImplementorsByInterfaceId
                                .computeIfAbsent(matchedId, k -> new LinkedHashSet<>())
                                .add(clsId);
                    }
                }
            }

            // Superclasses / superinterfaces
            if (cls.getSuperClasses() != null && !cls.getSuperClasses().isEmpty()) {
                boolean isInterface = cls.getJavaFileType() == JavaFileType.INTERFACE;
                for (String rawSuper : cls.getSuperClasses()) {
                    if (isInterface) {
                        // Interface extending another interface (e.g. SpringDataRepo extends JpaRepository, OrderPort)
                        String matchedIfaceId = resolveRelatedTypeId(rawSuper, deps, byId, JavaFileType.INTERFACE);
                        if (matchedIfaceId != null) {
                            directImplementorsByInterfaceId
                                    .computeIfAbsent(matchedIfaceId, k -> new LinkedHashSet<>())
                                    .add(clsId);
                        }
                    } else {
                        String matchedSuperId = resolveRelatedTypeId(rawSuper, deps, byId, null);
                        if (matchedSuperId != null) {
                            subclassesBySuperId
                                    .computeIfAbsent(matchedSuperId, k -> new LinkedHashSet<>())
                                    .add(clsId);
                        }
                    }
                }
            }
        }

        // Expand implementors transitively through sub-interfaces and subclass hierarchies
        Map<String, List<ProcessedClassInstance>> implementorsByInterfaceId = new HashMap<>();
        for (Map.Entry<String, Set<String>> entry : directImplementorsByInterfaceId.entrySet()) {
            Set<String> allImplIds = new LinkedHashSet<>();
            Deque<String> queue = new ArrayDeque<>(entry.getValue());
            while (!queue.isEmpty()) {
                String currentId = queue.poll();
                if (!allImplIds.add(currentId)) {
                    continue;
                }
                for (String subId : subclassesBySuperId.getOrDefault(currentId, Collections.emptySet())) {
                    if (!allImplIds.contains(subId)) {
                        queue.add(subId);
                    }
                }
                for (String subIfaceImplId : directImplementorsByInterfaceId.getOrDefault(currentId, Collections.emptySet())) {
                    if (!allImplIds.contains(subIfaceImplId)) {
                        queue.add(subIfaceImplId);
                    }
                }
            }
            List<ProcessedClassInstance> implList = new ArrayList<>(allImplIds.size());
            for (String implId : allImplIds) {
                ProcessedClassInstance impl = byId.get(implId);
                if (impl != null) {
                    implList.add(impl);
                }
            }
            implementorsByInterfaceId.put(entry.getKey(), implList);
        }

        // Pass 1: classify interfaces structurally into INBOUND_PORT / OUTBOUND_PORT
        for (ProcessedClassInstance pci : processedClasses) {
            if (pci == null) {
                continue;
            }
            ClassInstance cls = pci.getClassInstance();
            ArchitecturalSignalsDTO signals = getSignals(pci);
            if (cls == null || signals == null || cls.getJavaFileType() != JavaFileType.INTERFACE) {
                continue;
            }
            HexagonalRole initialRole = signals.getHexagonalRole();
            if (initialRole == HexagonalRole.TESTING
                    || initialRole == HexagonalRole.DRIVEN_ADAPTER
                    || initialRole == HexagonalRole.DRIVING_ADAPTER
                    || cls.getLayerAnnotation() == LayerAnnotation.TESTING
                    || cls.getLayerAnnotation() == LayerAnnotation.REPOSITORY
                    || cls.getLayerAnnotation() == LayerAnnotation.CONTROLLER) {
                continue;
            }
            Set<String> normalizedAnnotations = normalizeAnnotations(cls.getAnnotations());
            if (hasAnySegment(normalizedAnnotations, DRIVING_ANNOTATIONS)
                    || hasAnySegment(normalizedAnnotations, DRIVEN_ANNOTATIONS)) {
                continue;
            }

            String ifaceId = resolveId(pci);
            List<ProcessedClassInstance> implementors = ifaceId != null
                    ? implementorsByInterfaceId.getOrDefault(ifaceId, Collections.emptyList())
                    : Collections.emptyList();
            Set<String> implementorIds = implementors.stream()
                    .map(this::resolveId)
                    .filter(id -> id != null)
                    .collect(Collectors.toSet());

            // Consumers = dependentClasses that are NOT themselves implementors of this interface
            List<ProcessedClassInstance> consumers = new ArrayList<>();
            if (cls.getDependentClasses() != null) {
                for (String depId : cls.getDependentClasses()) {
                    if (implementorIds.contains(depId)) {
                        continue;
                    }
                    ProcessedClassInstance consumer = byId.get(depId);
                    if (consumer != null) {
                        consumers.add(consumer);
                    }
                }
            }

            boolean implementedByDriven = implementors.stream().anyMatch(this::isDrivenLike);
            boolean implementedByAppOrDomain = implementors.stream()
                    .filter(impl -> impl.getClassInstance() != null
                            && impl.getClassInstance().getJavaFileType() != JavaFileType.INTERFACE)
                    .anyMatch(this::isAppOrDomainOrUnknown);
            boolean usedByDriving = consumers.stream().anyMatch(this::isDrivingLike);
            boolean usedByAppOrDomain = consumers.stream().anyMatch(this::isAppOrDomainOrUnknown);

            Set<String> pkgSegments = extractPackageSegments(cls);
            boolean pkgInbound = pkgSegments.contains("in")
                    || pkgSegments.contains("inbound")
                    || pkgSegments.contains("input");
            boolean pkgOutbound = pkgSegments.contains("out")
                    || pkgSegments.contains("outbound")
                    || pkgSegments.contains("output");

            if (usedByDriving && implementedByAppOrDomain && !implementedByDriven) {
                signals.setPort(true);
                signals.setHexagonalRole(HexagonalRole.INBOUND_PORT);
            } else if (implementedByDriven && !implementedByAppOrDomain) {
                // Even if consumed directly by a DRIVING_ADAPTER (a hexagonal violation),
                // an interface implemented exclusively by a DRIVEN_ADAPTER is an OUTBOUND_PORT.
                signals.setPort(true);
                signals.setHexagonalRole(HexagonalRole.OUTBOUND_PORT);
            } else if (implementedByDriven && usedByAppOrDomain) {
                signals.setPort(true);
                signals.setHexagonalRole(HexagonalRole.OUTBOUND_PORT);
            } else if (signals.isPort() || initialRole == HexagonalRole.PORT) {
                signals.setPort(true);
                if (pkgInbound) {
                    signals.setHexagonalRole(HexagonalRole.INBOUND_PORT);
                } else if (pkgOutbound) {
                    signals.setHexagonalRole(HexagonalRole.OUTBOUND_PORT);
                } else if (usedByDriving) {
                    signals.setHexagonalRole(HexagonalRole.INBOUND_PORT);
                } else if (usedByAppOrDomain) {
                    signals.setHexagonalRole(HexagonalRole.OUTBOUND_PORT);
                } else {
                    signals.setHexagonalRole(HexagonalRole.PORT);
                }
            }
        }

        // Pass 2: promote concrete/abstract classes implementing an INBOUND_PORT to APPLICATION
        for (Map.Entry<String, List<ProcessedClassInstance>> entry : implementorsByInterfaceId.entrySet()) {
            ProcessedClassInstance iface = byId.get(entry.getKey());
            ArchitecturalSignalsDTO ifaceSignals = getSignals(iface);
            if (ifaceSignals == null || ifaceSignals.getHexagonalRole() != HexagonalRole.INBOUND_PORT) {
                continue;
            }
            for (ProcessedClassInstance impl : entry.getValue()) {
                if (impl.getClassInstance() == null
                        || impl.getClassInstance().getJavaFileType() == JavaFileType.INTERFACE) {
                    continue;
                }
                ArchitecturalSignalsDTO implSignals = getSignals(impl);
                if (implSignals == null) {
                    continue;
                }
                HexagonalRole implRole = implSignals.getHexagonalRole();
                if (implRole == HexagonalRole.DOMAIN || implRole == HexagonalRole.UNKNOWN) {
                    implSignals.setHexagonalRole(HexagonalRole.APPLICATION);
                }
            }
        }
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
        Set<String> normalized = new HashSet<>();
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
        for (String annotation : normalizedAnnotations) {
            if (FRAMEWORK_ANNOTATIONS.contains(annotation)) {
                return false;
            }
        }
        if (classifiedDependencies == null || classifiedDependencies.isEmpty()) {
            return true;
        }
        List<String> springImports = classifiedDependencies.get(ImportCategory.SPRING);
        if (springImports != null && !springImports.isEmpty()) {
            return false;
        }
        List<String> nodeFrameworkImports = classifiedDependencies.get(ImportCategory.NODE_FRAMEWORK);
        if (nodeFrameworkImports != null && !nodeFrameworkImports.isEmpty()) {
            return false;
        }
        for (List<String> imports : classifiedDependencies.values()) {
            if (imports == null) {
                continue;
            }
            for (String imp : imports) {
                if (imp == null) {
                    continue;
                }
                for (String prefix : INFRASTRUCTURE_IMPORT_PREFIXES) {
                    boolean matches = (prefix.endsWith(".") || prefix.endsWith("/"))
                            ? imp.startsWith(prefix)
                            : (imp.equals(prefix) || imp.startsWith(prefix + "/"));
                    if (matches) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    private boolean isPortInterface(
            ClassInstance classInstance,
            Set<String> packageSegments,
            Set<String> normalizedAnnotations,
            boolean domainPure) {
        if (classInstance.getJavaFileType() != JavaFileType.INTERFACE) {
            return false;
        }
        LayerAnnotation layer = classInstance.getLayerAnnotation();
        if (layer == LayerAnnotation.TESTING
                || layer == LayerAnnotation.REPOSITORY
                || layer == LayerAnnotation.CONTROLLER) {
            return false;
        }
        if (hasAnySegment(normalizedAnnotations, DRIVING_ANNOTATIONS)
                || hasAnySegment(normalizedAnnotations, DRIVEN_ANNOTATIONS)) {
            return false;
        }
        boolean hasExplicitPortPkg = hasAnySegment(packageSegments, PORT_PACKAGE_SEGMENTS);
        if (hasExplicitPortPkg) {
            return true;
        }
        // Auxiliary interfaces inside adapter/infrastructure packages are not ports unless under port/ports/spi
        if (hasAnySegment(packageSegments, ADAPTER_CONTAINER_SEGMENTS)) {
            return false;
        }
        String name = classInstance.getName() != null ? classInstance.getName() : "";
        if (name.endsWith("Port")
                || name.endsWith("UseCase")
                || name.endsWith("Gateway")) {
            return true;
        }
        return domainPure
                && name.endsWith("Repository")
                && (hasAnySegment(packageSegments, DOMAIN_PACKAGE_SEGMENTS)
                        || hasAnySegment(packageSegments, APPLICATION_PACKAGE_SEGMENTS));
    }

    private HexagonalRole resolveHexagonalRole(
            ClassInstance classInstance,
            Set<String> packageSegments,
            Set<String> normalizedAnnotations,
            boolean domainPure,
            boolean isPort) {
        LayerAnnotation layer = classInstance.getLayerAnnotation();
        if (layer == LayerAnnotation.TESTING) {
            return HexagonalRole.TESTING;
        }
        if (layer == LayerAnnotation.CONTROLLER || hasAnySegment(normalizedAnnotations, DRIVING_ANNOTATIONS)) {
            return HexagonalRole.DRIVING_ADAPTER;
        }
        if (layer == LayerAnnotation.REPOSITORY
                || layer == LayerAnnotation.ENTITY
                || layer == LayerAnnotation.DOCUMENT
                || hasAnySegment(normalizedAnnotations, DRIVEN_ANNOTATIONS)) {
            return HexagonalRole.DRIVEN_ADAPTER;
        }
        if (isPort) {
            return HexagonalRole.PORT;
        }

        boolean inAdapterPkg = hasAnySegment(packageSegments, ADAPTER_CONTAINER_SEGMENTS);

        // Evaluate explicit directional cues BEFORE ambiguous technology segments (web/rest/grpc)
        if ((inAdapterPkg && packageSegments.contains("out"))
                || hasAnySegment(packageSegments, EXPLICIT_DRIVEN_SEGMENTS)) {
            return HexagonalRole.DRIVEN_ADAPTER;
        }
        if ((inAdapterPkg && packageSegments.contains("in"))
                || hasAnySegment(packageSegments, EXPLICIT_DRIVING_SEGMENTS)) {
            return HexagonalRole.DRIVING_ADAPTER;
        }
        if (hasAnySegment(packageSegments, TECH_DRIVING_SEGMENTS)) {
            return HexagonalRole.DRIVING_ADAPTER;
        }
        if (inAdapterPkg) {
            return HexagonalRole.DRIVEN_ADAPTER;
        }
        if (layer == LayerAnnotation.SERVICE
                || hasAnySegment(packageSegments, APPLICATION_PACKAGE_SEGMENTS)) {
            return HexagonalRole.APPLICATION;
        }
        if (hasAnySegment(packageSegments, DOMAIN_PACKAGE_SEGMENTS) || domainPure) {
            return HexagonalRole.DOMAIN;
        }
        return HexagonalRole.UNKNOWN;
    }

    private Set<String> extractPackageSegments(ClassInstance classInstance) {
        String pkg = classInstance.getPackageName();
        if (pkg == null || pkg.isBlank() || "default".equals(pkg)) {
            return Collections.emptySet();
        }
        return Arrays.stream(pkg.toLowerCase(Locale.ROOT).split("[./\\\\]+"))
                .filter(s -> !s.isBlank())
                .collect(Collectors.toSet());
    }

    private boolean hasAnySegment(Set<String> elements, Set<String> candidates) {
        for (String elem : elements) {
            if (candidates.contains(elem)) {
                return true;
            }
        }
        return false;
    }
}
