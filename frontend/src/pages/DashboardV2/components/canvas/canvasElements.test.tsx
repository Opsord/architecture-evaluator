import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { makeUnit } from '../../../../test/fixtures'
import { JavaFileType } from '../../../../types/class/JavaFileType'

vi.mock('@react-three/fiber', () => {
  const mockThreeState = {
    camera: {
      position: { set: vi.fn(), copy: vi.fn() },
      lookAt: vi.fn(),
      updateProjectionMatrix: vi.fn(),
      fov: 45,
      far: 1000,
    },
    gl: { domElement: document.createElement('canvas') },
    size: { width: 1024, height: 768 },
    invalidate: vi.fn(),
  }
  return {
    useFrame: vi.fn(),
    useThree: (selector?: (s: typeof mockThreeState) => unknown) =>
      selector ? selector(mockThreeState) : mockThreeState,
  }
})

vi.mock('@react-three/drei', () => ({
  Html: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Text: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Line: () => <div data-testid="drei-line" />,
  Edges: () => <div data-testid="drei-edges" />,
  Billboard: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}))

import CubeElement from './elements/CubeElement'
import BlueprintGrid from './elements/BlueprintGrid'
import LayerFloor from './elements/LayerFloor'
import ConcentricRing from './elements/ConcentricRing'
import CityRoadsLayer from './agrupators/CityRoadsLayer'
import SkybridgeLayer from './agrupators/SkybridgeLayer'
import DependencyLinesLayer from './agrupators/DependencyLinesLayer'
import RadialSectors from './elements/RadialSectors'
import DistrictPlatform from './elements/DistrictPlatform'
import DependencyLine from './elements/DependencyLine'
import LayerLabelsOverlay from './LayerLabelsOverlay'
import type { DependencyEdge } from './layouts/types'

