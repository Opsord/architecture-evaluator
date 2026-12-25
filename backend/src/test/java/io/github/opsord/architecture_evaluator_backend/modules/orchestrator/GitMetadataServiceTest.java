package io.github.opsord.architecture_evaluator_backend.modules.orchestrator;

import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.instances.GitMetadataDTO;
import io.github.opsord.architecture_evaluator_backend.modules.api.orchestrator.services.GitMetadataService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GitMetadataServiceTest {

    private final GitMetadataService service = new GitMetadataService();

    @Test
    void returnsEmptyForNullNonExistentOrNonGitDirectory(@TempDir Path tempDir) {
        assertTrue(service.extractFromDirectory(null, "LOCAL").isEmpty());
        assertTrue(service.extractFromDirectory(tempDir.resolve("missing").toFile(), "LOCAL").isEmpty());
        assertTrue(service.extractFromDirectory(tempDir.toFile(), "LOCAL").isEmpty());
    }

    @Test
    void extractsFromSingleNestedFolderWithPackedRefsAndSanitizesCredentials(@TempDir Path tempDir) throws IOException {
        Path nested = tempDir.resolve("repo-main");
        Path gitDir = nested.resolve(".git");
        Files.createDirectories(gitDir);
        Files.writeString(gitDir.resolve("HEAD"), "ref: refs/heads/release/v1\n");
        Files.writeString(gitDir.resolve("packed-refs"), """
                # pack-refs with: peeled fully-peeled sorted
                abcdef1234567890abcdef1234567890abcdef12 refs/heads/release/v1
                ^9999999999999999999999999999999999999999
                """);
        Files.writeString(gitDir.resolve("config"), """
                [remote "origin"]
                    url = https://user:secret-token@github.com/acme/repo.git
                """);

        Optional<GitMetadataDTO> result = service.extractFromDirectory(tempDir.toFile(), "UPLOAD");

        assertTrue(result.isPresent());
        assertEquals("release/v1", result.get().getBranch());
        assertEquals("abcdef12", result.get().getCommitHash());
        assertEquals("https://github.com/acme/repo.git", result.get().getRepositoryUrl());
        assertEquals("UPLOAD", result.get().getSourceType());
    }

    @Test
    void extractsDetachedHeadAndWorktreeGitDirPointer(@TempDir Path tempDir) throws IOException {
        Path realGitDir = tempDir.resolve(".internal-git");
        Files.createDirectories(realGitDir);
        Files.writeString(realGitDir.resolve("HEAD"), "deadbeef1234567890abcdef1234567890abcdef\n");
        Files.writeString(tempDir.resolve(".git"), "gitdir: .internal-git\n");

        Optional<GitMetadataDTO> result = service.extractFromDirectory(tempDir.toFile(), "LOCAL");

        assertTrue(result.isPresent());
        assertEquals("deadbeef", result.get().getCommitHash());
    }

    @Test
    void rejectsGitDirPointerOutsideRootDirectory(@TempDir Path tempDir) throws IOException {
        Path outer = Files.createDirectories(tempDir.resolve("outer-git"));
        Files.writeString(outer.resolve("HEAD"), "1234567890abcdef\n");
        Path workspace = Files.createDirectories(tempDir.resolve("workspace"));
        Files.writeString(workspace.resolve(".git"), "gitdir: ../outer-git\n");

        assertTrue(service.extractFromDirectory(workspace.toFile(), "LOCAL").isEmpty());
    }
}
