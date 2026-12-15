export interface GitMetadataDTO {
    repositoryUrl?: string;
    branch?: string;
    commitHash?: string;
    sourceType?: "GITHUB" | "LOCAL" | "ARCHIVE";
}
