import React from "react";
import { FaArrowsAlt, FaMouse, FaMousePointer, FaSearchPlus } from "react-icons/fa";
import { MdRotateRight } from "react-icons/md";
import { FiX } from "react-icons/fi";

interface CanvasNavigationTipsProps {
    onClose?: () => void;
}

const CanvasNavigationTips: React.FC<CanvasNavigationTipsProps> = ({ onClose }) => {
    return (
        <div className="w-64 rounded-2xl bg-white/92 dark:bg-swamp-950/95 backdrop-blur-xl shadow-xl border border-bright-turquoise-200/90 dark:border-swamp-700 overflow-hidden text-xs">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-swamp-100 dark:border-swamp-800">
                <span className="text-xs font-bold uppercase tracking-wider text-swamp-900 dark:text-swamp-50">
                    Controls & Shortcuts
                </span>
                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close controls help"
                        className="p-1 rounded-lg text-swamp-500 dark:text-swamp-400 hover:text-swamp-900 dark:hover:text-white hover:bg-swamp-50 dark:hover:bg-swamp-800 transition-colors cursor-pointer"
                    >
                        <FiX className="w-3.5 h-3.5" aria-hidden={true} />
                    </button>
                )}
            </div>
            <div className="p-3 space-y-2 text-swamp-800 dark:text-swamp-200">
                <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        <MdRotateRight className="text-bright-turquoise-600 dark:text-bright-turquoise-400 text-base shrink-0" aria-hidden="true" />
                        Rotate
                    </span>
                    <span className="text-[11px] font-medium text-swamp-600 dark:text-swamp-300 bg-swamp-50 dark:bg-swamp-900 px-2 py-0.5 rounded-md border border-swamp-100 dark:border-swamp-800">
                        Left Drag
                    </span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        <FaArrowsAlt className="text-bright-turquoise-600 dark:text-bright-turquoise-400 text-xs shrink-0" aria-hidden="true" />
                        Pan
                    </span>
                    <span className="text-[11px] font-medium text-swamp-600 dark:text-swamp-300 bg-swamp-50 dark:bg-swamp-900 px-2 py-0.5 rounded-md border border-swamp-100 dark:border-swamp-800">
                        Right Drag
                    </span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        <FaSearchPlus className="text-bright-turquoise-600 dark:text-bright-turquoise-400 text-xs shrink-0" aria-hidden="true" />
                        Zoom
                    </span>
                    <span className="text-[11px] font-medium text-swamp-600 dark:text-swamp-300 bg-swamp-50 dark:bg-swamp-900 px-2 py-0.5 rounded-md border border-swamp-100 dark:border-swamp-800 inline-flex items-center gap-1">
                        <FaMouse className="text-[10px]" aria-hidden="true" />
                        Scroll
                    </span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                        <FaMousePointer className="text-bright-turquoise-600 dark:text-bright-turquoise-400 text-xs shrink-0" aria-hidden="true" />
                        Inspect class
                    </span>
                    <span className="text-[11px] font-medium text-swamp-600 dark:text-swamp-300 bg-swamp-50 dark:bg-swamp-900 px-2 py-0.5 rounded-md border border-swamp-100 dark:border-swamp-800">
                        Click Block
                    </span>
                </div>
                <div className="pt-2 border-t border-swamp-100 dark:border-swamp-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                        <span>Quick search</span>
                        <kbd className="text-[10px] font-semibold text-swamp-700 dark:text-swamp-200 bg-swamp-50 dark:bg-swamp-900 px-1.5 py-0.5 rounded border border-swamp-200 dark:border-swamp-700">
                            Ctrl + K
                        </kbd>
                    </div>
                    <div className="flex items-center justify-between">
                        <span>Close / Deselect</span>
                        <kbd className="text-[10px] font-semibold text-swamp-700 dark:text-swamp-200 bg-swamp-50 dark:bg-swamp-900 px-1.5 py-0.5 rounded border border-swamp-200 dark:border-swamp-700">
                            Esc
                        </kbd>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default React.memo(CanvasNavigationTips);
