import type { ProjectAnalysisDTO } from "../types/ProjectAnalysisInstance.ts";

const DB_NAME = "archev-projects-db";
const DB_VERSION = 1;
const STORE_NAME = "projects";
export const ACTIVE_PROJECT_STORAGE_KEY = "archev.activeProjectId";

export interface SavedProjectMeta {
    id: string;
    name: string;
    classCount: number;
    savedAt: number;
    isSample?: boolean;
}

export interface SavedProjectRecord extends SavedProjectMeta {
    data: ProjectAnalysisDTO;
}

export function countProjectClasses(data: ProjectAnalysisDTO): number {
    return (
        (data.controllers?.length ?? 0) +
        (data.services?.length ?? 0) +
        (data.repositories?.length ?? 0) +
        (data.entities?.length ?? 0) +
        (data.documents?.length ?? 0) +
        (data.otherClasses?.length ?? 0) +
        (data.testClasses?.length ?? 0)
    );
}

function isIndexedDBAvailable(): boolean {
    return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        if (!isIndexedDBAvailable()) {
            reject(new Error("IndexedDB is not available"));
            return;
        }
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: "id" });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
    });
}

export async function listSavedProjects(): Promise<SavedProjectMeta[]> {
    try {
        const db = await openDatabase();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readonly");
            const store = tx.objectStore(STORE_NAME);
            const request = store.getAll();
            request.onsuccess = () => {
                const records = (request.result as SavedProjectRecord[]) ?? [];
                const metas: SavedProjectMeta[] = records
                    .map(({ id, name, classCount, savedAt, isSample }) => ({
                        id,
                        name,
                        classCount,
                        savedAt,
                        isSample,
                    }))
                    .sort((a, b) => b.savedAt - a.savedAt);
                resolve(metas);
            };
            request.onerror = () =>
                reject(request.error ?? new Error("IndexedDB request failed"));
            tx.oncomplete = () => db.close();
        });
    } catch {
        return [];
    }
}

export async function getSavedProject(id: string): Promise<SavedProjectRecord | null> {
    try {
        const db = await openDatabase();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readonly");
            const store = tx.objectStore(STORE_NAME);
            const request = store.get(id);
            request.onsuccess = () => {
                resolve((request.result as SavedProjectRecord | undefined) ?? null);
            };
            request.onerror = () =>
                reject(request.error ?? new Error("IndexedDB request failed"));
            tx.oncomplete = () => db.close();
        });
    } catch {
        return null;
    }
}

export async function saveProjectRecord(record: SavedProjectRecord): Promise<void> {
    try {
        const db = await openDatabase();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            store.put(record);
            tx.oncomplete = () => {
                db.close();
                resolve();
            };
            tx.onerror = () => {
                db.close();
                reject(tx.error ?? new Error("IndexedDB transaction failed"));
            };
        });
    } catch (error) {
        console.warn("Could not persist project in IndexedDB:", error);
    }
}

export async function deleteSavedProject(id: string): Promise<void> {
    try {
        const db = await openDatabase();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            store.delete(id);
            tx.oncomplete = () => {
                db.close();
                resolve();
            };
            tx.onerror = () => {
                db.close();
                reject(tx.error ?? new Error("IndexedDB transaction failed"));
            };
        });
    } catch (error) {
        console.warn("Could not delete project from IndexedDB:", error);
    }
}

export function readActiveProjectId(): string | null {
    try {
        return window.localStorage.getItem(ACTIVE_PROJECT_STORAGE_KEY);
    } catch {
        return null;
    }
}

export function writeActiveProjectId(id: string | null): void {
    try {
        if (id) {
            window.localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, id);
        } else {
            window.localStorage.removeItem(ACTIVE_PROJECT_STORAGE_KEY);
        }
    } catch {
        // Ignore storage errors in restricted environments
    }
}
