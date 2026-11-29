import { FaBookOpen, FaCube, FaSearch, FaTerminal } from "react-icons/fa";
import { useNavigation } from "../../context/NavigationContext";
import { IS_DEMO_MODE } from "../../config/demo";
import InfoCard from "./components/InfoCard";

function Home() {
    const { setCurrentPage } = useNavigation();

    return (
        <div className="flex flex-col items-center justify-center min-h-[80vh] py-10 sm:py-14 px-4">
            {/* Title */}
            <div className="w-full max-w-4xl mb-10 text-center">
                <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-swamp-900 text-balance">
                    Architecture Evaluator
                </h1>
                <p className="text-lg text-swamp-800 max-w-2xl mx-auto mt-4 leading-relaxed text-balance">
                    Analyze your software architecture with ease and different maintainability metrics.
                </p>
            </div>
            <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-10 items-stretch">
                {/* Section 1 (left-info) */}
                <div className="flex">
                    <InfoCard />
                </div>
                {/* Section 2 (right-menu) */}
                <div className="flex flex-col h-full">
                    <div className="flex flex-col gap-4 bg-white/90 backdrop-blur rounded-2xl shadow-xl p-8 sm:p-10 h-full justify-center border border-gray-border">
                        {IS_DEMO_MODE ? (
                            <>
                                <button
                                    type="button"
                                    className="flex items-center justify-center gap-3.5 w-full py-5 px-6 text-xl sm:text-2xl bg-gradient-to-r from-primary to-bright-turquoise-400 text-white font-bold rounded-xl shadow-lg cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-2xl active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    onClick={() => setCurrentPage('dashboard')}
                                >
                                    <FaCube className="text-2xl shrink-0" aria-hidden="true" />
                                    Try Live Demo
                                </button>
                                <button
                                    type="button"
                                    className="flex items-center justify-center gap-3 w-full py-4 px-6 text-lg sm:text-xl bg-gradient-to-r from-bright-turquoise-400 to-primary text-white font-bold rounded-xl shadow-md cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    onClick={() => setCurrentPage('instructions')}
                                >
                                    <FaBookOpen className="text-xl shrink-0" aria-hidden="true" />
                                    Instructions
                                </button>
                                <button
                                    type="button"
                                    className="flex items-center justify-center gap-3 w-full py-3.5 px-6 text-base bg-white text-primary-dark font-semibold rounded-xl border border-primary/40 shadow-sm cursor-pointer transition-colors duration-200 hover:bg-bright-turquoise-50 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    onClick={() => setCurrentPage('load')}
                                >
                                    <FaTerminal className="text-lg shrink-0" aria-hidden="true" />
                                    Run Locally
                                </button>
                            </>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    className="flex items-center justify-center gap-3.5 w-full py-5 px-6 text-xl sm:text-2xl bg-gradient-to-r from-primary to-bright-turquoise-400 text-white font-bold rounded-xl shadow-lg cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-2xl active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    onClick={() => setCurrentPage('load')}
                                >
                                    <FaSearch className="text-2xl shrink-0" aria-hidden="true" />
                                    Scan Project
                                </button>
                                <button
                                    type="button"
                                    className="flex items-center justify-center gap-3 w-full py-4 px-6 text-lg bg-white text-primary-dark font-semibold rounded-xl border border-primary/40 shadow-sm cursor-pointer transition-colors duration-200 hover:bg-bright-turquoise-50 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                    onClick={() => setCurrentPage('instructions')}
                                >
                                    <FaBookOpen className="text-xl shrink-0" aria-hidden="true" />
                                    Instructions
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
export default Home;