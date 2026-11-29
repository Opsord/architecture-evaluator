import { useState } from 'react'
import * as React from 'react'
import { analyzeProjectUpload } from '../../../services/api'
import { useProjectAnalysis } from '../../../hooks/useProjectAnalysis'

const MAX_ARCHIVE_BYTES = 150 * 1024 * 1024
const SUPPORTED_ARCHIVE_REGEX = /\.(zip|tar)$/i

interface UploadFormProps {
    onLoadingChange?: (isLoading: boolean) => void
}

export default function UploadForm({ onLoadingChange }: UploadFormProps) {
    const [file, setFile] = useState<File | null>(null)
    const { isLoading, errorMessage, setErrorMessage, clearError, runAnalysis } =
        useProjectAnalysis({ onLoadingChange })

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        clearError()
        const selected = e.target.files?.[0] || null
        if (!selected) {
            setFile(null)
            return
        }
        if (!SUPPORTED_ARCHIVE_REGEX.test(selected.name)) {
            setFile(null)
            e.target.value = ''
            setErrorMessage('Unsupported archive format. Please select a .zip or .tar file.')
            return
        }
        if (selected.size > MAX_ARCHIVE_BYTES) {
            setFile(null)
            e.target.value = ''
            setErrorMessage('The selected archive exceeds the 150 MB limit.')
            return
        }
        setFile(selected)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!file) return
        await runAnalysis((signal) => analyzeProjectUpload(file, signal))
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div>
                <label
                    htmlFor="project-archive-input"
                    className="block text-base font-semibold text-primary-dark mb-2"
                >
                    Project archive (.zip or .tar)
                </label>
                <input
                    id="project-archive-input"
                    type="file"
                    accept=".zip,.tar"
                    disabled={isLoading}
                    onChange={handleFileChange}
                    className="block w-full text-sm text-swamp-800 rounded-lg border border-gray-border/80 bg-white p-1.5
                        file:mr-4 file:py-2.5 file:px-5
                        file:rounded-md file:border-0
                        file:text-sm file:font-semibold
                        file:bg-bright-turquoise-100 file:text-swamp-800
                        file:cursor-pointer hover:file:bg-bright-turquoise-200
                        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary
                        disabled:opacity-60"
                />
                <p className="text-xs text-swamp-700 mt-1.5">Maximum file size: 150 MB</p>
            </div>
            {errorMessage && (
                <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                    {errorMessage}
                </div>
            )}
            <button
                type="submit"
                disabled={!file || isLoading}
                className={`w-full py-3.5 text-lg rounded-xl font-bold transition-all duration-200 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                    !file || isLoading
                        ? 'bg-gray-400 cursor-not-allowed'
                        : 'bg-gradient-to-r from-primary to-bright-turquoise-400 cursor-pointer shadow-lg hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0'
                }`}
            >
                {isLoading ? 'Analyzing...' : 'Analyze project'}
            </button>
        </form>
    )
}
