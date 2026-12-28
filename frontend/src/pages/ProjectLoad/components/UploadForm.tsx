import { useState } from 'react'
import * as React from 'react'
import { useAnalysisContext } from '../../../context/AnalysisContext'

const MAX_ARCHIVE_BYTES = 150 * 1024 * 1024
const SUPPORTED_ARCHIVE_REGEX = /\.(zip|tar)$/i

export default function UploadForm() {
    const [file, setFile] = useState<File | null>(null)
    const [localError, setLocalError] = useState<string | null>(null)
    const {
        isRunning: isLoading,
        errorMessage: apiError,
        clearError,
        startUploadAnalysis,
    } = useAnalysisContext()

    const errorMessage = localError ?? apiError

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setLocalError(null)
        clearError()
        const selected = e.target.files?.[0] || null
        if (!selected) {
            setFile(null)
            return
        }
        if (!SUPPORTED_ARCHIVE_REGEX.test(selected.name)) {
            setFile(null)
            e.target.value = ''
            setLocalError('Unsupported archive format. Please select a .zip or .tar file.')
            return
        }
        if (selected.size > MAX_ARCHIVE_BYTES) {
            setFile(null)
            e.target.value = ''
            setLocalError('The selected archive exceeds the 150 MB limit.')
            return
        }
        setFile(selected)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!file) return
        setLocalError(null)
        await startUploadAnalysis(file)
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div>
                <label
                    htmlFor="project-archive-input"
                    className="block text-base font-semibold text-primary-dark dark:text-bright-turquoise-400 mb-2"
                >
                    Project archive (.zip or .tar)
                </label>
                <input
                    id="project-archive-input"
                    type="file"
                    accept=".zip,.tar"
                    disabled={isLoading}
                    onChange={handleFileChange}
                    className="block w-full text-sm text-swamp-800 dark:text-swamp-100 rounded-lg border border-gray-border/80 dark:border-swamp-700 bg-white dark:bg-swamp-900 p-1.5
                        file:mr-4 file:py-2.5 file:px-5
                        file:rounded-md file:border-0
                        file:text-sm file:font-semibold
                        file:bg-bright-turquoise-100 dark:file:bg-bright-turquoise-950 file:text-swamp-800 dark:file:text-bright-turquoise-200
                        file:cursor-pointer hover:file:bg-bright-turquoise-200 dark:hover:file:bg-bright-turquoise-900
                        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary
                        disabled:opacity-60"
                />
                <p className="text-xs text-swamp-700 dark:text-swamp-300 mt-1.5">Maximum file size: 150 MB</p>
            </div>
            {errorMessage && (
                <div
                    role="alert"
                    className="rounded-lg border border-red-200 dark:border-rose-800 bg-red-50 dark:bg-rose-950/60 px-4 py-3 text-sm text-red-700 dark:text-rose-200"
                >
                    {errorMessage}
                </div>
            )}
            <button
                type="submit"
                disabled={!file || isLoading}
                className={`w-full py-3 text-sm rounded-xl font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-swamp-950 ${
                    !file || isLoading
                        ? 'bg-swamp-200/80 dark:bg-swamp-800 text-swamp-500 dark:text-swamp-400 cursor-not-allowed'
                        : 'bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 shadow-xs cursor-pointer'
                }`}
            >
                {isLoading ? 'Analyzing...' : 'Analyze project'}
            </button>
        </form>
    )
}
