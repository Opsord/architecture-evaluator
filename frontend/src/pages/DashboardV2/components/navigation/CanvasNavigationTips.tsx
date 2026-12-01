import React from "react";
import { FaArrowsAlt, FaMouse, FaMousePointer, FaSearchPlus } from "react-icons/fa";
import { MdRotateRight } from "react-icons/md";
import { FiX } from "react-icons/fi";

interface CanvasNavigationTipsProps {
    onClose?: () => void;
}

const CanvasNavigationTips: React.FC<CanvasNavigationTipsProps> = ({ onClose }) => {
    return (
        <div className="w-64 rounded-2xl bg-white/92 backdrop-blur-xl shadow-xl border border-bright-turquoise-200/90 overflow-hidden text-xs">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-swamp-100">
                <span className="text-xs font-bold uppercase tracking-wider text-swamp-900">
                    Controls & Shortcuts
                </span>
                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close controls help"
                        className="p-1 rounded-lg text-swamp-500 hover:text-swamp-900 hover:bg-swamp-50 transition-colors cursor-pointer"
                    >
                        <FiX className="w-3.5 h-3.5" aria-hidden={true} />
                    </button>
                )}
            </div>
            <div className="p-3 space-y-2 text-swamp-800">
                <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        <MdRotateRight className="text-bright-turquoise-600 text-base shrink-0" aria-hidden="true" />
                        Rotate
                    </span>
                    <span className="text-[11px] font-medium text-swamp-600 bg-swamp-50 px-2 py-0.5 rounded-md border border-swamp-100">
                        Left Drag
                    </span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        <FaArrowsAlt className="text-bright-turquoise-600 text-xs shrink-0" aria-hidden="true" />
                        Pan
                    </span>
                    <span className="text-[11px] font-medium text-swamp-600 bg-swamp-50 px-2 py-0.5 rounded-md border border-swamp-100">
                        Right Drag
                    </span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        <FaSearchPlus className="text-bright-turquoise-600 text-xs shrink-0" aria-hidden="true" />
                        Zoom
                    </span>
                    <span className="text-[11px] font-medium text-swamp-600 bg-swamp-50 px-2 py-0.5 rounded-md border border-swamp-100 inline-flex items-center gap-1">
                        <FaMouse className="text-[10px]" aria-hidden="true" />
                        Scroll
                    </span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        <FaMousePointer className="text-bright-turquoise-600 text-xs shrink-0" aria-hidden="true" />
                        Inspect class
                    </span>
                    <span className="text-[11px] font-medium text-swamp-600 bg-swamp-50 px-2 py-0.5 rounded-md border border-swamp-100">
                        Click Block
                    </span>
                </div>
                <div className="pt-2 border-t border-swamp-100 space-y-1.5">
                    <div className="flex items-center justify-between">
                        <span>Quick search</span>
                        <kbd className="text-[10px] font-semibold text-swamp-700 bg-swamp-50 px-1.5 py-0.5 rounded border border-swamp-200">
                            Ctrl + K
                        </kbd>
                    </div>
                    <div className="flex items-center justify-between">
                        <span>Close / Deselect</span>
                        <kbd className="text-[10px] font-semibold text-swamp-700 bg-swamp-50 px-1.5 py-0.5 rounded border border-swamp-200">
                            Esc
                        </kbd>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default React.memo(CanvasNavigationTips);
