import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ProjectAnalysisDTO } from "../types/ProjectAnalysisInstance.ts";
import {
    countProjectClasses,
    deleteSavedProject,
    extractSubProjectsMeta,
    getSavedProject,
    listSavedProjects,
    readActiveProjectId,
    readLastSubProjectIndex,
    saveProjectRecord,
    writeActiveProjectId,
    writeLastSubProjectIndex,
} from "../services/projectStorage.ts";
import type { SavedProjectMeta, SavedProjectRecord } from "../services/projectStorage.ts";

const SAMPLE_PROJECT_ID = "sample-demo-project";

interface ProjectContextType {
    projectData: ProjectAnalysisDTO | null;
    rootProjectData: ProjectAnalysisDTO | null;
    subProjects: ProjectAnalysisDTO[];
    selectedSubProjectIndex: number;
    setSelectedSubProjectIndex: (index: number) => void;
    activeProjectId: string | null;
    savedProjects: SavedProjectMeta[];
    setProjectData: (data: ProjectAnalysisDTO) => void;
    selectSavedProject: (id: string, subProjectIndex?: number) => Promise<void>;
    removeSavedProject: (id: string) => Promise<void>;
    isLoadingInitialData: boolean;
    initialDataError: string | null;
    retryLoadInitialData: () => void;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

function buildProjectId(name: string): string {
    const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "project";
    return `${slug}-${Date.now().toString(36)}`;
}

function toMeta(record: SavedProjectRecord): SavedProjectMeta {
    return {
        id: record.id,
        name: record.name,
        classCount: record.classCount,
        savedAt: record.savedAt,
        isSample: record.isSample,
        language: record.language,
        gitMetadata: record.gitMetadata,
        subProjects: record.subProjects,
    };
}

export const ProjectProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const shouldLoadSample = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === "true";
    const [rootProjectData, setRootProjectDataState] = useState<ProjectAnalysisDTO | null>(null);
    const [selectedSubProjectIndex, setSelectedSubProjectIndexState] = useState<number>(0);
    const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
    const [savedProjects, setSavedProjects] = useState<SavedProjectMeta[]>([]);
    const [isLoadingInitialData, setIsLoadingInitialData] = useState<boolean>(true);
    const [initialDataError, setInitialDataError] = useState<string | null>(null);
    const [loadAttempt, setLoadAttempt] = useState(0);

    // Keep an in-memory fallback map in case IndexedDB is unavailable
    const memoryCacheRef = useRef<Map<string, SavedProjectRecord>>(new Map());

    const setSelectedSubProjectIndex = useCallback(
        (index: number) => {
            const safeIndex = Math.max(0, index);
            setSelectedSubProjectIndexState(safeIndex);
            if (activeProjectId) {
                writeLastSubProjectIndex(activeProjectId, safeIndex);
            }
        },
        [activeProjectId],
    );

    useEffect(() => {
        let cancelled = false;
        setIsLoadingInitialData(true);
        setInitialDataError(null);

        const hydrate = async () => {
            const existing = await listSavedProjects();
            if (cancelled) return;

            const storedActiveId = readActiveProjectId();
            const targetMeta =
                (storedActiveId && existing.find((p) => p.id === storedActiveId)) ||
                existing[0] ||
                null;

            if (targetMeta) {
                const record = await getSavedProject(targetMeta.id);
                if (cancelled) return;
                setSavedProjects(existing);
                if (record) {
                    memoryCacheRef.current.set(record.id, record);
                    setRootProjectDataState((current) => current ?? record.data);
                    setSelectedSubProjectIndexState(readLastSubProjectIndex(record.id));
                    setActiveProjectId((current) => current ?? record.id);
                    writeActiveProjectId(record.id);
                    setIsLoadingInitialData(false);
                    return;
                }
            }

            setSavedProjects(existing);

            if (!shouldLoadSample) {
                setIsLoadingInitialData(false);
                return;
            }

            try {
                const module = await import("../services/MockData/response-zip.json");
                if (cancelled) return;
                const sampleData = module.default as unknown as ProjectAnalysisDTO;
                const sampleRecord: SavedProjectRecord = {
                    id: SAMPLE_PROJECT_ID,
                    name: sampleData.projectName || "Sample Project",
                    classCount: countProjectClasses(sampleData),
                    savedAt: Date.now(),
                    isSample: true,
                    language: sampleData.language ?? "JAVA",
                    gitMetadata: sampleData.gitMetadata,
                    subProjects: extractSubProjectsMeta(sampleData),
                    data: sampleData,
                };
                memoryCacheRef.current.set(sampleRecord.id, sampleRecord);
                await saveProjectRecord(sampleRecord);
                if (cancelled) return;

                setSavedProjects((prev) => {
                    const filtered = prev.filter((p) => p.id !== sampleRecord.id);
                    return [toMeta(sampleRecord), ...filtered];
                });
                setRootProjectDataState((current) => current ?? sampleData);
                setSelectedSubProjectIndexState(0);
                setActiveProjectId((current) => current ?? sampleRecord.id);
                writeActiveProjectId(sampleRecord.id);
            } catch (error: unknown) {
                if (cancelled) return;
                console.error("Failed to load sample project data:", error);
                setInitialDataError("Unable to load the sample project data. Please try again.");
            } finally {
                if (!cancelled) {
                    setIsLoadingInitialData(false);
                }
            }
        };

        void hydrate();

        return () => {
            cancelled = true;
        };
    }, [loadAttempt, shouldLoadSample]);

