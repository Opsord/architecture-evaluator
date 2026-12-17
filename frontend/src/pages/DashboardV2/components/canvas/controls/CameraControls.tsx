import { OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import React, { useEffect } from "react";
import { MOUSE, Spherical, Vector3 } from "three";
import type { CameraPreset } from "../layouts/types.ts";

const MIN_POLAR_ANGLE = 0.08;
const MAX_POLAR_ANGLE = Math.PI / 2 - 0.04;
const ROTATE_SPEED = 0.7;
const PAN_SPEED = 1.8;

// Disable OrbitControls' built-in left-mouse rotate so we can apply
// screen-half-aware horizontal rotation while keeping right-drag pan,
// wheel zoom, and touch gestures handled by OrbitControls.
const MOUSE_BUTTONS = {
    LEFT: undefined as unknown as MOUSE,
    MIDDLE: MOUSE.DOLLY,
    RIGHT: MOUSE.PAN,
};

interface OrbitControlsHandle {
    target: Vector3;
    update: () => void;
}

interface CameraControlsProps {
    cameraPreset: CameraPreset;
}

const CameraControls: React.FC<CameraControlsProps> = ({ cameraPreset: _cameraPreset }) => {
    const camera = useThree((state) => state.camera);
    const gl = useThree((state) => state.gl);
    const controls = useThree((state) => state.controls) as OrbitControlsHandle | null;
    const invalidate = useThree((state) => state.invalidate);

    useEffect(() => {
        const domElement = gl.domElement;
        if (!domElement) {
            return;
        }

        const offset = new Vector3();
        const spherical = new Spherical();
        const projected = new Vector3();

        let dragging = false;
        let lastX = 0;
        let lastY = 0;
        // +1 when dragging in the upper half (drag right -> clockwise),
        // -1 when dragging in the lower half (drag right -> counter-clockwise).
        let horizontalSign = -1;

        const onPointerDown = (event: PointerEvent) => {
            if (event.pointerType !== "mouse" || event.button !== 0 || !controls?.target) {
                return;
            }
            const rect = domElement.getBoundingClientRect();
            if (rect.height <= 0) {
                return;
            }
            projected.copy(controls.target).project(camera);
            const centerScreenY = rect.top + ((1 - projected.y) / 2) * rect.height;
            horizontalSign = event.clientY < centerScreenY ? 1 : -1;
            dragging = true;
            lastX = event.clientX;
            lastY = event.clientY;
        };

        const onPointerMove = (event: PointerEvent) => {
            if (!dragging || !controls?.target) {
                return;
            }
            const rect = domElement.getBoundingClientRect();
            if (rect.height <= 0) {
                return;
            }
            const dx = event.clientX - lastX;
            const dy = event.clientY - lastY;
            lastX = event.clientX;
            lastY = event.clientY;

            if (dx === 0 && dy === 0) {
                return;
            }

            offset.copy(camera.position).sub(controls.target);
            spherical.setFromVector3(offset);

            spherical.theta += (horizontalSign * ROTATE_SPEED * 2 * Math.PI * dx) / rect.height;
            spherical.phi -= (ROTATE_SPEED * 2 * Math.PI * dy) / rect.height;
            spherical.phi = Math.max(MIN_POLAR_ANGLE, Math.min(MAX_POLAR_ANGLE, spherical.phi));
            spherical.makeSafe();

            offset.setFromSpherical(spherical);
            camera.position.copy(controls.target).add(offset);
            camera.lookAt(controls.target);
            controls.update();
            invalidate();
        };

        const stopDragging = () => {
            dragging = false;
        };

        domElement.addEventListener("pointerdown", onPointerDown);
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", stopDragging);
        window.addEventListener("pointercancel", stopDragging);

        return () => {
            domElement.removeEventListener("pointerdown", onPointerDown);
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", stopDragging);
            window.removeEventListener("pointercancel", stopDragging);
        };
    }, [camera, controls, gl, invalidate]);

    return (
        <OrbitControls
            makeDefault
            enableRotate={true}
            enablePan={true}
            enableZoom={true}
            panSpeed={PAN_SPEED}
            mouseButtons={MOUSE_BUTTONS}
            minPolarAngle={MIN_POLAR_ANGLE}
            maxPolarAngle={MAX_POLAR_ANGLE}
            screenSpacePanning={true}
        />
    );
};

export default React.memo(CameraControls);
