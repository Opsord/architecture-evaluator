import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ProjectAnalysisDTO } from "../types/ProjectAnalysisInstance.ts";
import {
    countProjectClasses,
    deleteSavedProject,
    getSavedProject,
    listSavedProjects,
    readActiveProjectId,
    saveProjectRecord,
    writeActiveProjectId,
} from "../services/projectStorage.ts";
import type { SavedProjectMeta, SavedProjectRecord } from "../services/projectStorage.ts";

const SAMPLE_PROJECT_ID = "sample-demo-project";

interface ProjectContextType {
    projectData: ProjectAnalysisDTO | null;
    activeProjectId: string | null;
    savedProjects: SavedProjectMeta[];
    setProjectData: (data: ProjectAnalysisDTO) => void;
    selectSavedProject: (id: string) => Promise<void>;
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

export const ProjectProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const shouldLoadSample = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === "true";
    const [projectData, setProjectDataState] = useState<ProjectAnalysisDTO | null>(null);
    const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
    const [savedProjects, setSavedProjects] = useState<SavedProjectMeta[]>([]);
    const [isLoadingInitialData, setIsLoadingInitialData] = useState<boolean>(true);
    const [initialDataError, setInitialDataError] = useState<string | null>(null);
    const [loadAttempt, setLoadAttempt] = useState(0);

    // Keep an in-memory fallback map in case IndexedDB is unavailable
    const memoryCacheRef = useRef<Map<string, SavedProjectRecord>>(new Map());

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
                    setProjectDataState((current) => current ?? record.data);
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
                    data: sampleData,
                };
                memoryCacheRef.current.set(sampleRecord.id, sampleRecord);
                await saveProjectRecord(sampleRecord);
                if (cancelled) return;

                setSavedProjects((prev) => {
                    const filtered = prev.filter((p) => p.id !== sampleRecord.id);
                    return [
                        {
                            id: sampleRecord.id,
                            name: sampleRecord.name,
                            classCount: sampleRecord.classCount,
                            savedAt: sampleRecord.savedAt,
                            isSample: true,
                        },
                        ...filtered,
                    ];
                });
                setProjectDataState((current) => current ?? sampleData);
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
            data,
        };

        memoryCacheRef.current.set(id, record);
        setProjectDataState(data);
        setActiveProjectId(id);
        writeActiveProjectId(id);
        setIsLoadingInitialData(false);
        setInitialDataError(null);

        setSavedProjects((prev) => [
            {
                id: record.id,
                name: record.name,
                classCount: record.classCount,
                savedAt: record.savedAt,
                isSample: false,
            },
            ...prev.filter((p) => p.id !== record.id),
        ]);

        void saveProjectRecord(record);
    }, []);

    const selectSavedProject = useCallback(async (id: string) => {
        if (id === activeProjectId && projectData) {
            return;
        }
        const cached = memoryCacheRef.current.get(id);
        if (cached) {
            setProjectDataState(cached.data);
            setActiveProjectId(id);
            writeActiveProjectId(id);
            return;
        }
        const record = await getSavedProject(id);
        if (record) {
            memoryCacheRef.current.set(id, record);
            setProjectDataState(record.data);
            setActiveProjectId(id);
            writeActiveProjectId(id);
        }
    }, [activeProjectId, projectData]);

    const removeSavedProject = useCallback(async (id: string) => {
        memoryCacheRef.current.delete(id);
        await deleteSavedProject(id);

        let nextId: string | null = null;
        setSavedProjects((prev) => {
            const remaining = prev.filter((p) => p.id !== id);
            if (activeProjectId === id) {
                nextId = remaining[0]?.id ?? null;
            }
            return remaining;
        });

        if (activeProjectId === id) {
            if (nextId) {
                const cached = memoryCacheRef.current.get(nextId);
                const record = cached ?? (await getSavedProject(nextId));
                if (record) {
                    memoryCacheRef.current.set(record.id, record);
                    setProjectDataState(record.data);
                    setActiveProjectId(record.id);
                    writeActiveProjectId(record.id);
                    return;
                }
            }
            setProjectDataState(null);
            setActiveProjectId(null);
            writeActiveProjectId(null);
        }
    }, [activeProjectId]);

    const retryLoadInitialData = useCallback(() => {
        setLoadAttempt((attempt) => attempt + 1);
    }, []);

    const value = useMemo(
        () => ({
            projectData,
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

    return (
        <ProjectContext.Provider value={value}>
            {children}
        </ProjectContext.Provider>
    );
};

export const useProjectContext = (): ProjectContextType => {
    const context = useContext(ProjectContext);
    if (!context) {
        throw new Error("useProjectContext must be used within a ProjectProvider");
    }
    return context;
};
