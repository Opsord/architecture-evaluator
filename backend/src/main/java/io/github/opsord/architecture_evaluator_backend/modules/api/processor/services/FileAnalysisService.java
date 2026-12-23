package io.github.opsord.architecture_evaluator_backend.modules.api.processor.services;

import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.class_instance.parts.JavaFileType;
import io.github.opsord.architecture_evaluator_backend.modules.api.parser.instances.file_instance.FileInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.ClassAnalysisInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.ProcessedClassInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.dto.parts.ImportCategory;
import io.github.opsord.architecture_evaluator_backend.modules.api.processor.services.parts.ImportClassifierService;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.gradle.GradleFileInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.node.PackageJsonFileInstance;
import io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.pom.PomFileInstance;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class FileAnalysisService {

    private final ClassAnalysisService classAnalysisService;
    private final ImportClassifierService importClassifierService;

    public List<ProcessedClassInstance> analyseFileInstance(
            FileInstance fileInstance,
            String internalBasePackage,
            Optional<PomFileInstance> pomFileInstance) {
        return analyseFileInstance(fileInstance, internalBasePackage, pomFileInstance, Optional.empty());
    }

    public List<ProcessedClassInstance> analyseFileInstance(
            FileInstance fileInstance,
            String internalBasePackage,
            Optional<PomFileInstance> pomFileInstance,
            Optional<GradleFileInstance> gradleFileInstance) {
        int[] metrics = computeBasicMetrics(fileInstance);
        Map<ImportCategory, List<String>> classifiedDependencies = classifyFileDependencies(
                pomFileInstance, gradleFileInstance, fileInstance, internalBasePackage);
        if (fileInstance.getClasses() == null || fileInstance.getClasses().isEmpty()) {
            return List.of();
        }

        String filePath = toPortablePath(fileInstance.getFilePath());
        List<ProcessedClassInstance> result = new ArrayList<>(fileInstance.getClasses().size());
        for (var classInstance : fileInstance.getClasses()) {
            ClassAnalysisInstance analysis = classAnalysisService.analyseClassInstance(
                    classInstance,
                    classifiedDependencies);
            analysis.setClassCount(metrics[0]);
            analysis.setInterfaceCount(metrics[1]);
            analysis.setStatementCount(metrics[2]);

            ProcessedClassInstance pci = new ProcessedClassInstance();
            pci.setClassInstance(classInstance);
            pci.setClassAnalysisInstance(analysis);
            pci.setFilePath(filePath);
            result.add(pci);
        }

        return result;
    }

    public List<ProcessedClassInstance> analyseNodeFileInstance(
            FileInstance fileInstance,
            Optional<PackageJsonFileInstance> packageJson) {
        int[] metrics = computeBasicMetrics(fileInstance);
        Map<ImportCategory, List<String>> classifiedDependencies =
                importClassifierService.classifyNodeDependencies(packageJson, fileInstance);
        if (fileInstance.getClasses() == null || fileInstance.getClasses().isEmpty()) {
            return List.of();
        }

        String filePath = toPortablePath(fileInstance.getFilePath());
        List<ProcessedClassInstance> result = new ArrayList<>(fileInstance.getClasses().size());
        for (var classInstance : fileInstance.getClasses()) {
            ClassAnalysisInstance analysis = classAnalysisService.analyseClassInstance(
                    classInstance,
                    classifiedDependencies);
            analysis.setClassCount(metrics[0]);
            analysis.setInterfaceCount(metrics[1]);
            analysis.setStatementCount(metrics[2]);

            ProcessedClassInstance pci = new ProcessedClassInstance();
            pci.setClassInstance(classInstance);
            pci.setClassAnalysisInstance(analysis);
            pci.setFilePath(filePath);
            result.add(pci);
        }

        return result;
    }

    private String toPortablePath(String filePath) {
        return filePath != null ? filePath.replace('\\', '/') : null;
    }

    private int[] computeBasicMetrics(FileInstance fileInstance) {
        int classCount = 0;
        int interfaceCount = 0;
        int statementCount = 0;

        if (fileInstance.getClasses() != null) {
            for (var classInstance : fileInstance.getClasses()) {
                JavaFileType type = classInstance.getJavaFileType();
                if (type != null) {
                    switch (type) {
                        case CLASS, ABSTRACT_CLASS, RECORD, ENUM, EXCEPTION, MODULE -> classCount++;
                        case INTERFACE, ANNOTATION -> interfaceCount++;
                        default -> {
                            // UNKNOWN not counted
                        }
                    }
                }

                if (classInstance.getStatements() != null) {
                    statementCount += classInstance.getStatements().size();
                }
            }
        }

        return new int[] { classCount, interfaceCount, statementCount };
    }

    private Map<ImportCategory, List<String>> classifyFileDependencies(
            Optional<PomFileInstance> pomFileInstance,
            Optional<GradleFileInstance> gradleFileInstance,
            FileInstance fileInstance,
            String internalBasePackage) {
        return importClassifierService.classifyDependencies(
                pomFileInstance, gradleFileInstance, fileInstance, internalBasePackage);
    }
}
