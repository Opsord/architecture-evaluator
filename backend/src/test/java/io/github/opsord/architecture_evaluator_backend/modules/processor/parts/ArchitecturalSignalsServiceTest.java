package io.github.opsord.architecture_evaluator_backend.modules.processor.parts;

import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.ClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.parts.JavaFileType;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.parts.LayerAnnotation;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.ClassAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.ProcessedClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.ArchitecturalSignalsDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.HexagonalRole;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.ImportCategory;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.ArchitecturalSignalsService;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ArchitecturalSignalsServiceTest {

    private final ArchitecturalSignalsService service = new ArchitecturalSignalsService();

    @Test
    void nullAndEmptyInputsAreHandledSafely() {
        ArchitecturalSignalsDTO nullSignals = service.analyzeSignals(null, null);
        assertEquals(HexagonalRole.UNKNOWN, nullSignals.getHexagonalRole());
        assertFalse(nullSignals.isDomainPure());
        assertFalse(nullSignals.isPort());

        assertDoesNotThrow(() -> service.refineSignalsWithProjectGraph(null));
        assertDoesNotThrow(() -> service.refineSignalsWithProjectGraph(List.of()));

        ProcessedClassInstance incomplete = new ProcessedClassInstance();
        assertDoesNotThrow(() -> service.refineSignalsWithProjectGraph(
                Arrays.asList(null, incomplete)));
    }

    @Test
    void feignClientAndInternalInfraInterfaceStayDrivenAdapter() {
        ProcessedClassInstance feign = buildProcessed(
                "com.acme.orders.port.PaymentGateway", "PaymentGateway", "com.acme.orders.port",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of("FeignClient"),
                List.of(), List.of("com.acme.orders.app.OrderService"),
                List.of(), List.of(), Map.of());

        ProcessedClassInstance sqlDialect = buildProcessed(
                "com.acme.orders.infra.persistence.SqlDialect", "SqlDialect", "com.acme.orders.infra.persistence",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of("com.acme.orders.infra.persistence.PostgresSqlDialect"),
                List.of(), List.of(), Map.of());

        ProcessedClassInstance postgresDialect = buildProcessed(
                "com.acme.orders.infra.persistence.PostgresSqlDialect", "PostgresSqlDialect", "com.acme.orders.infra.persistence",
                JavaFileType.CLASS, LayerAnnotation.OTHER, List.of(),
                List.of("com.acme.orders.infra.persistence.SqlDialect"), List.of(),
                List.of("SqlDialect"), List.of(), Map.of());

        service.refineSignalsWithProjectGraph(List.of(feign, sqlDialect, postgresDialect));

        assertEquals(
                HexagonalRole.DRIVEN_ADAPTER,
                feign.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
        assertFalse(feign.getClassAnalysisInstance().getArchitecturalSignals().isPort());
        assertEquals(
                HexagonalRole.DRIVEN_ADAPTER,
                sqlDialect.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
        assertFalse(sqlDialect.getClassAnalysisInstance().getArchitecturalSignals().isPort());
    }

    @Test
    void subInterfaceChainPropagatesToConcreteAdapterAndOutboundPackageWinsOverDrivingConsumer() {
        ProcessedClassInstance basePort = buildProcessed(
                "com.acme.orders.core.BaseOrderPort", "BaseOrderPort", "com.acme.orders.core",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of("com.acme.orders.core.AuditedOrderPort"),
                List.of(), List.of(), Map.of());

        ProcessedClassInstance subPort = buildProcessed(
                "com.acme.orders.core.AuditedOrderPort", "AuditedOrderPort", "com.acme.orders.core",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of("com.acme.orders.core.BaseOrderPort"), List.of("com.acme.orders.infra.JpaOrderAdapter"),
                List.of(), List.of("BaseOrderPort"), Map.of());

        ProcessedClassInstance adapter = buildProcessed(
                "com.acme.orders.infra.JpaOrderAdapter", "JpaOrderAdapter", "com.acme.orders.infra",
                JavaFileType.CLASS, LayerAnnotation.REPOSITORY, List.of("Repository"),
                List.of("com.acme.orders.core.AuditedOrderPort"), List.of(),
                List.of("AuditedOrderPort"), List.of(), Map.of());

        ProcessedClassInstance unimplementedOutPort = buildProcessed(
                "com.acme.orders.port.out.RemoteBillingPort", "RemoteBillingPort", "com.acme.orders.port.out",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of("com.acme.orders.web.BillingController"),
                List.of(), List.of(), Map.of());

        ProcessedClassInstance controller = buildProcessed(
                "com.acme.orders.web.BillingController", "BillingController", "com.acme.orders.web",
                JavaFileType.CLASS, LayerAnnotation.CONTROLLER, List.of("RestController"),
                List.of("com.acme.orders.port.out.RemoteBillingPort"), List.of(),
                List.of(), List.of(), Map.of());

        service.refineSignalsWithProjectGraph(
                List.of(basePort, subPort, adapter, unimplementedOutPort, controller));

        assertEquals(
                HexagonalRole.OUTBOUND_PORT,
                basePort.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
        assertEquals(
                HexagonalRole.OUTBOUND_PORT,
                unimplementedOutPort.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
    }

    @Test
    void pureDomainClassIsClassifiedAsDomainAndPure() {
        ClassInstance cls = new ClassInstance();
        cls.setName("Order");
        cls.setPackageName("com.acme.orders.domain.model");
        cls.setJavaFileType(JavaFileType.CLASS);
        cls.setLayerAnnotation(LayerAnnotation.OTHER);
        cls.setAnnotations(List.of());

        ArchitecturalSignalsDTO signals = service.analyzeSignals(
                cls,
                Map.of(ImportCategory.JAVA_STANDARD, List.of("java.util.List")));

        assertEquals(HexagonalRole.DOMAIN, signals.getHexagonalRole());
        assertTrue(signals.isDomainPure());
        assertFalse(signals.isPort());
    }

    @Test
    void portInterfaceInPortsPackageIsClassifiedAsPort() {
        ClassInstance cls = new ClassInstance();
        cls.setName("OrderRepositoryPort");
        cls.setPackageName("com.acme.orders.application.port.out");
        cls.setJavaFileType(JavaFileType.INTERFACE);
        cls.setLayerAnnotation(LayerAnnotation.OTHER);
        cls.setAnnotations(List.of());

        ArchitecturalSignalsDTO signals = service.analyzeSignals(cls, Map.of());

        assertEquals(HexagonalRole.PORT, signals.getHexagonalRole());
        assertTrue(signals.isPort());
        assertTrue(signals.isDomainPure());
    }

    @Test
    void springDataRepositoryWithoutAnnotationStaysDrivenAdapterAndNotPort() {
        ClassInstance cls = new ClassInstance();
        cls.setName("OrderRepositoryPort");
        cls.setPackageName("com.acme.orders.adapter.out.port");
        cls.setJavaFileType(JavaFileType.INTERFACE);
        cls.setLayerAnnotation(LayerAnnotation.REPOSITORY);
        cls.setAnnotations(List.of());

        ArchitecturalSignalsDTO signals = service.analyzeSignals(cls, Map.of());

        assertEquals(HexagonalRole.DRIVEN_ADAPTER, signals.getHexagonalRole());
        assertFalse(signals.isPort());
    }

    @Test
    void outboundRestClientInAdapterOutRestIsDrivenAdapter() {
        ClassInstance cls = new ClassInstance();
        cls.setName("PaymentRestClient");
        cls.setPackageName("com.acme.orders.adapter.out.rest");
        cls.setJavaFileType(JavaFileType.CLASS);
        cls.setLayerAnnotation(LayerAnnotation.OTHER);
        cls.setAnnotations(List.of("Component"));

        ArchitecturalSignalsDTO signals = service.analyzeSignals(
                cls,
                Map.of(ImportCategory.SPRING, List.of("org.springframework.stereotype.Component")));

        assertEquals(HexagonalRole.DRIVEN_ADAPTER, signals.getHexagonalRole());
        assertFalse(signals.isDomainPure());
    }

    @Test
    void kafkaListenerAndScheduledAnnotationsAreDrivingAdapters() {
        ClassInstance kafka = new ClassInstance();
        kafka.setName("OrderEventsConsumer");
        kafka.setPackageName("com.acme.orders.messaging");
        kafka.setJavaFileType(JavaFileType.CLASS);
        kafka.setLayerAnnotation(LayerAnnotation.OTHER);
        kafka.setAnnotations(List.of("org.springframework.kafka.annotation.KafkaListener"));

        ArchitecturalSignalsDTO kafkaSignals = service.analyzeSignals(kafka, Map.of());
        assertEquals(HexagonalRole.DRIVING_ADAPTER, kafkaSignals.getHexagonalRole());
        assertFalse(kafkaSignals.isDomainPure());

        ClassInstance scheduled = new ClassInstance();
        scheduled.setName("CleanupJob");
        scheduled.setPackageName("com.acme.orders.jobs");
        scheduled.setJavaFileType(JavaFileType.CLASS);
        scheduled.setLayerAnnotation(LayerAnnotation.OTHER);
        scheduled.setAnnotations(List.of("Scheduled"));

        assertEquals(HexagonalRole.DRIVING_ADAPTER, service.analyzeSignals(scheduled, Map.of()).getHexagonalRole());
    }

    @Test
    void fqnRepositoryAnnotationPreventsPortClassification() {
        ClassInstance cls = new ClassInstance();
        cls.setName("OrderPort");
        cls.setPackageName("com.acme.orders.port");
        cls.setJavaFileType(JavaFileType.INTERFACE);
        cls.setLayerAnnotation(LayerAnnotation.OTHER);
        cls.setAnnotations(List.of("org.springframework.stereotype.Repository"));

        ArchitecturalSignalsDTO signals = service.analyzeSignals(cls, Map.of());
        assertEquals(HexagonalRole.DRIVEN_ADAPTER, signals.getHexagonalRole());
        assertFalse(signals.isPort());
    }

    @Test
    void restControllerIsClassifiedAsDrivingAdapterAndNotDomainPure() {
        ClassInstance cls = new ClassInstance();
        cls.setName("OrderController");
        cls.setPackageName("com.acme.orders.adapter.in.web");
        cls.setJavaFileType(JavaFileType.CLASS);
        cls.setLayerAnnotation(LayerAnnotation.CONTROLLER);
        cls.setAnnotations(List.of("RestController"));

        ArchitecturalSignalsDTO signals = service.analyzeSignals(
                cls,
                Map.of(ImportCategory.SPRING, List.of("org.springframework.web.bind.annotation.RestController")));

        assertEquals(HexagonalRole.DRIVING_ADAPTER, signals.getHexagonalRole());
        assertFalse(signals.isDomainPure());
        assertFalse(signals.isPort());
    }

    @Test
    void jpaEntityIsClassifiedAsDrivenAdapterAndNotDomainPure() {
        ClassInstance cls = new ClassInstance();
        cls.setName("OrderEntity");
        cls.setPackageName("com.acme.orders.adapter.out.persistence");
        cls.setJavaFileType(JavaFileType.CLASS);
        cls.setLayerAnnotation(LayerAnnotation.ENTITY);
        cls.setAnnotations(List.of("Entity"));

        ArchitecturalSignalsDTO signals = service.analyzeSignals(
                cls,
                Map.of(ImportCategory.JAVA_STANDARD, List.of("jakarta.persistence.Entity")));

        assertEquals(HexagonalRole.DRIVEN_ADAPTER, signals.getHexagonalRole());
        assertFalse(signals.isDomainPure());
    }

    @Test
    void serviceClassIsClassifiedAsApplication() {
        ClassInstance cls = new ClassInstance();
        cls.setName("CreateOrderUseCase");
        cls.setPackageName("com.acme.orders.application.usecase");
        cls.setJavaFileType(JavaFileType.CLASS);
        cls.setLayerAnnotation(LayerAnnotation.SERVICE);
        cls.setAnnotations(List.of("Service"));

        ArchitecturalSignalsDTO signals = service.analyzeSignals(
                cls,
                Map.of(ImportCategory.SPRING, List.of("org.springframework.stereotype.Service")));

        assertEquals(HexagonalRole.APPLICATION, signals.getHexagonalRole());
        assertFalse(signals.isDomainPure());
    }

    @Test
    void pureDomainRepositoryInterfaceIsClassifiedAsPort() {
        ClassInstance cls = new ClassInstance();
        cls.setName("OrderRepository");
        cls.setPackageName("com.acme.orders.domain.repository");
        cls.setJavaFileType(JavaFileType.INTERFACE);
        cls.setLayerAnnotation(LayerAnnotation.OTHER);
        cls.setAnnotations(List.of());

        ArchitecturalSignalsDTO signals = service.analyzeSignals(cls, Map.of());

        assertEquals(HexagonalRole.PORT, signals.getHexagonalRole());
        assertTrue(signals.isPort());
        assertTrue(signals.isDomainPure());
    }

    @Test
    void testClassIsClassifiedAsTestingAndNotPort() {
        ClassInstance cls = new ClassInstance();
        cls.setName("OrderPortTest");
        cls.setPackageName("com.acme.orders.port");
        cls.setJavaFileType(JavaFileType.INTERFACE);
        cls.setLayerAnnotation(LayerAnnotation.TESTING);
        cls.setAnnotations(List.of());

        ArchitecturalSignalsDTO signals = service.analyzeSignals(cls, Map.of());

        assertEquals(HexagonalRole.TESTING, signals.getHexagonalRole());
        assertFalse(signals.isPort());
    }

    @Test
    void refineSignalsDetectsOutboundPortStructurallyWithoutPortNaming() {
        ProcessedClassInstance tokenGen = buildProcessed(
                "com.acme.security.TokenGenerator", "TokenGenerator", "com.acme.security",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of("com.acme.app.InvitationService", "com.acme.infra.JwtTokenGenerator"),
                List.of(), List.of(), Map.of());

        ProcessedClassInstance invitationService = buildProcessed(
                "com.acme.app.InvitationService", "InvitationService", "com.acme.app",
                JavaFileType.CLASS, LayerAnnotation.SERVICE, List.of("Service"),
                List.of("com.acme.security.TokenGenerator"), List.of(),
                List.of(), List.of(), Map.of(ImportCategory.SPRING, List.of("org.springframework.stereotype.Service")));

        ProcessedClassInstance jwtImpl = buildProcessed(
                "com.acme.infra.JwtTokenGenerator", "JwtTokenGenerator", "com.acme.infra",
                JavaFileType.CLASS, LayerAnnotation.OTHER, List.of("Component"),
                List.of("com.acme.security.TokenGenerator"), List.of(),
                List.of("TokenGenerator<String>"), List.of(),
                Map.of(ImportCategory.SPRING, List.of("org.springframework.stereotype.Component")));

        service.refineSignalsWithProjectGraph(List.of(tokenGen, invitationService, jwtImpl));

        ArchitecturalSignalsDTO tokenSignals = tokenGen.getClassAnalysisInstance().getArchitecturalSignals();
        assertEquals(HexagonalRole.OUTBOUND_PORT, tokenSignals.getHexagonalRole());
        assertTrue(tokenSignals.isPort());
    }

    @Test
    void refineSignalsDetectsOutboundPortExtendedBySpringDataInterface() {
        ProcessedClassInstance orderPort = buildProcessed(
                "com.acme.orders.core.OrderStore", "OrderStore", "com.acme.orders.core",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of("com.acme.orders.app.OrderService", "com.acme.orders.infra.SpringDataOrderRepo"),
                List.of(), List.of(), Map.of());

        ProcessedClassInstance springRepo = buildProcessed(
                "com.acme.orders.infra.SpringDataOrderRepo", "SpringDataOrderRepo", "com.acme.orders.infra",
                JavaFileType.INTERFACE, LayerAnnotation.REPOSITORY, List.of(),
                List.of("com.acme.orders.core.OrderStore"), List.of(),
                List.of(), List.of("JpaRepository", "OrderStore"), Map.of());

        ProcessedClassInstance appService = buildProcessed(
                "com.acme.orders.app.OrderService", "OrderService", "com.acme.orders.app",
                JavaFileType.CLASS, LayerAnnotation.SERVICE, List.of("Service"),
                List.of("com.acme.orders.core.OrderStore"), List.of(),
                List.of(), List.of(), Map.of());

        service.refineSignalsWithProjectGraph(List.of(orderPort, springRepo, appService));

        assertEquals(
                HexagonalRole.OUTBOUND_PORT,
                orderPort.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
        assertEquals(
                HexagonalRole.DRIVEN_ADAPTER,
                springRepo.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
    }

    @Test
    void refineSignalsKeepsOutboundPortWhenViolatedByDrivingAdapter() {
        ProcessedClassInstance repoPort = buildProcessed(
                "com.acme.orders.port.OrderRepositoryPort", "OrderRepositoryPort", "com.acme.orders.port",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of("com.acme.orders.web.OrderController", "com.acme.orders.infra.JpaOrderAdapter"),
                List.of(), List.of(), Map.of());

        ProcessedClassInstance controller = buildProcessed(
                "com.acme.orders.web.OrderController", "OrderController", "com.acme.orders.web",
                JavaFileType.CLASS, LayerAnnotation.CONTROLLER, List.of("RestController"),
                List.of("com.acme.orders.port.OrderRepositoryPort"), List.of(),
                List.of(), List.of(), Map.of());

        ProcessedClassInstance jpaAdapter = buildProcessed(
                "com.acme.orders.infra.JpaOrderAdapter", "JpaOrderAdapter", "com.acme.orders.infra",
                JavaFileType.CLASS, LayerAnnotation.REPOSITORY, List.of("Repository"),
                List.of("com.acme.orders.port.OrderRepositoryPort"), List.of(),
                List.of("OrderRepositoryPort"), List.of(), Map.of());

        service.refineSignalsWithProjectGraph(List.of(repoPort, controller, jpaAdapter));

        assertEquals(
                HexagonalRole.OUTBOUND_PORT,
                repoPort.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
    }

    @Test
    void refineSignalsDetectsInboundPortAndPromotesSubclassViaAbstractClassToApplication() {
        ProcessedClassInstance createOrderPort = buildProcessed(
                "com.acme.core.CreateOrder", "CreateOrder", "com.acme.core",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of("com.acme.web.OrderController", "com.acme.core.AbstractCreateOrder"),
                List.of(), List.of(), Map.of());

        ProcessedClassInstance controller = buildProcessed(
                "com.acme.web.OrderController", "OrderController", "com.acme.web",
                JavaFileType.CLASS, LayerAnnotation.CONTROLLER, List.of("RestController"),
                List.of("com.acme.core.CreateOrder"), List.of(),
                List.of(), List.of(), Map.of(ImportCategory.SPRING, List.of("org.springframework.web.bind.annotation.RestController")));

        ProcessedClassInstance abstractHandler = buildProcessed(
                "com.acme.core.AbstractCreateOrder", "AbstractCreateOrder", "com.acme.core",
                JavaFileType.ABSTRACT_CLASS, LayerAnnotation.OTHER, List.of(),
                List.of("com.acme.core.CreateOrder"), List.of("com.acme.core.ConcreteCreateOrder"),
                List.of("CreateOrder"), List.of(), Map.of());

        ProcessedClassInstance concreteHandler = buildProcessed(
                "com.acme.core.ConcreteCreateOrder", "ConcreteCreateOrder", "com.acme.core",
                JavaFileType.CLASS, LayerAnnotation.OTHER, List.of("Component"),
                List.of("com.acme.core.AbstractCreateOrder"), List.of(),
                List.of(), List.of("AbstractCreateOrder"),
                Map.of(ImportCategory.SPRING, List.of("org.springframework.stereotype.Component")));

        service.refineSignalsWithProjectGraph(
                List.of(createOrderPort, controller, abstractHandler, concreteHandler));

        assertEquals(
                HexagonalRole.INBOUND_PORT,
                createOrderPort.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
        assertEquals(
                HexagonalRole.APPLICATION,
                abstractHandler.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
        assertEquals(
                HexagonalRole.APPLICATION,
                concreteHandler.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
    }

    @Test
    void refineSignalsInfersPortDirectionFromPackageWhenNoImplementors() {
        ProcessedClassInstance inPort = buildProcessed(
                "com.acme.orders.port.in.PlaceOrderPort", "PlaceOrderPort", "com.acme.orders.port.in",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of(), List.of(), List.of(), Map.of());

        ProcessedClassInstance outPort = buildProcessed(
                "com.acme.orders.port.out.LoadOrderPort", "LoadOrderPort", "com.acme.orders.port.out",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of(), List.of(), List.of(), Map.of());

        ProcessedClassInstance inputPort = buildProcessed(
                "com.acme.locations.application.ports.input.CountryQueryPort", "CountryQueryPort",
                "com.acme.locations.application.ports.input",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of(), List.of(), List.of(), Map.of());

        ProcessedClassInstance outputPort = buildProcessed(
                "com.acme.locations.application.ports.output.CountryPersistencePort", "CountryPersistencePort",
                "com.acme.locations.application.ports.output",
                JavaFileType.INTERFACE, LayerAnnotation.OTHER, List.of(),
                List.of(), List.of(), List.of(), List.of(), Map.of());

        service.refineSignalsWithProjectGraph(List.of(inPort, outPort, inputPort, outputPort));

        assertEquals(
                HexagonalRole.INBOUND_PORT,
                inPort.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
        assertEquals(
                HexagonalRole.OUTBOUND_PORT,
                outPort.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
        assertEquals(
                HexagonalRole.INBOUND_PORT,
                inputPort.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
        assertEquals(
                HexagonalRole.OUTBOUND_PORT,
                outputPort.getClassAnalysisInstance().getArchitecturalSignals().getHexagonalRole());
    }

    private ProcessedClassInstance buildProcessed(
            String fqn,
            String name,
            String pkg,
            JavaFileType type,
            LayerAnnotation layer,
            List<String> annotations,
            List<String> deps,
            List<String> dependents,
            List<String> implementedInterfaces,
            List<String> superClasses,
            Map<ImportCategory, List<String>> classifiedDeps) {
        ClassInstance cls = new ClassInstance();
        cls.setQualifiedName(fqn);
        cls.setName(name);
        cls.setPackageName(pkg);
        cls.setJavaFileType(type);
        cls.setLayerAnnotation(layer);
        cls.setAnnotations(annotations);
        cls.setClassDependencies(deps);
        cls.setDependentClasses(dependents);
        cls.setImplementedInterfaces(implementedInterfaces);
        cls.setSuperClasses(superClasses);

        ClassAnalysisInstance analysis = new ClassAnalysisInstance();
        analysis.setArchitecturalSignals(service.analyzeSignals(cls, classifiedDeps));

        ProcessedClassInstance pci = new ProcessedClassInstance();
        pci.setClassInstance(cls);
        pci.setClassAnalysisInstance(analysis);
        return pci;
    }
}
