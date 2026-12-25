package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.GitMetadataDTO;
import org.springframework.stereotype.Service;

import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

/**
 * Extracts Git metadata directly from {@code .git} files (no external {@code git} CLI required).
 */
@Service
public class GitMetadataService {

    public Optional<GitMetadataDTO> extractFromDirectory(File rootDir, String sourceType) {
        Path canonicalRoot = resolveExistingDirectory(rootDir);
        if (canonicalRoot == null) {
            return Optional.empty();
        }
        Path gitDir = findGitDir(canonicalRoot);
        if (gitDir == null) {
            return Optional.empty();
        }

        String branch = null;
        String commitHash = null;
        String repositoryUrl = extractOriginUrl(gitDir);

        Path headFile = resolveContainedFile(gitDir, "HEAD");
        if (headFile != null) {
            try {
                String headContent = Files.readString(headFile, StandardCharsets.UTF_8).trim();
                if (headContent.startsWith("ref:")) {
                    String ref = headContent.substring(4).trim();
                    branch = ref.startsWith("refs/heads/") ? ref.substring("refs/heads/".length()) : ref;
                    commitHash = resolveRefHash(gitDir, ref);
                } else if (headContent.matches("^[0-9a-fA-F]{7,40}$")) {
                    commitHash = abbreviateHash(headContent);
                }
            } catch (IOException ignored) {
                // Best-effort metadata extraction
            }
        }

        if (branch == null && commitHash == null && repositoryUrl == null) {
            return Optional.empty();
        }

        return Optional.of(GitMetadataDTO.builder()
                .repositoryUrl(repositoryUrl)
                .branch(branch)
                .commitHash(commitHash)
                .sourceType(sourceType)
                .build());
    }

    private Path resolveExistingDirectory(File dir) {
        if (dir == null) {
            return null;
        }
        try {
            Path real = dir.toPath().toRealPath();
            return Files.isDirectory(real) ? real : null;
        } catch (IOException ignored) {
            return null;
        }
    }

    private Path findGitDir(Path canonicalRoot) {
        Path direct = resolveGitEntry(canonicalRoot, canonicalRoot.resolve(".git"));
        if (direct != null) {
            return direct;
        }
        // Check one level down (e.g. extracted ZIP with single top-level folder)
        try (Stream<Path> children = Files.list(canonicalRoot)) {
            List<Path> dirs = children
                    .filter(Files::isDirectory)
                    .limit(2)
                    .toList();
            if (dirs.size() == 1) {
                Path child = dirs.get(0).normalize();
                if (child.startsWith(canonicalRoot)) {
                    return resolveGitEntry(canonicalRoot, child.resolve(".git"));
                }
            }
        } catch (IOException ignored) {
            // Best-effort metadata extraction
        }
        return null;
    }

    private Path resolveGitEntry(Path canonicalRoot, Path gitEntry) {
        Path normalizedEntry = gitEntry.normalize();
        if (!normalizedEntry.startsWith(canonicalRoot)) {
            return null;
        }
        if (Files.isDirectory(normalizedEntry)) {
            return toRealPathWithin(canonicalRoot, normalizedEntry);
        }
        // Support worktrees/submodules where .git is a file containing "gitdir: <path>" within rootDir
        if (Files.isRegularFile(normalizedEntry)) {
            return resolveGitDirPointer(canonicalRoot, normalizedEntry);
        }
        return null;
    }

    private Path resolveGitDirPointer(Path canonicalRoot, Path gitFile) {
        try {
            String content = Files.readString(gitFile, StandardCharsets.UTF_8).trim();
            if (!content.startsWith("gitdir:")) {
                return null;
            }
            String rawTarget = content.substring("gitdir:".length()).trim();
            Path target = Path.of(rawTarget);
            if (!target.isAbsolute()) {
                Path parent = gitFile.getParent();
                if (parent == null) {
                    return null;
                }
                target = parent.resolve(rawTarget);
            }
            Path realTarget = toRealPathWithin(canonicalRoot, target);
            return realTarget != null && Files.isDirectory(realTarget) ? realTarget : null;
        } catch (IOException | IllegalArgumentException ignored) {
            // Ignore unreadable or invalid .git pointer file
            return null;
        }
    }

    private Path resolveContainedFile(Path canonicalBase, String relativePath) {
        if (relativePath == null || relativePath.isBlank() || relativePath.contains("..")) {
            return null;
        }
        Path candidate = canonicalBase.resolve(relativePath).normalize();
        if (!candidate.startsWith(canonicalBase)) {
            return null;
        }
        Path real = toRealPathWithin(canonicalBase, candidate);
        return real != null && Files.isRegularFile(real) ? real : null;
    }

    private Path toRealPathWithin(Path canonicalBase, Path candidate) {
        try {
            Path real = candidate.toRealPath();
            return real.startsWith(canonicalBase) ? real : null;
        } catch (IOException ignored) {
            return null;
        }
    }

    private String resolveRefHash(Path gitDir, String ref) throws IOException {
        if (ref == null || !ref.startsWith("refs/") || ref.contains("..")) {
            return null;
        }
        Path refFile = resolveContainedFile(gitDir, ref);
        if (refFile != null) {
            String fullHash = Files.readString(refFile, StandardCharsets.UTF_8).trim();
            return abbreviateHash(fullHash);
        }
        return resolvePackedRefHash(gitDir, ref);
    }

    private String resolvePackedRefHash(Path gitDir, String ref) throws IOException {
        Path packedRefs = resolveContainedFile(gitDir, "packed-refs");
        if (packedRefs == null) {
            return null;
        }
        List<String> lines = Files.readAllLines(packedRefs, StandardCharsets.UTF_8);
        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.isEmpty() || trimmed.startsWith("#") || trimmed.startsWith("^")) {
                continue;
            }
            String[] parts = trimmed.split("\\s+");
            if (parts.length == 2 && parts[1].equals(ref)) {
                return abbreviateHash(parts[0]);
            }
        }
        return null;
    }

    private String abbreviateHash(String fullHash) {
        return fullHash.length() >= 7 ? fullHash.substring(0, Math.min(8, fullHash.length())) : fullHash;
    }

    private String extractOriginUrl(Path gitDir) {
        Path configFile = resolveContainedFile(gitDir, "config");
        if (configFile == null) {
            return null;
        }
        try {
            List<String> lines = Files.readAllLines(configFile, StandardCharsets.UTF_8);
            boolean inOrigin = false;
            for (String line : lines) {
                String trimmed = line.trim();
                if (trimmed.startsWith("[")) {
                    inOrigin = trimmed.equalsIgnoreCase("[remote \"origin\"]");
                } else if (inOrigin && trimmed.matches("^url\\s*=.*")) {
                    int eq = trimmed.indexOf('=');
                    if (eq > 0) {
                        return sanitizeRepositoryUrl(trimmed.substring(eq + 1).trim());
                    }
                }
            }
        } catch (IOException ignored) {
            // Best-effort metadata extraction
        }
        return null;
    }

    private String sanitizeRepositoryUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return null;
        }
        if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
            try {
                URI uri = URI.create(rawUrl);
                if (uri.getUserInfo() != null) {
                    URI sanitized = new URI(
                            uri.getScheme(),
                            null,
                            uri.getHost(),
                            uri.getPort(),
                            uri.getPath(),
                            uri.getQuery(),
                            uri.getFragment()
                    );
                    return sanitized.toString();
                }
            } catch (Exception ignored) {
                return null;
            }
        }
        return rawUrl;
    }
}
