import { FaGithub } from "react-icons/fa";
import { REPO_URL } from "../../../config/demo";

const InfoCard = () => {
    return (
        <div className="w-full h-full p-8 bg-white/85 backdrop-blur-lg border border-gray-border rounded-2xl shadow-xl flex flex-col justify-between gap-6">
            <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <img
                            src={`${import.meta.env.BASE_URL}archev-icon.svg`}
                            alt="ArchEv logo"
                            width={44}
                            height={44}
                            className="w-11 h-11 shrink-0"
                        />
                        <span className="text-primary-dark font-extrabold text-3xl tracking-tight">ArchEv</span>
                    </div>
                    <a
                        href={REPO_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="GitHub Repository"
                        className="p-2 -m-2 rounded-lg text-swamp-700 hover:text-primary hover:bg-swamp-100/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        <FaGithub size={24} aria-hidden="true" />
                    </a>
                </div>
                <div className="space-y-2.5">
                    <h2 className="text-xl font-semibold text-swamp-900">Automatic Architecture Evaluation</h2>
                    <p className="text-swamp-800 text-base leading-relaxed">
                        Analyze your Spring Boot Java projects with maintainability metrics and interactive visualizations. No advanced metric knowledge required.
                    </p>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-gray-border/80 text-xs font-semibold">
                <span className="px-3 py-1 bg-swamp-100 text-swamp-800 border border-swamp-200 rounded-full">Spring Boot</span>
                <span className="px-3 py-1 bg-bright-turquoise-100 text-bright-turquoise-800 border border-bright-turquoise-200 rounded-full">Java 21 AST</span>
                <span className="px-3 py-1 bg-white text-swamp-700 border border-gray-border rounded-full">3D WebGL</span>
            </div>
        </div>
    );
};

export default InfoCard;