import { afterEach, describe, expect, it, vi } from 'vitest'
import { JavaFileType } from '../../../../../types/class/JavaFileType'
import { getFileTypeTexture } from './fileTypeTextures'

describe('fileTypeTextures', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates and caches canvas textures for JavaFileType variants', () => {
    const mockCtx = {
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      fillText: vi.fn(),
      setLineDash: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      strokeRect: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'center',
      textBaseline: 'middle',
    } as unknown as CanvasRenderingContext2D

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx)

    const types = [
      JavaFileType.CLASS,
      JavaFileType.INTERFACE,
      JavaFileType.ABSTRACT_CLASS,
      JavaFileType.ENUM,
      JavaFileType.RECORD,
      JavaFileType.ANNOTATION,
      JavaFileType.EXCEPTION,
      JavaFileType.UNKNOWN,
    ]

    for (const type of types) {
      const tex = getFileTypeTexture(type)
      expect(tex).toBeDefined()
    }

    // Cached call returns same reference
    const first = getFileTypeTexture(JavaFileType.INTERFACE)
    const second = getFileTypeTexture(JavaFileType.INTERFACE)
    expect(first).toBe(second)
  })
})
