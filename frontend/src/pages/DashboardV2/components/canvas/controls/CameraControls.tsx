import { OrbitControls } from "@react-three/drei";
import React from "react";
import type { CameraPreset } from "../layouts/types.ts";

interface CameraControlsProps {
    cameraPreset: CameraPreset;
}

const CameraControls: React.FC<CameraControlsProps> = ({ cameraPreset: _cameraPreset }) => {
    return (
        <OrbitControls
            makeDefault
            enableRotate={true}
            enablePan={true}
            enableZoom={true}
            minPolarAngle={0.08}
            maxPolarAngle={Math.PI / 2 - 0.04}
            screenSpacePanning={true}
        />
    );
};

export default React.memo(CameraControls);
