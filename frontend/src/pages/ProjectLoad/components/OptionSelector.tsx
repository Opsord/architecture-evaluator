import React from 'react';
import { FaFileArchive, FaFolderOpen, FaGithub } from "react-icons/fa";

export type ProjectSourceOption = 'zip' | 'folder' | 'github';

interface OptionSelectorProps {
    value: ProjectSourceOption;
    onChange: (value: ProjectSourceOption) => void;
    disabled?: boolean;
}

const OptionSelector: React.FC<OptionSelectorProps> = ({ value, onChange, disabled = false }) => {
    const optionClasses = (selected: boolean) =>
        `flex items-center gap-4 px-5 py-3.5 rounded-xl transition-colors border-2 ${
            disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
        } ${
            selected
                ? 'border-primary dark:border-bright-turquoise-400 bg-bright-turquoise-50/80 dark:bg-bright-turquoise-950/50 shadow-sm'
                : 'border-gray-border/70 dark:border-swamp-800 bg-white/70 dark:bg-swamp-900/70 hover:bg-swamp-50 dark:hover:bg-swamp-800/70'
        }`;

    return (
        <fieldset className="space-y-3" disabled={disabled}>
            <legend className="text-xl font-bold mb-4 text-swamp-900 dark:text-swamp-50 select-none text-center">Select an option</legend>
            <label htmlFor="upload-zip" className={optionClasses(value === 'zip')}>
                <FaFileArchive className="text-2xl text-primary-dark dark:text-bright-turquoise-400 shrink-0" aria-hidden="true" />
                <span className="flex-1 text-base font-semibold text-swamp-900 dark:text-swamp-100">Upload project archive</span>
                <input
                    type="radio"
                    name="projectSource"
                    className="accent-primary dark:accent-bright-turquoise-400 w-5 h-5"
                    id="upload-zip"
                    checked={value === 'zip'}
                    disabled={disabled}
                    onChange={() => onChange('zip')}
                />
            </label>
            <label htmlFor="select-folder" className={optionClasses(value === 'folder')}>
                <FaFolderOpen className="text-2xl text-primary-dark dark:text-bright-turquoise-400 shrink-0" aria-hidden="true" />
                <span className="flex-1 text-base font-semibold text-swamp-900 dark:text-swamp-100">Select local folder</span>
                <input
                    type="radio"
                    name="projectSource"
                    className="accent-primary dark:accent-bright-turquoise-400 w-5 h-5"
                    id="select-folder"
                    checked={value === 'folder'}
                    disabled={disabled}
                    onChange={() => onChange('folder')}
                />
            </label>
            <label htmlFor="github-link" className={optionClasses(value === 'github')}>
                <FaGithub className="text-2xl text-primary-dark dark:text-bright-turquoise-400 shrink-0" aria-hidden="true" />
                <span className="flex-1 text-base font-semibold text-swamp-900 dark:text-swamp-100">Get from GitHub</span>
                <input
                    type="radio"
                    name="projectSource"
                    className="accent-primary dark:accent-bright-turquoise-400 w-5 h-5"
                    id="github-link"
                    checked={value === 'github'}
                    disabled={disabled}
                    onChange={() => onChange('github')}
                />
            </label>
        </fieldset>
    );
};

export default OptionSelector;
