import { useState } from 'react'
import * as React from 'react'
import { useAnalysisContext } from '../../../context/AnalysisContext'

const GITHUB_URL_REGEX = /^(https?:\/\/)?(www\.)?github\.com\/[\w-]+\/[\w.-]+\/?$/

function isValidGitHubRepoUrl(url: string): boolean {
    if (!GITHUB_URL_REGEX.test(url)) {
        return false
    }
    const cleaned = url.replace(/^(https?:\/\/)?(www\.)?github\.com\//, '').replace(/\/$/, '')
    const parts = cleaned.split('/')
    return (
        parts.length === 2 &&
        parts.every((segment) => segment !== '.' && segment !== '..' && !segment.includes('..'))
    )
}

export default function GitHubForm() {
    const [repoUrl, setRepoUrl] = useState('')
    const [localError, setLocalError] = useState<string | null>(null)
    const {
        isRunning: isLoading,
        errorMessage: apiError,
        clearError,
        startGitHubAnalysis,
    } = useAnalysisContext()

    const errorMessage = localError ?? apiError

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        const trimmed = repoUrl.trim()
        if (!trimmed) return

        if (!isValidGitHubRepoUrl(trimmed)) {
            setLocalError('Please enter a valid GitHub repository URL (e.g. https://github.com/owner/repo).')
            return
        }

        setLocalError(null)
        clearError()
        await startGitHubAnalysis(trimmed)
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div>
                <label
                    htmlFor="github-repo-input"
                    className="block text-base font-semibold text-primary-dark dark:text-bright-turquoise-400 mb-2"
                >
                    GitHub repository URL
                </label>
                <input
                    id="github-repo-input"
                    type="text"
                    placeholder="https://github.com/owner/repository"
                    value={repoUrl}
                    disabled={isLoading}
                    onChange={(e) => {
                        setLocalError(null)
                        clearError()
                        setRepoUrl(e.target.value)
                    }}
                    className="w-full px-4 py-3 border border-gray-border/80 dark:border-swamp-700 rounded-lg text-base text-swamp-900 dark:text-swamp-50 placeholder:text-swamp-700/60 dark:placeholder:text-swamp-400 bg-white dark:bg-swamp-900 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60"
                />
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
                disabled={!repoUrl.trim() || isLoading}
                className={`w-full py-3 text-sm rounded-xl font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-swamp-950 ${
                    !repoUrl.trim() || isLoading
                        ? 'bg-swamp-200/80 dark:bg-swamp-800 text-swamp-500 dark:text-swamp-400 cursor-not-allowed'
                        : 'bg-swamp-950 dark:bg-bright-turquoise-400 text-white dark:text-swamp-950 hover:bg-primary-dark dark:hover:bg-bright-turquoise-300 shadow-xs cursor-pointer'
                }`}
            >
                {isLoading ? 'Processing...' : 'Clone and Analyze'}
            </button>
        </form>
    )
}
