export type AnalysisSourceType = 'zip' | 'folder-web' | 'folder-desktop' | 'github'

export type AnalysisPhase =
    | 'idle'
    | 'packaging'
    | 'uploading'
    | 'downloading'
    | 'extracting'
    | 'scanning'
    | 'analyzing'
    | 'completed'
    | 'error'

export interface AnalysisStepMeta {
    id: AnalysisPhase
    label: string
}

export const SOURCE_STEPS: Record<AnalysisSourceType, AnalysisStepMeta[]> = {
    zip: [
        { id: 'uploading', label: 'Uploading archive' },
        { id: 'extracting', label: 'Extracting files' },
        { id: 'scanning', label: 'Scanning project' },
        { id: 'analyzing', label: 'Analyzing architecture' },
    ],
    'folder-web': [
        { id: 'packaging', label: 'Packaging folder' },
        { id: 'uploading', label: 'Uploading archive' },
        { id: 'extracting', label: 'Extracting files' },
        { id: 'scanning', label: 'Scanning project' },
        { id: 'analyzing', label: 'Analyzing architecture' },
    ],
    'folder-desktop': [
        { id: 'scanning', label: 'Scanning project' },
        { id: 'analyzing', label: 'Analyzing architecture' },
    ],
    github: [
        { id: 'downloading', label: 'Downloading repository' },
        { id: 'extracting', label: 'Extracting files' },
        { id: 'scanning', label: 'Scanning project' },
        { id: 'analyzing', label: 'Analyzing architecture' },
    ],
}