    const setProjectData = useCallback((data: ProjectAnalysisDTO) => {
        const name = data.projectName?.trim() || "Untitled Project";
        const id = buildProjectId(name);
        const record: SavedProjectRecord = {
            id,
            name,
            classCount: countProjectClasses(data),
            savedAt: Date.now(),
            isSample: false,
            language: data.language,
            gitMetadata: data.gitMetadata,
            subProjects: extractSubProjectsMeta(data),
            data,
        };

        memoryCacheRef.current.set(id, record);
        setRootProjectDataState(data);
        setSelectedSubProjectIndexState(0);
        writeLastSubProjectIndex(id, 0);
        setActiveProjectId(id);
        writeActiveProjectId(id);
        setIsLoadingInitialData(false);
        setInitialDataError(null);

        setSavedProjects((prev) => [toMeta(record), ...prev.filter((p) => p.id !== record.id)]);

        void saveProjectRecord(record);
    }, []);

    const selectSavedProject = useCallback(
        async (id: string, subProjectIndex?: number) => {
            const targetSubIndex =
                typeof subProjectIndex === "number"
                    ? Math.max(0, subProjectIndex)
                    : readLastSubProjectIndex(id);

            if (id === activeProjectId && rootProjectData) {
                setSelectedSubProjectIndexState(targetSubIndex);
                writeLastSubProjectIndex(id, targetSubIndex);
                return;
            }
            const cached = memoryCacheRef.current.get(id);
            if (cached) {
                setRootProjectDataState(cached.data);
                setSelectedSubProjectIndexState(targetSubIndex);
                writeLastSubProjectIndex(id, targetSubIndex);
                setActiveProjectId(id);
                writeActiveProjectId(id);
                return;
            }
            const record = await getSavedProject(id);
            if (record) {
                memoryCacheRef.current.set(id, record);
                setRootProjectDataState(record.data);
                setSelectedSubProjectIndexState(targetSubIndex);
                writeLastSubProjectIndex(id, targetSubIndex);
                setActiveProjectId(id);
                writeActiveProjectId(id);
            }
        },
        [activeProjectId, rootProjectData],
    );

    const removeSavedProject = useCallback(
        async (id: string) => {
            memoryCacheRef.current.delete(id);
            await deleteSavedProject(id);

            const remaining = savedProjects.filter((p) => p.id !== id);
            setSavedProjects(remaining);

            if (activeProjectId === id) {
                const nextId = remaining[0]?.id ?? null;
                if (nextId) {
                    const cached = memoryCacheRef.current.get(nextId);
                    const record = cached ?? (await getSavedProject(nextId));
                    if (record) {
                        memoryCacheRef.current.set(record.id, record);
                        setRootProjectDataState(record.data);
                        setSelectedSubProjectIndexState(readLastSubProjectIndex(record.id));
                        setActiveProjectId(record.id);
                        writeActiveProjectId(record.id);
                        return;
                    }
                }
                setRootProjectDataState(null);
                setSelectedSubProjectIndexState(0);
                setActiveProjectId(null);
                writeActiveProjectId(null);
            }
        },
        [activeProjectId, savedProjects],
    );

    const retryLoadInitialData = useCallback(() => {
        setLoadAttempt((attempt) => attempt + 1);
    }, []);

    const subProjects = useMemo(
        () =>
            rootProjectData?.subProjects && rootProjectData.subProjects.length > 1
                ? rootProjectData.subProjects
                : [],
        [rootProjectData],
    );

    const safeSelectedSubProjectIndex = useMemo(() => {
        if (subProjects.length <= 1) {
            return 0;
        }
        return selectedSubProjectIndex >= 0 && selectedSubProjectIndex < subProjects.length
            ? selectedSubProjectIndex
            : 0;
    }, [subProjects, selectedSubProjectIndex]);

    const projectData = useMemo(() => {
        if (!rootProjectData) {
            return null;
        }
        if (subProjects.length > 1) {
            return subProjects[safeSelectedSubProjectIndex] ?? subProjects[0] ?? rootProjectData;
        }
        return rootProjectData;
    }, [rootProjectData, subProjects, safeSelectedSubProjectIndex]);

    const value = useMemo(
        () => ({
            projectData,
            rootProjectData,
            subProjects,
            selectedSubProjectIndex: safeSelectedSubProjectIndex,
            setSelectedSubProjectIndex,
            activeProjectId,
            savedProjects,
            setProjectData,
            selectSavedProject,
            removeSavedProject,
            isLoadingInitialData,
            initialDataError,
            retryLoadInitialData,
        }),
        [
            projectData,
            rootProjectData,
            subProjects,
            safeSelectedSubProjectIndex,
            setSelectedSubProjectIndex,
            activeProjectId,
            savedProjects,
            setProjectData,
            selectSavedProject,
            removeSavedProject,
            isLoadingInitialData,
            initialDataError,
            retryLoadInitialData,
        ],
    );

    return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
};

// oxlint-disable-next-line react/only-export-components
export const useProjectContext = (): ProjectContextType => {
    const context = useContext(ProjectContext);
    if (!context) {
        throw new Error("useProjectContext must be used within a ProjectProvider");
    }
    return context;
};
