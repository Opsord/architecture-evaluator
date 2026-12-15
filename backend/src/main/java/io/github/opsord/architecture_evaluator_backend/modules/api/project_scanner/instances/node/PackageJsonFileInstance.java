package io.github.opsord.architecture_evaluator_backend.modules.api.project_scanner.instances.node;

import lombok.Data;

import java.util.Map;

@Data
public class PackageJsonFileInstance {
    private String name;
    private String version;
    private Map<String, String> dependencies;
    private Map<String, String> devDependencies;
}
