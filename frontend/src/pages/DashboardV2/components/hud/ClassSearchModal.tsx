import React, { useEffect, useMemo, useRef, useState } from "react";
import { FiBox, FiSearch, FiX } from "react-icons/fi";
import type { SearchableClassItem } from "../canvas/CompUnitsScene.tsx";

interface ClassSearchModalProps {
    open: boolean;
    items: SearchableClassItem[];
    selectedId: string | null;
    onSelect: (item: SearchableClassItem) => void;
    onClose: () => void;
}

const ClassSearchModal: React.FC<ClassSearchModalProps> = ({
    open,
    items,
    selectedId,
    onSelect,
    onClose,
}) => {
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (!open) return;
        setQuery("");
        setActiveIndex(0);
        const timer = window.setTimeout(() => {
            inputRef.current?.focus();
        }, 10);
        return () => window.clearTimeout(timer);
    }, [open]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) {
            return items.slice(0, 40);
        }
        return items
            .filter(
                (item) =>
                    item.name.toLowerCase().includes(q) ||
                    item.packageName.toLowerCase().includes(q) ||
                    item.layer.toLowerCase().includes(q),
            )
            .slice(0, 40);
    }, [items, query]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query]);

    if (!open) {
        return null;
    }

    const handleKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === "Escape") {
            event.preventDefault();
            onClose();
            return;
        }
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
            return;
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((prev) =>
                filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0,
            );
            return;
        }
        if (event.key === "Enter" && filtered[activeIndex]) {
            event.preventDefault();
            onSelect(filtered[activeIndex]);
            onClose();
        }
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Search classes"
            className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
        >
            <button
                type="button"
                aria-label="Close search"
                onClick={onClose}
                className="fixed inset-0 bg-swamp-950/25 backdrop-blur-xs cursor-default"
            />
            <div className="relative z-10 w-full max-w-lg rounded-2xl bg-white/95 dark:bg-swamp-950/95 backdrop-blur-xl shadow-2xl border border-bright-turquoise-200/90 dark:border-swamp-700 overflow-hidden">
                {/* Search input */}
                <div className="flex items-center gap-2.5 px-4 py-3 border-b border-swamp-100 dark:border-swamp-800">
                    <FiSearch className="w-4 h-4 text-primary-dark dark:text-bright-turquoise-400 shrink-0" aria-hidden={true} />
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Search class by name, package, or layer..."
                        className="flex-1 bg-transparent text-sm text-swamp-950 dark:text-swamp-50 placeholder:text-swamp-500 dark:placeholder:text-swamp-400 focus:outline-none"
                    />
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close search"
                        className="p-1 rounded-lg text-swamp-500 dark:text-swamp-400 hover:text-swamp-900 dark:hover:text-white hover:bg-swamp-50 dark:hover:bg-swamp-800 transition-colors cursor-pointer"
                    >
                        <FiX className="w-4 h-4" aria-hidden={true} />
                    </button>
                </div>

                {/* Results */}
                <ul className="max-h-80 overflow-y-auto p-1.5 space-y-0.5">
                    {filtered.length === 0 ? (
                        <li className="px-4 py-8 text-center text-xs text-swamp-600 dark:text-swamp-300">
                            No classes match &ldquo;{query}&rdquo;.
                        </li>
                    ) : (
                        filtered.map((item, idx) => {
                            const isActive = idx === activeIndex;
                            const isSelected = item.id === selectedId;
                            return (
                                <li key={item.id}>
                                    <button
                                        type="button"
                                        onMouseEnter={() => setActiveIndex(idx)}
                                        onClick={() => {
                                            onSelect(item);
                                            onClose();
                                        }}
                                        className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
                                            isActive
                                                ? "bg-bright-turquoise-50 dark:bg-bright-turquoise-950/70 text-swamp-950 dark:text-swamp-50 ring-1 ring-bright-turquoise-300/80 dark:ring-bright-turquoise-700"
                                                : "text-swamp-800 dark:text-swamp-200 hover:bg-swamp-50 dark:hover:bg-swamp-900"
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <FiBox
                                                className={`w-4 h-4 shrink-0 ${
                                                    isSelected ? "text-bright-turquoise-600 dark:text-bright-turquoise-400" : "text-primary dark:text-bright-turquoise-400/80"
                                                }`}
                                                aria-hidden={true}
                                            />
                                            <div className="min-w-0">
                                                <div className="text-xs font-semibold truncate">
                                                    {item.name}
                                                </div>
                                                {item.packageName && (
                                                    <div className="text-[11px] text-swamp-600 dark:text-swamp-400 truncate">
                                                        {item.packageName}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-swamp-100/90 dark:bg-swamp-800 text-primary-dark dark:text-bright-turquoise-300 shrink-0">
                                            {item.layer}
                                        </span>
                                    </button>
                                </li>
                            );
                        })
                    )}
                </ul>

                {/* Footer hint */}
                <div className="px-4 py-2 border-t border-swamp-100 dark:border-swamp-800 bg-swamp-50/50 dark:bg-swamp-900/60 flex items-center justify-between text-[11px] text-swamp-600 dark:text-swamp-300">
                    <span>
                        {filtered.length} of {items.length} classes
                    </span>
                    <div className="flex items-center gap-2">
                        <span>↑↓ navigate</span>
                        <span>↵ select</span>
                        <span>Esc close</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default React.memo(ClassSearchModal);
