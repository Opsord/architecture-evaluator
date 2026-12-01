import { describe, expect, it } from 'vitest'
import { IS_DEMO_MODE, REPO_URL } from './demo'

describe('demo config', () => {
  it('exposes demo mode boolean and repository URL', () => {
    expect(typeof IS_DEMO_MODE).toBe('boolean')
    expect(REPO_URL).toBe('https://github.com/Opsord/architecture-evaluator')
  })
})
