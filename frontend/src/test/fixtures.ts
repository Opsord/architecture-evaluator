import type { ProjectAnalysisDTO } from '../types/ProjectAnalysisInstance'
import type { ProcessedClassInstance } from '../types/ProcessedClassInstance'
import type { HexagonalLayer, HexagonalRole, RoleSource } from '../types/analysis/ArchitecturalSignals'
import type { ImportCategory } from '../types/analysis/ImportCategory'
import { JavaFileType } from '../types/class/JavaFileType'
import { LayerAnnotation } from '../types/class/LayerAnnotation'

export interface UnitFixtureOptions {
  name?: string
  packageName?: string
  qualifiedName?: string
  layerAnnotation?: LayerAnnotation
  javaFileType?: JavaFileType
  linesOfCode?: number
  classDependencies?: string[]
  dependentClasses?: string[]
  implementedInterfaces?: string[]
  methodsCount?: number
  instability?: number
  afferentCoupling?: number
  efferentCoupling?: number
  cyclomaticComplexity?: number
  cohesion?: number
  hexagonalRole?: HexagonalRole
  domainPure?: boolean
  explicitLayer?: HexagonalLayer
  roleSource?: RoleSource
  roleEvidence?: string
  annotations?: string[]
  superClasses?: string[]
  classifiedDependencies?: Partial<Record<ImportCategory, string[]>>
  filePath?: string
  isTest?: boolean
}

export function makeUnit(opts: UnitFixtureOptions = {}): ProcessedClassInstance {
  const name = opts.name ?? 'SampleClass'
  const packageName = opts.packageName ?? 'com.acme.demo.service'
  const qualifiedName = opts.qualifiedName ?? (packageName ? `${packageName}.${name}` : name)
  const methodsCount = opts.methodsCount ?? 2
  const hasSignals =
    opts.hexagonalRole !== undefined ||
    opts.domainPure !== undefined ||
    opts.explicitLayer !== undefined ||
    opts.roleSource !== undefined

  return {
    classInstance: {
      name,
      packageName,
      qualifiedName,
      layerAnnotation: opts.layerAnnotation ?? LayerAnnotation.SERVICE,
      javaFileType: opts.javaFileType ?? JavaFileType.CLASS,
      linesOfCode: opts.linesOfCode ?? 80,
      classDependencies: opts.classDependencies ?? [],
      dependentClasses: opts.dependentClasses ?? [],
      implementedInterfaces: opts.implementedInterfaces ?? [],
      superClasses: opts.superClasses ?? [],
      methods: Array.from({ length: methodsCount }, (_, idx) => ({
        name: `method${idx}`,
        returnType: 'void',
        parameters: [],
        annotations: [],
        modifiers: ['public'],
        linesOfCode: 10,
      })),
      constructors: [],
      variables: [],
      annotations: opts.annotations ?? [],
      imports: [],
    },
    classAnalysisInstance: {
      couplingMetrics: {
        afferentCoupling: opts.afferentCoupling ?? 1,
        efferentCoupling: opts.efferentCoupling ?? 1,
        instability: opts.instability ?? 0.5,
      },
      complexityMetrics: {
        cyclomaticComplexity: opts.cyclomaticComplexity ?? 4,
        approxMcCabeCC: opts.cyclomaticComplexity ?? 4,
        maxMethodMcCabeCC: opts.cyclomaticComplexity ?? 4,
        cognitiveComplexity: 3,
        maxNestingDepth: 2,
      },
      cohesionMetrics: {
        lcom: opts.cohesion ?? 0.2,
        lcom5: opts.cohesion ?? 0.2,
        lcom5Applicable: true,
      },
      classifiedDependencies: opts.classifiedDependencies,
      architecturalSignals: hasSignals
        ? {
            hexagonalRole: opts.hexagonalRole,
            domainPure: opts.domainPure,
            explicitLayer: opts.explicitLayer,
            roleSource: opts.roleSource,
            roleEvidence: opts.roleEvidence,
          }
        : undefined,
    },
    filePath: opts.filePath,
  } as unknown as ProcessedClassInstance
}

export function makeProjectDTO(overrides: Partial<ProjectAnalysisDTO> = {}): ProjectAnalysisDTO {
  const controller = makeUnit({
    name: 'OrderController',
    packageName: 'com.acme.shop.controller',
    layerAnnotation: LayerAnnotation.CONTROLLER,
    linesOfCode: 120,
    instability: 0.9,
    classDependencies: ['com.acme.shop.service.OrderService'],
  })
  const service = makeUnit({
    name: 'OrderService',
    packageName: 'com.acme.shop.service',
    layerAnnotation: LayerAnnotation.SERVICE,
    linesOfCode: 200,
    instability: 0.5,
    classDependencies: ['com.acme.shop.repository.OrderRepository'],
    dependentClasses: ['com.acme.shop.controller.OrderController'],
  })
  const repository = makeUnit({
    name: 'OrderRepository',
    packageName: 'com.acme.shop.repository',
    layerAnnotation: LayerAnnotation.REPOSITORY,
    javaFileType: JavaFileType.INTERFACE,
    linesOfCode: 40,
    instability: 0.1,
    dependentClasses: ['com.acme.shop.service.OrderService'],
  })
  const entity = makeUnit({
    name: 'OrderEntity',
    packageName: 'com.acme.shop.entity',
    layerAnnotation: LayerAnnotation.ENTITY,
    linesOfCode: 60,
    instability: 0.0,
  })
  const doc = makeUnit({
    name: 'AuditDocument',
    packageName: 'com.acme.shop.document',
    layerAnnotation: LayerAnnotation.DOCUMENT,
    linesOfCode: 50,
  })
  const other = makeUnit({
    name: 'MoneyHelper',
    packageName: 'com.acme.shop.util',
    layerAnnotation: LayerAnnotation.OTHER,
    linesOfCode: 30,
  })
  const testUnit = makeUnit({
    name: 'OrderServiceTest',
    packageName: 'com.acme.shop.service',
    layerAnnotation: LayerAnnotation.TESTING,
    linesOfCode: 90,
  })

  return {
    projectName: 'Acme Shop',
    controllers: [controller],
    services: [service],
    repositories: [repository],
    entities: [entity],
    documents: [doc],
    otherClasses: [other],
    testClasses: [testUnit],
    ...overrides,
  } as ProjectAnalysisDTO
}
