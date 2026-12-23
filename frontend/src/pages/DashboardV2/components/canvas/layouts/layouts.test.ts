import { describe, expect, it } from 'vitest'
import { makeProjectDTO, makeUnit } from '../../../../../test/fixtures'
import { JavaFileType } from '../../../../../types/class/JavaFileType'
import { LayerAnnotation } from '../../../../../types/class/LayerAnnotation'
import {
  LAYOUT_REGISTRY,
  buildDependencyEdges,
  computeSceneLayout,
  inferHexagonalRole,
  isHexagonalViolation,
  isLayerViolation,
  shouldShowDependencyEdge,
  suggestDefaultLayout,
} from './sceneLayouts'
import {
  allocateUniqueId,
  computeSceneBounds,
  disambiguateDisplayNames,
  extractPackageName,
  extractRelativeModuleSegments,
  findCommonPackagePrefix,
  findEffectiveModulePrefix,
  getCubeSize,
  getRawDisplayName,
  getShortPackageSuffix,
  sanitizeSizeTuple,
} from './shared'

describe('layouts shared utilities', () => {
  it('evaluates hexagonal dependency violations across all rings', () => {
    const ring = (ringIndex: 0 | 1 | 2 | 3, role: 'DOMAIN' | 'APPLICATION' | 'PORT' | 'INBOUND_PORT' | 'OUTBOUND_PORT' | 'DRIVING_ADAPTER' | 'DRIVEN_ADAPTER') => ({
      ringIndex,
      ringLabel: role,
      role,
      isPort: ringIndex === 2,
    })
    expect(isHexagonalViolation(undefined, undefined)).toBe(false)
    expect(isHexagonalViolation(ring(0, 'DOMAIN'), ring(3, 'DRIVING_ADAPTER'))).toBe(false)
    expect(isHexagonalViolation(ring(3, 'DRIVEN_ADAPTER'), ring(2, 'PORT'))).toBe(true)
    expect(isHexagonalViolation(ring(0, 'DOMAIN'), ring(2, 'PORT'))).toBe(false)
    expect(isHexagonalViolation(ring(3, 'DRIVEN_ADAPTER'), ring(1, 'APPLICATION'))).toBe(true)
    expect(isHexagonalViolation(ring(2, 'PORT'), ring(1, 'APPLICATION'))).toBe(false)
    expect(isHexagonalViolation(ring(0, 'DOMAIN'), ring(0, 'DOMAIN'))).toBe(false)
    expect(isHexagonalViolation(ring(2, 'OUTBOUND_PORT'), ring(0, 'DOMAIN'))).toBe(false)
    expect(isHexagonalViolation(ring(2, 'INBOUND_PORT'), ring(0, 'DOMAIN'))).toBe(true)
    expect(isHexagonalViolation(ring(1, 'APPLICATION'), ring(0, 'DOMAIN'))).toBe(true)
  })

  it('never reports violations for UNKNOWN roles and honours inbound ports declared in Domain', () => {
    const domain = { ringIndex: 0 as const, ringLabel: 'Domain', role: 'DOMAIN' as const, isPort: false }
    const unknown = { ringIndex: 0 as const, ringLabel: 'Domain', role: 'UNKNOWN' as const, isPort: false }
    const application = { ringIndex: 1 as const, ringLabel: 'Application', role: 'APPLICATION' as const, isPort: false }
    const adapter = { ringIndex: 3 as const, ringLabel: 'Adapters', role: 'DRIVEN_ADAPTER' as const, isPort: false }
    const inboundPort = { ringIndex: 2 as const, ringLabel: 'Ports', role: 'INBOUND_PORT' as const, isPort: true }

    expect(isHexagonalViolation(adapter, unknown)).toBe(false)
    expect(isHexagonalViolation(application, unknown)).toBe(false)
    expect(isHexagonalViolation(unknown, domain)).toBe(false)

    expect(isHexagonalViolation({ ...inboundPort, explicitLayer: 'DOMAIN' }, domain)).toBe(false)
    expect(isHexagonalViolation({ ...inboundPort, explicitLayer: 'APPLICATION' }, domain)).toBe(true)
    expect(isHexagonalViolation(inboundPort, domain)).toBe(true)
  })

  it('evaluates reverse layer violations across production tiers and ignores neutral layers', () => {
    const ctrl = { tierIndex: 0 as const, tierLabel: 'Controllers' }
    const svc = { tierIndex: 1 as const, tierLabel: 'Services' }
    const repo = { tierIndex: 2 as const, tierLabel: 'Repositories' }
    const ent = { tierIndex: 3 as const, tierLabel: 'Entities & Documents' }
    const other = { tierIndex: null, tierLabel: 'Other Classes' }

    expect(isLayerViolation(undefined, svc)).toBe(false)
    expect(isLayerViolation(svc, ctrl)).toBe(false) // Controller -> Service (allowed)
    expect(isLayerViolation(repo, svc)).toBe(false) // Service -> Repository (allowed)
    expect(isLayerViolation(ent, repo)).toBe(false) // Repository -> Entity (allowed)
    expect(isLayerViolation(ctrl, svc)).toBe(true) // Service -> Controller (reverse!)
    expect(isLayerViolation(svc, repo)).toBe(true) // Repository -> Service (reverse!)
    expect(isLayerViolation(ctrl, ent)).toBe(true) // Entity -> Controller (reverse!)
    expect(isLayerViolation(other, repo)).toBe(false) // Neutral
    expect(isLayerViolation(ctrl, other)).toBe(false) // Neutral
  })

  it('infers hexagonal roles from explicit signals, annotations, packages and names', () => {
    expect(inferHexagonalRole(makeUnit(), true)).toBe('TESTING')
    expect(inferHexagonalRole(makeUnit({ layerAnnotation: LayerAnnotation.TESTING }))).toBe('TESTING')
    expect(inferHexagonalRole(makeUnit({ hexagonalRole: 'INBOUND_PORT' }))).toBe('INBOUND_PORT')
    expect(inferHexagonalRole(makeUnit({ layerAnnotation: LayerAnnotation.CONTROLLER }))).toBe('DRIVING_ADAPTER')
    expect(inferHexagonalRole(makeUnit({ layerAnnotation: LayerAnnotation.REPOSITORY }))).toBe('DRIVEN_ADAPTER')
    expect(
      inferHexagonalRole(
        makeUnit({
          name: 'CreateOrderUseCase',
          packageName: 'com.acme.port.in',
          layerAnnotation: LayerAnnotation.OTHER,
          javaFileType: JavaFileType.INTERFACE,
        }),
      ),
    ).toBe('INBOUND_PORT')
    expect(
      inferHexagonalRole(
        makeUnit({
          name: 'LoadOrderPort',
          packageName: 'com.acme.port.out',
          layerAnnotation: LayerAnnotation.OTHER,
          javaFileType: JavaFileType.INTERFACE,
        }),
      ),
    ).toBe('OUTBOUND_PORT')
    expect(
      inferHexagonalRole(
        makeUnit({
          name: 'OrderPort',
          packageName: 'com.acme.ports',
          layerAnnotation: LayerAnnotation.OTHER,
          javaFileType: JavaFileType.INTERFACE,
        }),
      ),
    ).toBe('PORT')
    expect(
      inferHexagonalRole(
        makeUnit({ packageName: 'com.acme.adapter.out.jpa', layerAnnotation: LayerAnnotation.OTHER }),
      ),
    ).toBe('DRIVEN_ADAPTER')
    expect(
      inferHexagonalRole(
        makeUnit({ packageName: 'com.acme.adapter.in.web', layerAnnotation: LayerAnnotation.OTHER }),
      ),
    ).toBe('DRIVING_ADAPTER')
    expect(
      inferHexagonalRole(
        makeUnit({ packageName: 'com.acme.infra.messaging', layerAnnotation: LayerAnnotation.OTHER }),
      ),
    ).toBe('DRIVEN_ADAPTER')
    expect(
      inferHexagonalRole(makeUnit({ packageName: 'com.acme.application', layerAnnotation: LayerAnnotation.OTHER })),
    ).toBe('APPLICATION')
    expect(
      inferHexagonalRole(makeUnit({ packageName: 'com.acme.domain.model', layerAnnotation: LayerAnnotation.OTHER })),
    ).toBe('DOMAIN')
  })

  it('keeps backend UNKNOWN roles and falls back to UNKNOWN when nothing suggests Domain', () => {
    expect(
      inferHexagonalRole(makeUnit({ packageName: 'com.acme.services', hexagonalRole: 'UNKNOWN' })),
    ).toBe('UNKNOWN')
    expect(
      inferHexagonalRole(makeUnit({ packageName: 'com.acme.util', layerAnnotation: LayerAnnotation.OTHER })),
    ).toBe('UNKNOWN')
    for (const segment of ['domain', 'model', 'models', 'core', 'entity', 'entities', 'valueobject']) {
      expect(
        inferHexagonalRole(
          makeUnit({ packageName: `com.acme.${segment}`, layerAnnotation: LayerAnnotation.OTHER }),
        ),
      ).toBe('DOMAIN')
    }
  })

  it('handles display names, unique ids, package prefixes, cube sizes and bounds', () => {
    expect(getCubeSize(makeUnit({ linesOfCode: 1 }))).toEqual([1, 1, 1])
    expect(getCubeSize(makeUnit({ linesOfCode: 1000 }))).toEqual([3, 3, 3])
    expect(sanitizeSizeTuple([NaN, -1, 4])).toEqual([1, 1, 4])

    expect(
      getRawDisplayName(
        makeUnit({ name: '', implementedInterfaces: ['JpaRepo'] }),
        'repositories',
        0,
      ),
    ).toBe('JpaRepo')
    expect(getRawDisplayName(makeUnit({ name: '' }), 'services', 2)).toBe('Unnamed-services-2')
    expect(getShortPackageSuffix('com.acme.orders')).toBe('orders')
    expect(getShortPackageSuffix('default')).toBe('')

    const used = new Set<string>()
    expect(allocateUniqueId('A', used)).toBe('A')
    expect(allocateUniqueId('A', used)).toBe('A#2')
    expect(allocateUniqueId('A', used)).toBe('A#3')

    expect(extractPackageName(makeUnit({ packageName: 'default' }))).toBe('')
    expect(findCommonPackagePrefix([])).toEqual([])
    expect(findCommonPackagePrefix(['com.acme.a', 'com.acme.b'])).toEqual(['com', 'acme'])

    const units = [
      makeUnit({ packageName: 'com.acme.wrapper.orders.api' }),
      makeUnit({ packageName: 'com.acme.wrapper.orders.core' }),
      makeUnit({ packageName: 'com.acme.wrapper.billing.api' }),
      makeUnit({ packageName: 'com.acme.wrapper.shipping.api' }),
      makeUnit({ packageName: 'com.acme.wrapper.users.api' }),
    ]
    const prefixInfo = findEffectiveModulePrefix(units)
    expect(prefixInfo.basePrefix).toEqual(['com', 'acme', 'wrapper'])
    expect(extractRelativeModuleSegments(units[0], prefixInfo)).toEqual(['orders', 'api'])
    expect(extractRelativeModuleSegments(makeUnit({ packageName: '' }), prefixInfo)).toEqual(['(default)'])
    expect(extractRelativeModuleSegments(makeUnit({ packageName: 'com.acme.wrapper' }), prefixInfo)).toEqual(['(root)'])
    expect(
      extractRelativeModuleSegments(makeUnit({ packageName: 'com.other.pkg' }), {
        basePrefix: ['com', 'acme'],
        effectivePrefix: ['com', 'acme', 'wrapper'],
        internalFirstSegments: new Set(['orders']),
      }),
    ).toEqual(['com', 'other', 'pkg'])
    expect(
      extractRelativeModuleSegments(makeUnit({ packageName: 'com.acme.orders.ext' }), {
        basePrefix: ['com', 'acme'],
        effectivePrefix: ['com', 'acme', 'wrapper'],
        internalFirstSegments: new Set(['orders']),
      }),
    ).toEqual(['orders (external)', 'ext'])
    expect(
      extractRelativeModuleSegments(makeUnit({ packageName: 'orders.ext' }), {
        basePrefix: ['com', 'acme'],
        effectivePrefix: ['com', 'acme', 'wrapper'],
        internalFirstSegments: new Set(['orders']),
      }),
    ).toEqual(['orders (external)', 'ext'])

    const emptyBounds = computeSceneBounds([], [], [])
    expect(emptyBounds).toMatchObject({ centerX: 0, centerY: 0, width: 20 })
  })

  it('builds dependency edges excluding tests and disambiguates duplicate names', () => {
    const project = makeProjectDTO()
    const layout = computeSceneLayout(project, 'layers')
    const edges = buildDependencyEdges(layout.cubes, layout.classPosMap)
    expect(edges.length).toBeGreaterThanOrEqual(2)
    expect(shouldShowDependencyEdge(layout.cubes[0], undefined)).toBe(false)

    const counts = new Map<string, number>([['OrderService', 2]])
    const clone = layout.cubes.map((c) => ({ ...c }))
    disambiguateDisplayNames(clone, counts)
    expect(clone.some((c) => c.displayName.includes('(service)'))).toBe(true)
  })
})

