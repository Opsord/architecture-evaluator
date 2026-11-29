import React from "react";
import { BoxGeometry, DoubleSide } from "three";

interface LayerBoxProps {
    position: [number, number, number];
    size: [number, number, number];
}

const UNIT_BOX_GEOMETRY = new BoxGeometry(1, 1, 1);
const noopRaycast = () => {};

const LayerBox: React.FC<LayerBoxProps> = ({ position, size }) => (
    <mesh
        position={position}
        scale={size}
        geometry={UNIT_BOX_GEOMETRY}
        renderOrder={-1}
        raycast={noopRaycast}
    >
        <meshStandardMaterial
            color="#cff8f5"
            transparent={true}
            opacity={0.05}
            side={DoubleSide}
            depthWrite={false}
        />
    </mesh>
);

export default React.memo(LayerBox);