describe('3D canvas elements & agrupators', () => {
  it('renders CubeElement across complexity/cohesion/instability tiers and selection states', () => {
    const low = makeUnit({ name: 'LowCC', cyclomaticComplexity: 5, cohesion: 0.1, instability: 0.2 })
    const med = makeUnit({ name: 'MedCC', cyclomaticComplexity: 15, cohesion: 0.5, instability: 0.6 })
    const high = makeUnit({ name: 'HighCC', cyclomaticComplexity: 25, cohesion: 0.9, instability: 0.9 })
    const veryHigh = makeUnit({
      name: 'VeryHighCC',
      cyclomaticComplexity: 50,
      javaFileType: JavaFileType.INTERFACE,
    })

    const onSelect = vi.fn()
    const { rerender, container } = render(
      <CubeElement
        id="low"
        position={[0, 0, 0]}
        size={[2, 2, 2]}
        unit={low}
        label="LowCC"
        isSelected={false}
        dimmed={false}
        vibrationEnabled={true}
        onSelect={onSelect}
      />,
    )
    expect(container.firstChild).not.toBeNull()
    const mesh = container.querySelector('mesh')
    if (mesh) {
      fireEvent.pointerOver(mesh)
      fireEvent.pointerOut(mesh)
      fireEvent.click(mesh)
    }

    rerender(
      <CubeElement
        id="med"
        position={[1, 2, 3]}
        size={[2, 2, 2]}
        unit={med}
        label="MedCC"
        isSelected={true}
        dimmed={false}
        vibrationEnabled={false}
        onSelect={vi.fn()}
      />,
    )

    rerender(
      <CubeElement
        id="high"
        position={[0, 0, 0]}
        size={[2, 2, 2]}
        unit={high}
        label="HighCC"
        isSelected={false}
        dimmed={true}
        isDependency={true}
        vibrationEnabled={true}
        onSelect={vi.fn()}
      />,
    )
    rerender(
      <CubeElement
        id="vhigh"
        position={[0, 0, 0]}
        size={[2, 2, 2]}
        unit={veryHigh}
        label="VeryHighCC"
        isSelected={false}
        dimmed={false}
        isDependent={true}
        vibrationEnabled={true}
        onSelect={vi.fn()}
      />,
    )
  })

  it('renders DependencyLinesLayer in all, focus, violations and auto modes', () => {
    const edges: DependencyEdge[] = [
      {
        key: 'A->B',
        source: 'A',
        target: 'B',
        sourceLabel: 'A',
        targetLabel: 'B',
        from: [0, 0, 0],
        to: [4, 0, 0],
      },
      {
        key: 'B->A',
        source: 'B',
        target: 'A',
        sourceLabel: 'B',
        targetLabel: 'A',
        from: [4, 0, 0],
        to: [0, 0, 0],
      },
    ]
    const ringByCubeId = {
      A: { ringIndex: 0 as const, ringLabel: 'Domain', role: 'DOMAIN' as const, isPort: false },
      B: { ringIndex: 3 as const, ringLabel: 'Adapters', role: 'DRIVEN_ADAPTER' as const, isPort: false },
    }

    const { rerender } = render(
      <DependencyLinesLayer
        allEdges={edges}
        selectedCube={null}
        lineVisibility="all"
        ringByCubeId={ringByCubeId}
      />,
    )
    expect(screen.getAllByTestId('drei-line').length).toBeGreaterThan(0)

    rerender(
      <DependencyLinesLayer
        allEdges={edges}
        selectedCube="A"
        lineVisibility="focus"
        ringByCubeId={ringByCubeId}
      />,
    )

    rerender(
      <DependencyLinesLayer
        allEdges={edges}
        selectedCube={null}
        lineVisibility="violations"
        ringByCubeId={ringByCubeId}
      />,
    )

    // Auto mode with many edges (>150) triggers BatchedDenseLines when lineVisibility="all"
    const manyEdges: DependencyEdge[] = Array.from({ length: 300 }, (_, i) => ({
      key: `S${i}->T${i}`,
      source: `S${i}`,
      target: `T${i}`,
      sourceLabel: `S${i}`,
      targetLabel: `T${i}`,
      from: [i, 0, 0],
      to: [i + 1, 1, 0],
    }))
    rerender(
      <DependencyLinesLayer
        allEdges={manyEdges}
        selectedCube={null}
        lineVisibility="all"
        ringByCubeId={{}}
      />,
    )
    rerender(
      <DependencyLinesLayer
        allEdges={manyEdges}
        selectedCube={null}
        lineVisibility="focus"
        ringByCubeId={undefined}
      />,
    )
    rerender(
      <DependencyLinesLayer
        allEdges={manyEdges}
        selectedCube="S0"
        lineVisibility="violations"
        ringByCubeId={{}}
      />,
    )
  })

  it('renders LayerLabelsOverlay with items and toggles visibility', () => {
    const { container } = render(
      <LayerLabelsOverlay
        items={[
          { label: 'Controllers', color: '#38bdf8' },
          { label: 'Services', color: '#34d399' },
        ]}
      />,
    )
    const toggleBtn = screen.getByRole('button')
    fireEvent.click(toggleBtn)
    expect(container.textContent).toContain('Controllers')
    expect(container.textContent).toContain('Services')
  })

  it('renders RadialSectors and DistrictPlatform meshes', () => {
    const { container } = render(
      <>
        <RadialSectors
          sectors={[
            { id: 's1', label: 'orders', startAngle: 0, endAngle: Math.PI, outerRadius: 20, color: '#38bdf8', classCount: 5 },
            { id: 's2', label: 'billing', startAngle: Math.PI, endAngle: Math.PI * 2, outerRadius: 20, color: '#34d399', classCount: 3 },
          ]}
          rings={[
            { ringIndex: 0, innerRadius: 0, outerRadius: 5, baseY: 2.4, topY: 3.6, thickness: 1.2, color: '#14b8a6', orderLabel: '01', shortLabel: 'Domain', classCount: 2, label: '01 Domain (2)' },
            { ringIndex: 1, innerRadius: 5.35, outerRadius: 10, baseY: 1.2, topY: 2.4, thickness: 1.2, color: '#6366f1', orderLabel: '02', shortLabel: 'Application', classCount: 2, label: '02 Application (2)' },
            { ringIndex: 2, innerRadius: 10.35, outerRadius: 15, baseY: 0, topY: 1.2, thickness: 1.2, color: '#0ea5e9', orderLabel: '03', shortLabel: 'Ports', classCount: 2, label: '03 Ports (2)' },
            { ringIndex: 3, innerRadius: 15.35, outerRadius: 20, baseY: -0.8, topY: 0, thickness: 0.8, color: '#64748b', orderLabel: '04', shortLabel: 'Adapters', classCount: 2, label: '04 Adapters (2)' },
          ]}
        />
        <DistrictPlatform
          platform={{
            id: 'd1',
            label: 'orders',
            breadcrumb: ['com', 'acme', 'orders'],
            classCount: 5,
            depth: 0,
            position: [0, 0, 0],
            size: [10, 0.5, 10],
            color: '#bae6fd',
          }}
          isHovered={true}
          onHoverStart={vi.fn()}
          onHoverEnd={vi.fn()}
        />
        <DependencyLine
          source="A"
          target="B"
          from={[0, 0, 0]}
          to={[5, 2, 0]}
          direction="outgoing"
          isViolation={true}
          violationMessage="Violation msg"
          bidirectional={true}
          sourceLabel="A"
          targetLabel="B"
          arcDirection="up"
          isHovered={true}
          isConnected={true}
          setHoveredLine={vi.fn()}
        />
        <DependencyLine
          source="B"
          target="A"
          from={[0, 0, 0]}
          to={[5, 0, 0]}
          direction="incoming"
          isViolation={false}
          bidirectional={false}
          sourceLabel="B"
          targetLabel="A"
          arcDirection="front"
          dense={true}
          isHovered={false}
          isConnected={false}
          setHoveredLine={vi.fn()}
        />
      </>,
    )
    expect(container.querySelectorAll('linesegments').length).toBeGreaterThanOrEqual(2)
  })

  it('renders BlueprintGrid, LayerFloor, extruded ConcentricRing, CityRoadsLayer and SkybridgeLayer', () => {
    const { container } = render(
      <>
        <BlueprintGrid
          bounds={{ centerX: 0, centerY: 0, centerZ: 0, width: 30, height: 15, depth: 30, minY: -2, maxZ: 15 }}
        />
        <LayerFloor
          floor={{
            id: 'floor-controllers',
            key: 'controllers',
            label: 'Controllers',
            orderLabel: '01',
            tierIndex: 0,
            classCount: 3,
            position: [0, 5, 0],
            size: [16, 0.42, 10],
            color: '#e0f2fe',
            accentColor: '#0284c7',
          }}
          isHovered={true}
          onHoverStart={vi.fn()}
          onHoverEnd={vi.fn()}
        />
        <ConcentricRing
          ring={{
            ringIndex: 0,
            innerRadius: 0,
            outerRadius: 6,
            baseY: 2.4,
            topY: 3.6,
            thickness: 1.2,
            color: '#14b8a6',
            orderLabel: '01',
            shortLabel: 'Domain',
            classCount: 4,
            label: '01 Domain (4)',
          }}
          isHovered={true}
          onHoverStart={vi.fn()}
          onHoverEnd={vi.fn()}
        />
        <CityRoadsLayer
          roads={[
            {
              id: 'road-1',
              fromDistrictId: 'd1',
              toDistrictId: 'd2',
              fromLabel: 'orders',
              toLabel: 'billing',
              forwardCount: 3,
              backwardCount: 1,
              totalCount: 4,
              width: 0.8,
              points: [
                [0, 0.04, 0],
                [5, 0.04, 0],
                [5, 0.04, 5],
              ],
            },
          ]}
          hoveredRoadId="road-1"
          onHoverStart={vi.fn()}
          onHoverEnd={vi.fn()}
        />
        <SkybridgeLayer
          edges={[
            {
              key: 'A->B',
              source: 'A',
              target: 'B',
              sourceLabel: 'A',
              targetLabel: 'B',
              from: [0, 3, 0],
              to: [8, 5, 4],
              direction: 'outgoing',
              bidirectional: true,
            },
          ]}
        />
      </>,
    )
    expect(container.querySelectorAll('mesh').length).toBeGreaterThanOrEqual(4)
  })
})
