import React from 'react';
import { FaArrowLeft, FaLayerGroup, FaChartLine, FaEye } from 'react-icons/fa';
import { useNavigation } from '../../context/NavigationContext';
import { IS_DEMO_MODE } from '../../config/demo';

const Instructions: React.FC = () => {
    const { setCurrentPage } = useNavigation();

    return (
        <div className="w-full py-8 px-4">
            <div className="max-w-5xl mx-auto">
                {/* Header */}
                <div className="mb-8">
                    <button
                        type="button"
                        onClick={() => setCurrentPage('home')}
                        className="inline-flex items-center gap-2 mb-4 px-2 py-1 -ml-2 rounded-lg text-swamp-800 font-medium hover:text-swamp-950 hover:bg-white/50 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        <FaArrowLeft aria-hidden="true" />
                        <span>Back to Home</span>
                    </button>

                    <div className="text-center">
                        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-swamp-900 mb-3 text-balance">
                            User Guide — ArchEv
                        </h1>
                        <p className="text-base text-swamp-700 font-medium">
                            July 2025
                        </p>
                    </div>
                </div>

                {/* Introduction */}
                <div className="bg-white/90 backdrop-blur rounded-2xl shadow-xl p-8 mb-8 border border-gray-border">
                    <p className="text-lg text-swamp-900 leading-relaxed max-w-prose">
                        This manual is intended for people visiting the architecture evaluation application for the first time.
                        Here you'll find a brief introduction to the layered monolithic architecture model, an explanation of
                        the metrics used in the analysis, and a visual guide on how to interpret the results displayed in the interface.
                    </p>
                </div>

                {/* Architecture Section */}
                <div className="bg-gradient-to-r from-swamp-100/90 to-background-light/90 backdrop-blur rounded-2xl shadow-xl p-8 mb-8 border border-gray-border">
                    <div className="flex items-center gap-3 mb-5">
                        <FaLayerGroup className="text-2xl text-primary-dark shrink-0" aria-hidden="true" />
                        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-swamp-900">
                            Introduction to Layered Architecture
                        </h2>
                    </div>

                    <p className="text-base sm:text-lg text-swamp-800 mb-6 leading-relaxed">
                        The tool identifies and represents the structure of the analyzed application based on the
                        typical separation of a layered monolithic architecture:
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="bg-white/85 rounded-xl p-6 shadow-sm border border-gray-border/70">
                            <h3 className="text-lg font-bold text-primary-dark mb-2">Controllers</h3>
                            <p className="text-swamp-800 leading-relaxed">
                                Responsible for receiving requests and coordinating responses.
                            </p>
                        </div>

                        <div className="bg-white/85 rounded-xl p-6 shadow-sm border border-gray-border/70">
                            <h3 className="text-lg font-bold text-primary-dark mb-2">Services</h3>
                            <p className="text-swamp-800 leading-relaxed">
                                Contain the main business logic of the application.
                            </p>
                        </div>

                        <div className="bg-white/85 rounded-xl p-6 shadow-sm border border-gray-border/70">
                            <h3 className="text-lg font-bold text-primary-dark mb-2">Repositories</h3>
                            <p className="text-swamp-800 leading-relaxed">
                                Manage data access from files or databases.
                            </p>
                        </div>

                        <div className="bg-white/85 rounded-xl p-6 shadow-sm border border-gray-border/70">
                            <h3 className="text-lg font-bold text-primary-dark mb-2">Entities</h3>
                            <p className="text-swamp-800 leading-relaxed">
                                Represent the data structures used by the other layers.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Metrics Section */}
                <div className="bg-gradient-to-r from-swamp-100/90 to-background-light/90 backdrop-blur rounded-2xl shadow-xl p-8 mb-8 border border-gray-border">
                    <div className="flex items-center gap-3 mb-5">
                        <FaChartLine className="text-2xl text-primary-dark shrink-0" aria-hidden="true" />
                        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-swamp-900">
                            Metrics Calculated by the Tool
                        </h2>
                    </div>

                    <p className="text-base sm:text-lg text-swamp-800 mb-6 leading-relaxed">
                        The application automatically analyzes the uploaded source code and generates various
                        quality metrics that allow evaluating the maintainability of classes. These are:
                    </p>

                    <div className="space-y-5">
                        <div className="bg-white/85 rounded-xl p-6 shadow-sm border border-gray-border/70">
                            <h3 className="text-xl font-bold text-primary-dark mb-2">
                                Cyclomatic Complexity
                            </h3>
                            <p className="text-swamp-800 leading-relaxed">
                                Indicates the number of independent logical paths in a code block.
                                A high value suggests that the class or method has many conditional decisions
                                and could be difficult to understand or maintain.
                            </p>
                        </div>

                        <div className="bg-white/85 rounded-xl p-6 shadow-sm border border-gray-border/70">
                            <h3 className="text-xl font-bold text-primary-dark mb-2">
                                Cohesion (LCOM5)
                            </h3>
                            <p className="text-swamp-800 leading-relaxed">
                                Measures how much the methods of a class collaborate with each other. A value close to 0
                                indicates high cohesion (methods work on the same data), while a value close to 1
                                suggests low cohesion (each method does different things). Cohesion is not applicable to
                                interfaces, enums, annotations, exceptions, or records, which are shown as N/A.
                            </p>
                        </div>

                        <div className="bg-white/85 rounded-xl p-6 shadow-sm border border-gray-border/70">
                            <h3 className="text-xl font-bold text-primary-dark mb-2">
                                Instability (I)
                            </h3>
                            <p className="text-swamp-800 leading-relaxed">
                                Instability reflects how dependent a component is on others. The closer to 1,
                                the higher the risk that external changes will affect its functioning.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Visual Legend Section */}
                <div className="bg-gradient-to-r from-swamp-100/90 to-background-light/90 backdrop-blur rounded-2xl shadow-xl p-8 mb-8 border border-gray-border">
                    <div className="flex items-center gap-3 mb-5">
                        <FaEye className="text-2xl text-primary-dark shrink-0" aria-hidden="true" />
                        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-swamp-900">
                            Legend and Visual Representation of Metrics
                        </h2>
                    </div>

                    <p className="text-base sm:text-lg text-swamp-800 mb-6 leading-relaxed">
                        To facilitate visual interpretation of results, the application uses different
                        graphical effects. The four main ones are explained below:
                    </p>

                    <div className="space-y-6">
                        {/* Color Section */}
                        <div className="bg-white/85 rounded-xl p-6 shadow-sm border border-gray-border/70">
                            <h3 className="text-xl font-bold text-primary-dark mb-3">
                                Color: Cyclomatic Complexity
                            </h3>
                            <p className="text-swamp-800 mb-4 leading-relaxed">
                                Each class or component is shown with a background color representing its method
                                with the highest complexity level (pure interface signatures without bodies have CC = 0):
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                <div className="bg-green-50 border border-green-300 rounded-lg p-4 text-center">
                                    <div className="w-10 h-6 bg-green-400 border border-green-500 rounded mx-auto mb-2" aria-hidden="true" />
                                    <div className="font-bold text-green-800">Green</div>
                                    <div className="text-sm text-green-700">Low (0 to 10)</div>
                                </div>
                                <div className="bg-yellow-50 border border-yellow-300 rounded-lg p-4 text-center">
                                    <div className="w-10 h-6 bg-yellow-400 border border-yellow-500 rounded mx-auto mb-2" aria-hidden="true" />
                                    <div className="font-bold text-yellow-800">Yellow</div>
                                    <div className="text-sm text-yellow-700">Medium (11 to 20)</div>
                                </div>
                                <div className="bg-orange-50 border border-orange-300 rounded-lg p-4 text-center">
                                    <div className="w-10 h-6 bg-orange-400 border border-orange-500 rounded mx-auto mb-2" aria-hidden="true" />
                                    <div className="font-bold text-orange-800">Orange</div>
                                    <div className="text-sm text-orange-700">High (21 to 40)</div>
                                </div>
                                <div className="bg-red-50 border border-red-300 rounded-lg p-4 text-center">
                                    <div className="w-10 h-6 bg-red-500 border border-red-600 rounded mx-auto mb-2" aria-hidden="true" />
                                    <div className="font-bold text-red-800">Red</div>
                                    <div className="text-sm text-red-700">Very High (41+)</div>
                                </div>
                            </div>
                        </div>

                        {/* Shape Section */}
                        <div className="bg-white/70 rounded-xl p-6 shadow-lg">
                            <h3 className="text-2xl font-bold text-bright-turquoise-600 mb-4">
                                Shape: Cohesion (LCOM5)
                            </h3>
                            <p className="text-gray-dark mb-4 leading-relaxed">
                                The level of visual deformation in the boxes indicates the LCOM5 value (types without
                                applicable cohesion, such as interfaces, enums, annotations, exceptions, and records,
                                keep a regular undistorted box):
                            </p>
                            <div className="space-y-3">
                                <div className="flex items-center gap-4">
                                    <div className="w-16 h-8 bg-primary rounded border-2 border-primary-dark"></div>
                                    <p className="text-gray-dark">
                                        <span className="font-bold">Well-defined rectangular shape:</span> high cohesion (LCOM5 close to 0) or N/A
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="w-16 h-8 bg-primary rounded border-2 border-primary-dark transform skew-x-12 skew-y-3"></div>
                                    <p className="text-gray-dark">
                                        <span className="font-bold">Distorted or irregular shape:</span> low cohesion (LCOM5 close to 1)
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Pattern Section */}
                        <div className="bg-white/70 rounded-xl p-6 shadow-lg">
                            <h3 className="text-2xl font-bold text-bright-turquoise-600 mb-4">
                                Pattern: Java Type
                            </h3>
                            <p className="text-gray-dark mb-4 leading-relaxed">
                                Surface patterns distinguish Java declaration types on every box while preserving complexity and selection colors:
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="flex items-center gap-4">
                                    <div className="w-16 h-8 shrink-0 bg-[#2ec4b6] rounded border-2 border-primary-dark"></div>
                                    <p className="text-gray-dark">
                                        <span className="font-bold">Solid:</span> concrete Java classes
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div
                                        className="w-16 h-8 shrink-0 rounded border-2 border-swamp-900"
                                        style={{
                                            backgroundImage:
                                                "repeating-linear-gradient(-45deg, #2ec4b6 0px, #2ec4b6 6px, #0b3d3a 6px, #0b3d3a 12px)",
                                        }}
                                    ></div>
                                    <p className="text-gray-dark">
                                        <span className="font-bold">Diagonal stripes:</span> interfaces (contracts)
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div
                                        className="w-16 h-8 shrink-0 rounded border-2 border-swamp-900"
                                        style={{
                                            backgroundColor: "#2ec4b6",
                                            backgroundImage: "radial-gradient(#0b3d3a 2.5px, transparent 2.5px)",
                                            backgroundSize: "10px 10px",
                                        }}
                                    ></div>
                                    <p className="text-gray-dark">
                                        <span className="font-bold">Dotted:</span> abstract classes
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div
                                        className="w-16 h-8 shrink-0 rounded border-2 border-swamp-900 flex items-center justify-center"
                                        style={{
                                            backgroundColor: "#2ec4b6",
                                            boxShadow: "inset 0 0 0 4px #0b3d3a",
                                        }}
                                    >
                                        <div className="w-7 h-3 border-2 border-[#0b3d3a]"></div>
                                    </div>
                                    <p className="text-gray-dark">
                                        <span className="font-bold">Framed / beveled:</span> records (immutable data)
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div
                                        className="w-16 h-8 shrink-0 rounded border-2 border-swamp-900"
                                        style={{
                                            backgroundImage:
                                                "repeating-linear-gradient(0deg, #2ec4b6 0px, #2ec4b6 4px, #0b3d3a 4px, #0b3d3a 8px)",
                                        }}
                                    ></div>
                                    <p className="text-gray-dark">
                                        <span className="font-bold">Horizontal bands:</span> enums (constant lists)
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <svg
                                        viewBox="0 0 64 32"
                                        className="w-16 h-8 shrink-0 rounded border-2 border-swamp-900"
                                        aria-hidden="true"
                                    >
                                        <rect width="64" height="32" fill="#2ec4b6" />
                                        <path
                                            d="M0 10 L32 3 L64 10 M0 20 L32 13 L64 20 M0 30 L32 23 L64 30"
                                            fill="none"
                                            stroke="#0b3d3a"
                                            strokeWidth="3.8"
                                        />
                                    </svg>
                                    <p className="text-gray-dark">
                                        <span className="font-bold">Chevron:</span> exceptions (error types)
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div
                                        className="w-16 h-8 shrink-0 rounded border-2 border-swamp-900 flex items-center justify-center text-base font-extrabold"
                                        style={{
                                            backgroundColor: "#2ec4b6",
                                            color: "#0b3d3a",
                                            boxShadow: "inset 0 0 0 2px #0b3d3a",
                                        }}
                                    >
                                        @
                                    </div>
                                    <p className="text-gray-dark">
                                        <span className="font-bold">@ symbol:</span> annotations (@interface)
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Vibration Section */}
                        <div className="bg-white/85 rounded-xl p-6 shadow-sm border border-gray-border/70">
                            <h3 className="text-xl font-bold text-primary-dark mb-3">
                                Vibration: Instability (I)
                            </h3>
                            <p className="text-swamp-800 mb-4 leading-relaxed">
                                Classes or "boxes" will vibrate with variable intensity depending on instability:
                            </p>
                            <div className="space-y-3">
                                <div className="flex items-center gap-4">
                                    <div className="w-6 h-6 bg-primary rounded-full shrink-0" aria-hidden="true" />
                                    <p className="text-swamp-800">
                                        <span className="font-bold text-swamp-900">I = 0:</span> the entity is completely stable; it doesn't depend on others, but others depend on it.
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div
                                        className="w-6 h-6 bg-primary rounded-full shrink-0 motion-reduce:!animate-none"
                                        style={{
                                            animation: 'vibrate 0.6s infinite'
                                        }}
                                        aria-hidden="true"
                                    />
                                    <p className="text-swamp-800">
                                        <span className="font-bold text-swamp-900">0 &lt; I &lt; 1:</span> indicates an intermediate degree of structural stability.
                                    </p>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div
                                        className="w-6 h-6 bg-primary rounded-full shrink-0 motion-reduce:!animate-none"
                                        style={{
                                            animation: 'vibrate 0.2s infinite'
                                        }}
                                        aria-hidden="true"
                                    />
                                    <p className="text-swamp-800">
                                        <span className="font-bold text-swamp-900">I = 1:</span> the entity is completely unstable; it depends on many others, but none depend on it.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Action Button */}
                <div className="text-center">
                    <button
                        type="button"
                        onClick={() => setCurrentPage(IS_DEMO_MODE ? 'dashboard' : 'load')}
                        className="bg-gradient-to-r from-primary to-bright-turquoise-400 text-white font-bold py-4 px-8 rounded-xl shadow-lg cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-2xl active:translate-y-0 text-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                        {IS_DEMO_MODE ? 'Explore Sample Dashboard' : 'Start Analyzing My Project'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default Instructions;
