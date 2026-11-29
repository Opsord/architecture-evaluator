import React from 'react';
import { FaArrowsAlt, FaMouse, FaMousePointer, FaSearchPlus, FaSearchMinus } from 'react-icons/fa';
import { MdRotateRight } from 'react-icons/md';

const CanvasNavigationTips: React.FC = () => {
    return (
        <div className="w-full h-full flex items-center justify-center px-3 py-1.5">
            <div className="flex flex-wrap items-center justify-center gap-2 lg:gap-4 text-xs sm:text-sm">
                {/* Left Click - Rotate */}
                <div className="flex items-center gap-1.5 bg-white/80 rounded-lg px-2.5 py-1.5 shadow-xs border border-gray-border/60">
                    <FaMousePointer className="text-primary-dark text-sm shrink-0" aria-hidden="true" />
                    <span className="text-xs text-swamp-700">Left</span>
                    <MdRotateRight className="text-bright-turquoise-600 text-base shrink-0" aria-hidden="true" />
                    <span className="text-swamp-900 font-medium">Rotate</span>
                </div>

                {/* Right Click - Pan/Drag */}
                <div className="flex items-center gap-1.5 bg-white/80 rounded-lg px-2.5 py-1.5 shadow-xs border border-gray-border/60">
                    <FaMousePointer className="text-primary-dark text-sm shrink-0" aria-hidden="true" />
                    <span className="text-xs text-swamp-700">Right</span>
                    <FaArrowsAlt className="text-bright-turquoise-600 text-sm shrink-0" aria-hidden="true" />
                    <span className="text-swamp-900 font-medium">Pan</span>
                </div>

                {/* Mouse Wheel - Zoom */}
                <div className="flex items-center gap-1.5 bg-white/80 rounded-lg px-2.5 py-1.5 shadow-xs border border-gray-border/60">
                    <FaMouse className="text-primary-dark text-sm shrink-0" aria-hidden="true" />
                    <div className="flex items-center gap-0.5 text-bright-turquoise-600" aria-hidden="true">
                        <FaSearchMinus className="text-xs" />
                        <FaSearchPlus className="text-xs" />
                    </div>
                    <span className="text-swamp-900 font-medium">Zoom</span>
                </div>

                {/* Click to Select */}
                <div className="flex items-center gap-1.5 bg-white/80 rounded-lg px-2.5 py-1.5 shadow-xs border border-gray-border/60">
                    <FaMousePointer className="text-primary-dark text-sm shrink-0" aria-hidden="true" />
                    <div className="w-3.5 h-2.5 bg-bright-turquoise-300 rounded-xs border border-bright-turquoise-500 shrink-0" aria-hidden="true" />
                    <span className="text-swamp-900 font-medium">Select</span>
                </div>
            </div>
        </div>
    );
};

export default CanvasNavigationTips;
