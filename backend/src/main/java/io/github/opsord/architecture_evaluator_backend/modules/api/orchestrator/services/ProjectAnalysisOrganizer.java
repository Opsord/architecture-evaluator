package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.ProjectAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.parts.LayerAnnotation;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.ProcessedClassInstance;

import java.util.List;

final class ProjectAnalysisOrganizer {

    private ProjectAnalysisOrganizer() {
    }

    static ProjectAnalysisInstance organize(List<ProcessedClassInstance> processedClasses) {
        ProjectAnalysisInstance instance = new ProjectAnalysisInstance();
        instance.setEntities(filterByLayer(processedClasses, LayerAnnotation.ENTITY));
        instance.setDocuments(filterByLayer(processedClasses, LayerAnnotation.DOCUMENT));
        instance.setRepositories(filterByLayer(processedClasses, LayerAnnotation.REPOSITORY));
        instance.setServices(filterByLayer(processedClasses, LayerAnnotation.SERVICE));
        instance.setControllers(filterByLayer(processedClasses, LayerAnnotation.CONTROLLER));
        instance.setTestClasses(filterByLayer(processedClasses, LayerAnnotation.TESTING));
        instance.setOtherClasses(processedClasses.stream()
                .filter(pci -> pci.getClassInstance().getLayerAnnotation() == LayerAnnotation.OTHER
                        || pci.getClassInstance().getLayerAnnotation() == LayerAnnotation.UNKNOWN)
                .toList());
        return instance;
    }

    private static List<ProcessedClassInstance> filterByLayer(
            List<ProcessedClassInstance> classes,
            LayerAnnotation layer) {
        return classes.stream()
                .filter(pci -> pci.getClassInstance().getLayerAnnotation() == layer)
                .toList();
    }
}
