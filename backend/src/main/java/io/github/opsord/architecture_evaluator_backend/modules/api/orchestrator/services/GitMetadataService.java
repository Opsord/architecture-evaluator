package io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.GitMetadataDTO;
import org.springframework.stereotype.Service;

import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.Optional;

/**
 * Extracts Git metadata directly from {@code .git} files (no external {@code git} CLI required).
 */
@Service
public class GitMetadataService {

    public Optional<GitMetadataDTO> extractFromDirectory(File rootDir, String sourceType) {
        if (rootDir == null || !rootDir.isDirectory()) {
            return Optional.empty();
        }
        File gitDir = findGitDir(rootDir);
        if (gitDir == null || !gitDir.isDirectory()) {
            return Optional.empty();
        }

        String branch = null;
        String commitHash = null;
        String repositoryUrl = extractOriginUrl(new File(gitDir, "config"));

        File headFile = new File(gitDir, "HEAD");
        if (headFile.isFile()) {
            try {
                String headContent = Files.readString(headFile.toPath(), StandardCharsets.UTF_8).trim();
                if (headContent.startsWith("ref:")) {
                    String ref = headContent.substring(4).trim();
                    branch = ref.startsWith("refs/heads/") ? ref.substring("refs/heads/".length()) : ref;
                    commitHash = resolveRefHash(gitDir, ref);
                } else if (headContent.matches("^[0-9a-fA-F]{7,40}$")) {
                    commitHash = headContent.substring(0, Math.min(8, headContent.length()));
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

    private File findGitDir(File rootDir) {
        File direct = resolveGitEntry(rootDir, new File(rootDir, ".git"));
        if (direct != null) {
            return direct;
        }
        // Check one level down (e.g. extracted ZIP with single top-level folder)
        File[] children = rootDir.listFiles(File::isDirectory);
        if (children != null && children.length == 1) {
            return resolveGitEntry(rootDir, new File(children[0], ".git"));
        }
        return null;
    }

    private File resolveGitEntry(File rootDir, File gitEntry) {
        if (gitEntry.isDirectory()) {
            return gitEntry;
        }
        // Support worktrees/submodules where .git is a file containing "gitdir: <path>" within rootDir
        if (gitEntry.isFile()) {
            try {
                String content = Files.readString(gitEntry.toPath(), StandardCharsets.UTF_8).trim();
                if (content.startsWith("gitdir:")) {
                    String rawTarget = content.substring("gitdir:".length()).trim();
                    File target = new File(rawTarget);
                    if (!target.isAbsolute()) {
                        target = new File(gitEntry.getParentFile(), rawTarget);
                    }
                    String canonicalRoot = rootDir.getCanonicalPath();
                    String canonicalTarget = target.getCanonicalPath();
                    if (canonicalTarget.startsWith(canonicalRoot + File.separator) && target.isDirectory()) {
                        return target;
                    }
                }
            } catch (IOException ignored) {
                // Ignore unreadable .git file
            }
        }
        return null;
    }

    private String resolveRefHash(File gitDir, String ref) throws IOException {
        if (ref == null || !ref.startsWith("refs/") || ref.contains("..")) {
            return null;
        }
        File refFile = new File(gitDir, ref);
        String canonicalGitDir = gitDir.getCanonicalPath();
        String canonicalRefFile = refFile.getCanonicalPath();
        if (!canonicalRefFile.startsWith(canonicalGitDir + File.separator)) {
            return null;
        }
        if (refFile.isFile()) {
            String fullHash = Files.readString(refFile.toPath(), StandardCharsets.UTF_8).trim();
            return fullHash.length() >= 7 ? fullHash.substring(0, Math.min(8, fullHash.length())) : fullHash;
        }
        File packedRefs = new File(gitDir, "packed-refs");
        if (packedRefs.isFile()) {
            List<String> lines = Files.readAllLines(packedRefs.toPath(), StandardCharsets.UTF_8);
            for (String line : lines) {
                String trimmed = line.trim();
                if (trimmed.isEmpty() || trimmed.startsWith("#") || trimmed.startsWith("^")) {
                    continue;
                }
                String[] parts = trimmed.split("\\s+");
                if (parts.length == 2 && parts[1].equals(ref)) {
                    String fullHash = parts[0];
                    return fullHash.length() >= 7 ? fullHash.substring(0, Math.min(8, fullHash.length())) : fullHash;
                }
            }
        }
        return null;
    }

    private String extractOriginUrl(File configFile) {
        if (!configFile.isFile()) {
            return null;
        }
        try {
            List<String> lines = Files.readAllLines(configFile.toPath(), StandardCharsets.UTF_8);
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
