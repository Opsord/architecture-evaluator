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
                    className="block text-base font-semibold text-primary-dark mb-2"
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
                    className="w-full px-4 py-3 border border-gray-border/80 rounded-lg text-base text-swamp-900 placeholder:text-swamp-700/60 bg-white focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60"
                />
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
                disabled={!repoUrl.trim() || isLoading}
                className={`w-full py-3.5 text-lg rounded-xl font-bold transition-all duration-200 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                    !repoUrl.trim() || isLoading
                        ? 'bg-gray-400 cursor-not-allowed'
                        : 'bg-gradient-to-r from-primary to-bright-turquoise-400 cursor-pointer shadow-lg hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0'
                }`}
            >
                {isLoading ? 'Processing...' : 'Clone and Analyze'}
            </button>
        </form>
    )
}