describe('scene layout engines & default layout suggestion', () => {
  it('computes all 3 registered layouts cleanly', () => {
    const project = makeProjectDTO()
    expect(LAYOUT_REGISTRY).toHaveLength(3)

    for (const def of LAYOUT_REGISTRY) {
      const result = computeSceneLayout(project, def.id, {
        moduleFilter: null,
      })
      expect(result.cubes.length).toBeGreaterThan(0)
      expect(result.cameraPreset).toBe(def.cameraPreset)
      expect(result.bounds.width).toBeGreaterThan(0)
    }

    // Exercise codeCity with module filter & roads
    const cityFiltered = computeSceneLayout(project, 'codeCity', {
      moduleFilter: 'service',
    })
    expect(cityFiltered.cameraPreset).toBe('isometric')
    expect(cityFiltered.platforms.length).toBeGreaterThanOrEqual(0)

    const concentricNoTests = computeSceneLayout(project, 'concentric')
    expect(concentricNoTests.rings.length).toBe(4)
    expect(concentricNoTests.rings[0].topY).toBeGreaterThan(concentricNoTests.rings[3].topY)

    // Multi-module project (exercises layers module sub-platforms, hexagonal sectors, codeCity roads)
    const manyUnits = Array.from({ length: 20 }, (_, i) =>
      makeUnit({
        name: `Worker${i}`,
        packageName: i < 10 ? 'com.acme.orders.domain' : 'com.acme.billing.application',
        layerAnnotation: i % 2 === 0 ? LayerAnnotation.SERVICE : LayerAnnotation.OTHER,
        linesOfCode: 50 + i * 15,
        classDependencies: i === 0 ? ['com.acme.billing.application.Worker10'] : [],
      }),
    )
    const multiMod = makeProjectDTO({
      controllers: [
        makeUnit({ name: 'OrdersCtrl', packageName: 'com.acme.orders.adapter.in', layerAnnotation: LayerAnnotation.CONTROLLER }),
        makeUnit({ name: 'BillingCtrl', packageName: 'com.acme.billing.adapter.in', layerAnnotation: LayerAnnotation.CONTROLLER }),
      ],
      services: manyUnits.slice(0, 10),
      otherClasses: [
        ...manyUnits.slice(10),
        makeUnit({
          name: 'CreateOrderPort',
          packageName: 'com.acme.orders.port.in',
          layerAnnotation: LayerAnnotation.OTHER,
          javaFileType: JavaFileType.INTERFACE,
        }),
      ],
    })
    const overview = computeSceneLayout(multiMod, 'concentric', { moduleFilter: null })
    expect(overview.rings.length).toBe(4)
    expect(overview.availableModules?.length).toBeGreaterThanOrEqual(2)

    const multiLayers = computeSceneLayout(multiMod, 'layers')
    expect(multiLayers.floors.length).toBeGreaterThanOrEqual(2)
    expect(multiLayers.platforms.length).toBeGreaterThan(0) // module sub-platforms
    expect(multiLayers.availableModules?.length).toBeGreaterThanOrEqual(2)

    const multiCity = computeSceneLayout(multiMod, 'codeCity')
    expect(multiCity.districtRoads.length).toBeGreaterThanOrEqual(1)
    expect(multiCity.districtRoads[0].points.length).toBeGreaterThanOrEqual(2)

    // Single-module flat hexagonal project (hits single-module concentric branch)
    const flatHex = makeProjectDTO({
      controllers: [makeUnit({ name: 'FlatCtrl', packageName: 'com.acme.app', layerAnnotation: LayerAnnotation.CONTROLLER })],
      services: [makeUnit({ name: 'FlatSvc', packageName: 'com.acme.app', layerAnnotation: LayerAnnotation.SERVICE })],
      repositories: [makeUnit({ name: 'FlatRepo', packageName: 'com.acme.app', layerAnnotation: LayerAnnotation.REPOSITORY })],
      entities: [],
      documents: [],
      otherClasses: [
        makeUnit({ name: 'FlatDomain', packageName: 'com.acme.app', layerAnnotation: LayerAnnotation.OTHER, hexagonalRole: 'DOMAIN' }),
        makeUnit({ name: 'FlatInPort', packageName: 'com.acme.app', layerAnnotation: LayerAnnotation.OTHER, hexagonalRole: 'INBOUND_PORT', javaFileType: JavaFileType.INTERFACE }),
        makeUnit({ name: 'FlatOutPort', packageName: 'com.acme.app', layerAnnotation: LayerAnnotation.OTHER, hexagonalRole: 'OUTBOUND_PORT', javaFileType: JavaFileType.INTERFACE }),
        makeUnit({ name: 'FlatPort', packageName: 'com.acme.app', layerAnnotation: LayerAnnotation.OTHER, hexagonalRole: 'PORT', javaFileType: JavaFileType.INTERFACE }),
      ],
      testClasses: [makeUnit({ name: 'FlatTest', packageName: 'com.acme.app', layerAnnotation: LayerAnnotation.TESTING })],
    })
    const singleMod = computeSceneLayout(flatHex, 'concentric', { moduleFilter: null })
    expect(singleMod.cubes.length).toBeGreaterThanOrEqual(7)

    const wrappedLayers = computeSceneLayout(multiMod, 'layers')
    expect(wrappedLayers.cubes.length).toBeGreaterThanOrEqual(20)
  })

  it('draws UNKNOWN classes in ring 0 without relabelling them, with and without sectors', () => {
    const unknownIn = (packageName: string, name: string) =>
      makeUnit({ name, packageName, layerAnnotation: LayerAnnotation.OTHER, hexagonalRole: 'UNKNOWN' })
    const onlyOthers = (otherClasses: ReturnType<typeof makeUnit>[]) =>
      makeProjectDTO({
        controllers: [],
        services: [],
        repositories: [],
        entities: [],
        documents: [],
        otherClasses,
        testClasses: [],
      })

    const withSectors = computeSceneLayout(
      onlyOthers([unknownIn('com.acme.orders', 'Alpha'), unknownIn('com.acme.billing', 'Beta')]),
      'concentric',
    )
    expect(withSectors.sectors?.length).toBe(2)

    const withoutSectors = computeSceneLayout(
      onlyOthers([unknownIn('com.acme.orders', 'Alpha'), unknownIn('com.acme.orders', 'Beta')]),
      'concentric',
    )
    expect(withoutSectors.sectors).toEqual([])

    for (const layout of [withSectors, withoutSectors]) {
      expect(layout.cubes.map((c) => c.displayName).sort()).toEqual(['Alpha', 'Beta'])
      for (const cube of layout.cubes) {
        expect(layout.ringByCubeId[cube.id]).toMatchObject({ ringIndex: 0, role: 'UNKNOWN' })
      }
      expect(layout.rings[0].classCount).toBe(2)
    }
  })

  it('copies the explicit layer of each class to its ring info', () => {
    const layout = computeSceneLayout(
      makeProjectDTO({
        otherClasses: [
          makeUnit({
            name: 'PricePort',
            packageName: 'com.acme.shop.domain.ports.in',
            layerAnnotation: LayerAnnotation.OTHER,
            javaFileType: JavaFileType.INTERFACE,
            hexagonalRole: 'INBOUND_PORT',
            explicitLayer: 'DOMAIN',
          }),
        ],
      }),
      'concentric',
    )
    expect(layout.ringByCubeId['com.acme.shop.domain.ports.in.PricePort'].explicitLayer).toBe('DOMAIN')
  })

  it('suggests appropriate default layout for empty, hexagonal, layered and codeCity projects', () => {
    expect(
      suggestDefaultLayout(
        makeProjectDTO({
          controllers: [],
          services: [],
          repositories: [],
          entities: [],
          documents: [],
          otherClasses: [],
          testClasses: [],
        }),
      ),
    ).toBe('layers')

    // Hexagonal project (2+ ports & 2+ adapters)
    expect(
      suggestDefaultLayout(
        makeProjectDTO({
          controllers: [
            makeUnit({ name: 'C1', layerAnnotation: LayerAnnotation.CONTROLLER }),
            makeUnit({ name: 'C2', layerAnnotation: LayerAnnotation.CONTROLLER }),
          ],
          services: [],
          repositories: [],
          entities: [],
          documents: [],
          otherClasses: [
            makeUnit({
              name: 'P1Port',
              packageName: 'com.acme.port.in',
              layerAnnotation: LayerAnnotation.OTHER,
              javaFileType: JavaFileType.INTERFACE,
            }),
            makeUnit({
              name: 'P2Port',
              packageName: 'com.acme.port.out',
              layerAnnotation: LayerAnnotation.OTHER,
              javaFileType: JavaFileType.INTERFACE,
            }),
          ],
          testClasses: [],
        }),
      ),
    ).toBe('concentric')

    // Standard Spring layered project
    expect(suggestDefaultLayout(makeProjectDTO())).toBe('layers')

    // Non-Spring project with >= 3 top districts -> codeCity
    expect(
      suggestDefaultLayout(
        makeProjectDTO({
          controllers: [],
          services: [],
          repositories: [],
          entities: [],
          documents: [],
          otherClasses: [
            makeUnit({ name: 'A', packageName: 'com.acme.alpha', layerAnnotation: LayerAnnotation.OTHER }),
            makeUnit({ name: 'B', packageName: 'com.acme.beta', layerAnnotation: LayerAnnotation.OTHER }),
            makeUnit({ name: 'C', packageName: 'com.acme.gamma', layerAnnotation: LayerAnnotation.OTHER }),
          ],
          testClasses: [],
        }),
      ),
    ).toBe('codeCity')

    // Non-Spring project with < 3 top districts -> codeCity fallback
    expect(
      suggestDefaultLayout(
        makeProjectDTO({
          controllers: [],
          services: [],
          repositories: [],
          entities: [],
          documents: [],
          otherClasses: [
            makeUnit({ name: 'A', packageName: 'com.acme.core', layerAnnotation: LayerAnnotation.OTHER }),
            makeUnit({ name: 'B', packageName: 'com.acme.core', layerAnnotation: LayerAnnotation.OTHER }),
          ],
          testClasses: [],
        }),
      ),
    ).toBe('codeCity')
  })
})
