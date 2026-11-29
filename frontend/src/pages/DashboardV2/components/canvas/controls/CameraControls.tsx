import { OrbitControls } from "@react-three/drei";
import React from "react";
import type { CameraPreset } from "../layouts/types.ts";

interface CameraControlsProps {
    cameraPreset: CameraPreset;
}

const CameraControls: React.FC<CameraControlsProps> = ({ cameraPreset }) => {
    const isIsometric = cameraPreset === "isometric";
    return (
        <OrbitControls
            makeDefault
            enableRotate={true}
            enablePan={true}
            enableZoom={true}
            minPolarAngle={isIsometric ? 0.05 : Math.PI / 6}
            maxPolarAngle={isIsometric ? Math.PI / 2 - 0.05 : (5 * Math.PI) / 6}
            screenSpacePanning={true}
        />
    );
};

export default React.memo(CameraControls);
