import { beforeEach, describe, expect, it, vi } from 'vitest'

const { isTauriMock, checkMock, relaunchMock } = vi.hoisted(() => ({
    isTauriMock: vi.fn<() => boolean>(),
    checkMock: vi.fn(),
    relaunchMock: vi.fn<() => Promise<void>>(),
}))

vi.mock('@tauri-apps/api/core', () => ({
    isTauri: isTauriMock,
    invoke: vi.fn(),
}))

vi.mock('@tauri-apps/plugin-updater', () => ({
    check: checkMock,
}))

vi.mock('@tauri-apps/plugin-process', () => ({
    relaunch: relaunchMock,
}))

import {
    checkForDesktopUpdate,
    relaunchDesktopApp,
    type DesktopUpdateProgress,
} from './desktopUpdater'

describe('desktopUpdater', () => {
    beforeEach(() => {
        isTauriMock.mockReset()
        checkMock.mockReset()
        relaunchMock.mockReset()
    })

    it('returns null without calling updater outside Tauri runtime', async () => {
        isTauriMock.mockReturnValue(false)

        const result = await checkForDesktopUpdate()

        expect(result).toBeNull()
        expect(checkMock).not.toHaveBeenCalled()
    })

    it('returns null when no update is available', async () => {
        isTauriMock.mockReturnValue(true)
        checkMock.mockResolvedValue(null)

        const result = await checkForDesktopUpdate()

        expect(result).toBeNull()
        expect(checkMock).toHaveBeenCalledTimes(1)
    })

    it('wraps update metadata and reports download progress', async () => {
        isTauriMock.mockReturnValue(true)
        checkMock.mockResolvedValue({
            version: '0.3.0',
            currentVersion: '0.2.0',
            body: 'Bug fixes',
            downloadAndInstall: async (
                onEvent: (event: { event: string; data?: Record<string, number> }) => void,
            ) => {
                onEvent({ event: 'Started', data: { contentLength: 200 } })
                onEvent({ event: 'Progress', data: { chunkLength: 100 } })
                onEvent({ event: 'Finished' })
            },
        })

        const update = await checkForDesktopUpdate()
        expect(update).not.toBeNull()
        expect(update?.version).toBe('0.3.0')
        expect(update?.currentVersion).toBe('0.2.0')

        const events: DesktopUpdateProgress[] = []
        await update?.downloadAndInstall((progress) => events.push(progress))

        expect(events).toEqual([
            { downloaded: 0, total: 200, percent: 0 },
            { downloaded: 100, total: 200, percent: 50 },
            { downloaded: 200, total: 200, percent: 100 },
        ])
    })

    it('relaunches only inside Tauri runtime', async () => {
        isTauriMock.mockReturnValue(false)
        await relaunchDesktopApp()
        expect(relaunchMock).not.toHaveBeenCalled()

        isTauriMock.mockReturnValue(true)
        relaunchMock.mockResolvedValue(undefined)
        await relaunchDesktopApp()
        expect(relaunchMock).toHaveBeenCalledTimes(1)
    })
})
