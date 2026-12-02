import React from "react";
import {
  FiArrowRight,
  FiArrowUpRight,
  FiBookOpen,
  FiBox,
  FiCheck,
  FiFileText,
  FiGithub,
  FiMinus,
} from "react-icons/fi";
import { useNavigation } from "../../context/NavigationContext";
import { IS_DEMO_MODE, REPO_URL, THESIS_INFO } from "../../config/demo";

const SECTION_INDEX = [
  { id: "overview", num: "01", label: "Overview" },
  { id: "metaphor", num: "02", label: "3D Metaphor" },
  { id: "capabilities", num: "03", label: "Capabilities" },
  { id: "architecture", num: "04", label: "Architecture" },
  { id: "validation", num: "05", label: "Validation" },
  { id: "roadmap", num: "06", label: "Roadmap" },
] as const;

const CC_SCALE = [
  { range: "≤ 10", label: "Low", color: "bg-emerald-500", text: "text-emerald-800" },
  { range: "11–20", label: "Moderate", color: "bg-amber-400", text: "text-amber-800" },
  { range: "21–40", label: "Complex", color: "bg-orange-500", text: "text-orange-800" },
  { range: "> 40", label: "Critical", color: "bg-rose-500", text: "text-rose-800" },
] as const;

type SupportLevel = "full" | "partial" | "none";

interface ComparisonRow {
  tool: string;
  highlight?: boolean;
  javaAnalysis: SupportLevel;
  interactiveDashboards: SupportLevel;
  structural3D: SupportLevel;
  zeroCost: SupportLevel;
}

const COMPARISON_ROWS: ComparisonRow[] = [
  {
    tool: "ArchEv",
    highlight: true,
    javaAnalysis: "full",
    interactiveDashboards: "full",
    structural3D: "full",
    zeroCost: "full",
  },
  {
    tool: "SonarQube",
    javaAnalysis: "full",
    interactiveDashboards: "full",
    structural3D: "none",
    zeroCost: "partial",
  },
  {
    tool: "JArchitect",
    javaAnalysis: "full",
    interactiveDashboards: "full",
    structural3D: "none",
    zeroCost: "none",
  },
  {
    tool: "ArchUnit",
    javaAnalysis: "full",
    interactiveDashboards: "none",
    structural3D: "none",
    zeroCost: "full",
  },
  {
    tool: "CodeCity",
    javaAnalysis: "partial",
    interactiveDashboards: "partial",
    structural3D: "full",
    zeroCost: "full",
  },
];

function SupportCell({ level, highlight }: { level: SupportLevel; highlight?: boolean }) {
  if (level === "full") {
    return (
      <span
        className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${
          highlight ? "text-primary-dark" : "text-emerald-700"
        }`}
      >
        <FiCheck className="w-3.5 h-3.5" aria-hidden={true} />
        Yes
      </span>
    );
  }
  if (level === "partial") {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs text-amber-700">
        Partial
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs text-swamp-400">
      <FiMinus className="w-3.5 h-3.5" aria-hidden={true} />
      No
    </span>
  );
}

const About: React.FC = () => {
  const { setCurrentPage } = useNavigation();

  return (
    <div className="relative w-full min-h-full flex-1 flex flex-col">
      <div className="w-full max-w-5xl mx-auto py-8 sm:py-12 px-5 sm:px-8 space-y-12">
        {/* Sticky-style Hairline Anchor Index */}
        <nav
          aria-label="About page sections"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-4 border-b border-swamp-200/90"
        >
          {SECTION_INDEX.map(({ id, num, label }) => (
            <a
              key={id}
              href={`#about-${id}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-swamp-700 hover:text-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 rounded"
            >
              <span className="font-mono text-[11px] text-primary-dark">{num}</span>
              <span>{label}</span>
            </a>
          ))}
        </nav>

        {/* 01 / OVERVIEW — Hero & Academic Origin */}
        <section id="about-overview" className="space-y-8 scroll-mt-6">
          <header className="flex flex-col sm:flex-row items-start sm:items-center gap-7 sm:gap-9 pb-8 border-b border-swamp-200/90">
            <div className="relative shrink-0 p-3">
              <span aria-hidden="true" className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-bright-turquoise-500" />
              <span aria-hidden="true" className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-bright-turquoise-500" />
              <span aria-hidden="true" className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-bright-turquoise-500" />
              <span aria-hidden="true" className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-bright-turquoise-500" />
              <div className="rounded-2xl bg-white/90 backdrop-blur-sm p-3 shadow-lg shadow-swamp-900/5 border border-bright-turquoise-200/80">
                <img
                  src={`${import.meta.env.BASE_URL}archev-icon.svg`}
                  alt="ArchEv"
                  width={96}
                  height={96}
                  className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-sm"
                />
              </div>
            </div>

            <div className="flex-1 space-y-4">
              <div className="space-y-1.5">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-dark">
                  01 // Overview &amp; Academic Origin
                </div>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-swamp-950 leading-tight">
                  ArchEv — Architecture Evaluator
                </h1>
                <p className="text-sm sm:text-base font-medium text-swamp-800 max-w-2xl leading-relaxed">
                  Automated maintainability evaluation in layered &amp; hexagonal architectures for
                  Java Spring Boot applications.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage("dashboard")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-swamp-950 text-white text-sm font-semibold shadow-xs hover:bg-primary-dark transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 focus-visible:ring-offset-2"
                >
                  <FiBox className="w-4 h-4 text-bright-turquoise-300" aria-hidden={true} />
                  {IS_DEMO_MODE ? "Open 3D Live Demo" : "Open 3D Dashboard"}
                </button>
                <a
                  href={THESIS_INFO.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/90 text-swamp-950 text-sm font-semibold border border-swamp-200/90 hover:border-bright-turquoise-400 hover:bg-bright-turquoise-50/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                >
                  <FiFileText className="w-4 h-4 text-primary-dark" aria-hidden={true} />
                  Read Thesis ({THESIS_INFO.language})
                  <FiArrowUpRight className="w-3.5 h-3.5 text-swamp-500" aria-hidden={true} />
                </a>
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/80 text-swamp-800 text-sm font-semibold border border-swamp-200/80 hover:text-swamp-950 hover:border-swamp-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
                >
                  <FiGithub className="w-4 h-4 text-primary-dark" aria-hidden={true} />
                  GitHub
                  <FiArrowUpRight className="w-3.5 h-3.5 text-swamp-500" aria-hidden={true} />
                </a>
              </div>
            </div>
          </header>

          {/* Problem & Value Proposition */}
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-swamp-200/80 rounded-xl bg-white/80 backdrop-blur-md border border-swamp-200/80 shadow-xs">
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-dark">
                The Problem
              </div>
              <p className="text-sm text-swamp-800 leading-relaxed">
                Manual architectural audits are slow, expensive, and difficult to interpret for
                developers who are not specialists in formal software metrics. Without rapid
                structural feedback, layered Spring Boot codebases accumulate hidden coupling,
                low cohesion, and boundary drift.
              </p>
            </div>
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-dark">
                Value Proposition
              </div>
              <p className="text-sm text-swamp-800 leading-relaxed">
                ArchEv turns static Java AST analysis into an interactive 3D spatial experience
                accessible directly in the browser—no IDE plugins or local setup required—and also
                ships as a standalone desktop app for offline repository inspection.
              </p>
            </div>
          </div>

          {/* Academic Metadata Strip */}
          <div className="rounded-xl bg-white/80 backdrop-blur-md border border-swamp-200/80 shadow-xs px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-swamp-100">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-primary-dark">
                Academic Publication // University Thesis
              </span>
              <a
                href={THESIS_INFO.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-primary-dark hover:text-swamp-950 hover:underline"
              >
                Digital Library Record
                <FiArrowUpRight className="w-3.5 h-3.5" aria-hidden={true} />
              </a>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <dt className="font-mono uppercase tracking-wider text-swamp-500">Document</dt>
                <dd className="mt-0.5 font-semibold text-swamp-950">{THESIS_INFO.degree}</dd>
              </div>
              <div>
                <dt className="font-mono uppercase tracking-wider text-swamp-500">Institution</dt>
                <dd className="mt-0.5 font-semibold text-swamp-950">
                  {THESIS_INFO.university} · {THESIS_INFO.faculty}
                </dd>
              </div>
              <div>
                <dt className="font-mono uppercase tracking-wider text-swamp-500">Author(s)</dt>
                <dd className="mt-0.5 font-semibold text-swamp-950">{THESIS_INFO.authors}</dd>
              </div>
              <div>
                <dt className="font-mono uppercase tracking-wider text-swamp-500">Year &amp; Language</dt>
                <dd className="mt-0.5 font-mono font-semibold text-swamp-950 tabular-nums">
                  {THESIS_INFO.year} · {THESIS_INFO.language}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* 02 / 3D METAPHOR */}
        <section id="about-metaphor" className="space-y-5 scroll-mt-6">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-swamp-200/90">
            <div className="space-y-1">
              <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-dark">
                02 // Visual Encoding Blueprint
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-swamp-950">
                The 3D Visual Metaphor
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setCurrentPage("instructions")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-dark hover:text-swamp-950 transition-colors cursor-pointer"
            >
              <FiBookOpen className="w-3.5 h-3.5" aria-hidden={true} />
              Full visual legend in Guide
              <FiArrowRight className="w-3.5 h-3.5" aria-hidden={true} />
            </button>
          </div>

          <div className="rounded-xl bg-white/85 backdrop-blur-md border border-swamp-200/80 shadow-xs overflow-hidden">
            {/* Blueprint SVG Schematic */}
            <div className="p-5 sm:p-6 border-b border-swamp-100 bg-swamp-50/40">
              <svg
                viewBox="0 0 760 170"
                role="img"
                aria-label="Schematic of ArchEv 3D visual encodings: layers, complexity color, cohesion deformation, instability vibration, and dependency tracing"
                className="w-full h-auto"
              >
                <defs>
                  <pattern id="about-bp-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(23,132,138,0.08)" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect width="760" height="170" rx="8" fill="#f3fefc" />
                <rect width="760" height="170" rx="8" fill="url(#about-bp-grid)" />

                {/* 1. Layers stack */}
                <g transform="translate(22, 24)">
                  <text x="0" y="10" fill="#17848a" fontSize="9" fontFamily="monospace" fontWeight="700">01 LAYERS</text>
                  <rect x="0" y="22" width="110" height="14" rx="3" fill="#ffffff" stroke="#17848a" strokeWidth="1.2" />
                  <text x="8" y="32" fill="#051c1f" fontSize="8" fontFamily="monospace">Controllers</text>
                  <rect x="0" y="42" width="110" height="14" rx="3" fill="#ffffff" stroke="#17848a" strokeWidth="1.2" />
                  <text x="8" y="52" fill="#051c1f" fontSize="8" fontFamily="monospace">Services</text>
                  <rect x="0" y="62" width="110" height="14" rx="3" fill="#ffffff" stroke="#17848a" strokeWidth="1.2" />
                  <text x="8" y="72" fill="#051c1f" fontSize="8" fontFamily="monospace">Repositories</text>
                  <rect x="0" y="82" width="110" height="14" rx="3" fill="#ffffff" stroke="#17848a" strokeWidth="1.2" />
                  <text x="8" y="92" fill="#051c1f" fontSize="8" fontFamily="monospace">Entities / Docs</text>
                  <rect x="0" y="102" width="110" height="14" rx="3" fill="#ffffff" stroke="#a0efeb" strokeWidth="1.2" strokeDasharray="3 2" />
                  <text x="8" y="112" fill="#17474a" fontSize="8" fontFamily="monospace">Tests &amp; Other</text>
                </g>

                {/* 2. Color = CC */}
                <g transform="translate(166, 24)">
                  <text x="0" y="10" fill="#17848a" fontSize="9" fontFamily="monospace" fontWeight="700">02 COLOR = CC</text>
                  <rect x="0" y="34" width="24" height="24" rx="4" fill="#10b981" />
                  <text x="4" y="74" fill="#051c1f" fontSize="8" fontFamily="monospace">≤10</text>
                  <rect x="30" y="34" width="24" height="24" rx="4" fill="#fbbf24" />
                  <text x="30" y="74" fill="#051c1f" fontSize="8" fontFamily="monospace">11-20</text>
                  <rect x="60" y="34" width="24" height="24" rx="4" fill="#f97316" />
                  <text x="60" y="74" fill="#051c1f" fontSize="8" fontFamily="monospace">21-40</text>
                  <rect x="90" y="34" width="24" height="24" rx="4" fill="#f43f5e" />
                  <text x="94" y="74" fill="#051c1f" fontSize="8" fontFamily="monospace">&gt;40</text>
                  <text x="0" y="102" fill="#17474a" fontSize="8" fontFamily="monospace">McCabe Cyclomatic</text>
                </g>

                {/* 3. Shape = LCOM5 */}
                <g transform="translate(316, 24)">
                  <text x="0" y="10" fill="#17848a" fontSize="9" fontFamily="monospace" fontWeight="700">03 SHAPE = LCOM5</text>
                  <rect x="6" y="34" width="34" height="34" rx="3" fill="#051c1f" fillOpacity="0.08" stroke="#051c1f" strokeWidth="1.5" />
                  <text x="4" y="84" fill="#051c1f" fontSize="8" fontFamily="monospace">Cohesive</text>
                  <polygon points="74,32 106,39 99,70 66,64" fill="#06deba" fillOpacity="0.18" stroke="#17848a" strokeWidth="1.5" />
                  <text x="64" y="84" fill="#17474a" fontSize="8" fontFamily="monospace">Distorted</text>
                  <text x="0" y="102" fill="#17474a" fontSize="8" fontFamily="monospace">Lack of Cohesion</text>
                </g>

                {/* 4. Vibration = Instability */}
                <g transform="translate(466, 24)">
                  <text x="0" y="10" fill="#17848a" fontSize="9" fontFamily="monospace" fontWeight="700">04 MOTION = I</text>
                  <rect x="34" y="34" width="34" height="34" rx="3" fill="#ffffff" stroke="#051c1f" strokeWidth="1.5" />
                  <path d="M 24 40 Q 18 51 24 62" fill="none" stroke="#06deba" strokeWidth="1.8" />
                  <path d="M 16 36 Q 8 51 16 66" fill="none" stroke="#06deba" strokeWidth="1.2" strokeDasharray="2 2" />
                  <path d="M 78 40 Q 84 51 78 62" fill="none" stroke="#06deba" strokeWidth="1.8" />
                  <path d="M 86 36 Q 94 51 86 66" fill="none" stroke="#06deba" strokeWidth="1.2" strokeDasharray="2 2" />
                  <text x="4" y="86" fill="#051c1f" fontSize="8" fontFamily="monospace">I = Ce / (Ca + Ce)</text>
                  <text x="4" y="102" fill="#17474a" fontSize="8" fontFamily="monospace">Structural fragility</text>
                </g>

                {/* 5. Dependencies */}
                <g transform="translate(612, 24)">
                  <text x="0" y="10" fill="#17848a" fontSize="9" fontFamily="monospace" fontWeight="700">05 DEPENDENCIES</text>
                  <rect x="44" y="42" width="26" height="26" rx="4" fill="#051c1f" />
                  <rect x="4" y="24" width="18" height="18" rx="3" fill="#fbbf24" />
                  <rect x="92" y="66" width="18" height="18" rx="3" fill="#10b981" />
                  <line x1="22" y1="36" x2="44" y2="50" stroke="#d97706" strokeWidth="1.8" />
                  <line x1="70" y1="58" x2="92" y2="72" stroke="#059669" strokeWidth="1.8" />
                  <text x="0" y="96" fill="#059669" fontSize="8" fontFamily="monospace">Green: Outgoing</text>
                  <text x="0" y="108" fill="#b45309" fontSize="8" fontFamily="monospace">Amber: Incoming</text>
                </g>
              </svg>
            </div>

            {/* 5 Metaphor Details */}
            <div className="divide-y divide-swamp-100">
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-swamp-100">
                <div className="p-5 sm:p-6 space-y-1.5">
                  <div className="font-mono text-[11px] font-semibold text-primary-dark">
                    SPATIAL ORGANIZATION
                  </div>
                  <h3 className="text-sm font-bold text-swamp-950">
                    Horizontal Layers &amp; 4 Interactive 3D Views
                  </h3>
                  <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                    Classes are grouped by responsibility (Controllers, Services, Repositories,
                    Entities &amp; Documents, Test Classes, Other Classes). Beyond the original
                    layered stack, ArchEv now supports <strong>Flow</strong>,{" "}
                    <strong>Code City</strong>, and <strong>Concentric (Hexagonal)</strong> views.
                  </p>
                </div>
                <div className="p-5 sm:p-6 space-y-2">
                  <div className="font-mono text-[11px] font-semibold text-primary-dark">
                    COMPLEXITY ENCODING
                  </div>
                  <h3 className="text-sm font-bold text-swamp-950">
                    Cube Color (Cyclomatic Complexity)
                  </h3>
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {CC_SCALE.map((item) => (
                      <span
                        key={item.range}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-swamp-50 border border-swamp-200/70 text-xs"
                      >
                        <span className={`w-2.5 h-2.5 rounded-xs ${item.color}`} aria-hidden={true} />
                        <span className="font-mono font-semibold text-swamp-950 tabular-nums">
                          {item.range}
                        </span>
                        <span className={item.text}>{item.label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-swamp-100">
                <div className="p-5 sm:p-6 space-y-1.5">
                  <div className="font-mono text-[11px] font-semibold text-primary-dark">
                    COHESION (LCOM5)
                  </div>
                  <h3 className="text-sm font-bold text-swamp-950">Geometric Deformation</h3>
                  <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                    Regular, crisp cubes indicate high cohesion; progressively distorted geometry
                    exposes classes with fragmented responsibilities.
                  </p>
                </div>
                <div className="p-5 sm:p-6 space-y-1.5">
                  <div className="font-mono text-[11px] font-semibold text-primary-dark">
                    INSTABILITY (I)
                  </div>
                  <h3 className="text-sm font-bold text-swamp-950">Animated Vibration</h3>
                  <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                    Subtle vibration reflects structural fragility computed from afferent (
                    <span className="font-mono">Ca</span>) and efferent (
                    <span className="font-mono">Ce</span>) coupling:{" "}
                    <span className="font-mono font-semibold text-swamp-950">
                      I = Ce / (Ca + Ce)
                    </span>
                    .
                  </p>
                </div>
                <div className="p-5 sm:p-6 space-y-1.5">
                  <div className="font-mono text-[11px] font-semibold text-primary-dark">
                    DEPENDENCY TRACING
                  </div>
                  <h3 className="text-sm font-bold text-swamp-950">Directed Call Highlighting</h3>
                  <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                    Selecting any class illuminates direct outgoing dependencies in{" "}
                    <span className="font-semibold text-emerald-700">green</span> and incoming
                    dependents in <span className="font-semibold text-amber-700">amber</span>.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 03 / CAPABILITIES */}
        <section id="about-capabilities" className="space-y-5 scroll-mt-6">
          <div className="space-y-1 pb-3 border-b border-swamp-200/90">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-dark">
              03 // End-to-End Workflow
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-swamp-950">
              Key Capabilities &amp; Use Cases
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-swamp-200/80 rounded-xl bg-white/85 backdrop-blur-md border border-swamp-200/80 shadow-xs">
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-[11px] font-semibold text-primary-dark">
                01 / FLEXIBLE INGESTION
              </div>
              <h3 className="text-sm font-bold text-swamp-950">
                Archive Upload, GitHub URL &amp; Local
              </h3>
              <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                Analyze projects by uploading compressed <span className="font-mono">.zip</span> /{" "}
                <span className="font-mono">.tar</span> archives, cloning public GitHub repositories
                automatically, or inspecting local folders in the Desktop runtime.
              </p>
            </div>
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-[11px] font-semibold text-primary-dark">
                02 / QUANTITATIVE INSPECTOR
              </div>
              <h3 className="text-sm font-bold text-swamp-950">
                Per-Class Technical Telemetry
              </h3>
              <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                Clicking any cube opens a detailed technical drawer with Lines of Code (LOC),
                method &amp; attribute counts, max McCabe CC, coupling (<span className="font-mono">Ca</span>,{" "}
                <span className="font-mono">Ce</span>), instability (<span className="font-mono">I</span>),
                and <span className="font-mono">LCOM1–5</span>.
              </p>
            </div>
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-[11px] font-semibold text-primary-dark">
                03 / ARCHITECTURAL AUDIT
              </div>
              <h3 className="text-sm font-bold text-swamp-950">
                Inconsistency &amp; Boundary Detection
              </h3>
              <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                Surfaces classes that break layered or hexagonal boundaries, bypass expected tiers,
                or lack standard Spring stereotype annotations.
              </p>
            </div>
          </div>
        </section>

        {/* 04 / ARCHITECTURE & TECH STACK */}
        <section id="about-architecture" className="space-y-5 scroll-mt-6">
          <div className="space-y-1 pb-3 border-b border-swamp-200/90">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-dark">
              04 // Modular System Design
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-swamp-950">
              System Architecture &amp; Tech Stack
            </h2>
          </div>

          <div className="rounded-xl bg-white/85 backdrop-blur-md border border-swamp-200/80 shadow-xs overflow-hidden">
            {/* Stateless Backend Pipeline SVG */}
            <div className="p-5 sm:p-6 border-b border-swamp-100 bg-swamp-50/40">
              <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-dark mb-3">
                Stateless Analysis Pipeline
              </div>
              <svg
                viewBox="0 0 760 100"
                role="img"
                aria-label="ArchEv stateless pipeline: Orchestrator to Scanner to Parser AST to Processor to 3D Client"
                className="w-full h-auto"
              >
                <rect width="760" height="100" rx="8" fill="#f3fefc" />
                {[
                  { x: 14, num: "01", title: "Orchestrator", sub: "REST / Ingest / Zip-Safe" },
                  { x: 164, num: "02", title: "Scanner", sub: "Maven POM / Gradle / .java" },
                  { x: 314, num: "03", title: "Parser", sub: "JavaParser AST Visitors" },
                  { x: 464, num: "04", title: "Processor", sub: "LOC · CC · Ca/Ce · LCOM1-5" },
                  { x: 614, num: "05", title: "3D Client", sub: "R3F WebGL + Inspector" },
                ].map((node, idx) => (
                  <g key={node.title} transform={`translate(${node.x}, 18)`}>
                    <rect
                      width="132"
                      height="64"
                      rx="6"
                      fill={idx === 4 ? "#051c1f" : "#ffffff"}
                      stroke={idx === 4 ? "#06deba" : "#17848a"}
                      strokeWidth="1.25"
                    />
                    <text
                      x="10"
                      y="18"
                      fill={idx === 4 ? "#06deba" : "#17848a"}
                      fontSize="8.5"
                      fontFamily="monospace"
                      fontWeight="700"
                    >
                      {node.num}
                    </text>
                    <text
                      x="10"
                      y="36"
                      fill={idx === 4 ? "#ffffff" : "#051c1f"}
                      fontSize="11"
                      fontFamily="sans-serif"
                      fontWeight="700"
                    >
                      {node.title}
                    </text>
                    <text
                      x="10"
                      y="52"
                      fill={idx === 4 ? "#b4f9ed" : "#17474a"}
                      fontSize="8"
                      fontFamily="monospace"
                    >
                      {node.sub}
                    </text>
                    {idx < 4 && (
                      <line
                        x1="132"
                        y1="32"
                        x2="150"
                        y2="32"
                        stroke="#06deba"
                        strokeWidth="2"
                      />
                    )}
                  </g>
                ))}
              </svg>
            </div>

            {/* 3-Column Tech Stack */}
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-swamp-100">
              <div className="p-5 sm:p-6 space-y-2">
                <div className="font-mono text-[11px] font-semibold text-primary-dark">FRONTEND</div>
                <ul className="space-y-1 text-xs sm:text-sm text-swamp-800">
                  <li>React 19, TypeScript &amp; Vite</li>
                  <li>Tailwind CSS v4 (Blueprint UI)</li>
                  <li>Three.js, <span className="font-mono text-xs">@react-three/fiber</span> &amp; <span className="font-mono text-xs">drei</span></li>
                  <li>IndexedDB local project persistence</li>
                </ul>
              </div>
              <div className="p-5 sm:p-6 space-y-2">
                <div className="font-mono text-[11px] font-semibold text-primary-dark">BACKEND</div>
                <ul className="space-y-1 text-xs sm:text-sm text-swamp-800">
                  <li>Java 21 &amp; Spring Boot 3.4 REST API</li>
                  <li>JavaParser for full Java AST traversal</li>
                  <li>Apache Commons Compress (hardened archive extraction)</li>
                  <li>RFC 7807 <span className="font-mono text-xs">ProblemDetail</span> error diagnostics</li>
                </ul>
              </div>
              <div className="p-5 sm:p-6 space-y-2">
                <div className="font-mono text-[11px] font-semibold text-primary-dark">
                  INFRASTRUCTURE &amp; DELIVERY
                </div>
                <ul className="space-y-1 text-xs sm:text-sm text-swamp-800">
                  <li>Docker containers behind an Nginx reverse proxy</li>
                  <li>Tauri v2 standalone Desktop app (embedded backend)</li>
                  <li>Static Live Demo deployed on GitHub Pages</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 05 / VALIDATION & MARKET COMPARISON */}
        <section id="about-validation" className="space-y-6 scroll-mt-6">
          <div className="space-y-1 pb-3 border-b border-swamp-200/90">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-dark">
              05 // Empirical Validation &amp; Benchmarks
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-swamp-950">
              Quality Metrics &amp; Tool Comparison
            </h2>
          </div>

          {/* Unified Horizontal Telemetry Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-swamp-200/80 rounded-xl bg-white/85 backdrop-blur-md border border-swamp-200/80 shadow-xs">
            <div className="p-5 sm:p-6 space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-primary-dark">
                Usability (SUS)
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-extrabold text-swamp-950 tabular-nums">
                90.31 <span className="text-sm font-semibold text-swamp-500">/ 100</span>
              </div>
              <p className="text-xs text-swamp-700">
                System Usability Scale average evaluated with real users.
              </p>
            </div>
            <div className="p-5 sm:p-6 space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-primary-dark">
                SonarQube Quality
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-extrabold text-swamp-950 tabular-nums">
                0.1% <span className="text-sm font-semibold text-emerald-700">· Grade A</span>
              </div>
              <p className="text-xs text-swamp-700">
                Technical debt ratio with Grade A maintainability rating.
              </p>
            </div>
            <div className="p-5 sm:p-6 space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-primary-dark">
                Automated Coverage
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-extrabold text-swamp-950 tabular-nums">
                &gt;87.5% <span className="text-sm font-semibold text-swamp-500">/ 91%</span>
              </div>
              <p className="text-xs text-swamp-700">
                SonarQube (&gt;87.5%) &amp; IntelliJ IDEA (91%) via JUnit 5 &amp; Mockito.
              </p>
            </div>
          </div>

          {/* Market Comparison Table */}
          <div className="rounded-xl bg-white/85 backdrop-blur-md border border-swamp-200/80 shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-swamp-200/80 bg-swamp-50/60 font-mono text-[11px] uppercase tracking-wider text-swamp-600">
                  <th className="py-3 px-4 font-semibold">Tool</th>
                  <th className="py-3 px-4 font-semibold">Java Analysis</th>
                  <th className="py-3 px-4 font-semibold">Interactive Dashboards</th>
                  <th className="py-3 px-4 font-semibold">3D Structural View</th>
                  <th className="py-3 px-4 font-semibold">Zero Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-swamp-100">
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.tool}
                    className={
                      row.highlight
                        ? "bg-bright-turquoise-50/50 font-semibold text-swamp-950"
                        : "text-swamp-800"
                    }
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        {row.highlight && (
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-full bg-bright-turquoise-500"
                          />
                        )}
                        {row.tool}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <SupportCell level={row.javaAnalysis} highlight={row.highlight} />
                    </td>
                    <td className="py-3 px-4">
                      <SupportCell level={row.interactiveDashboards} highlight={row.highlight} />
                    </td>
                    <td className="py-3 px-4">
                      <SupportCell level={row.structural3D} highlight={row.highlight} />
                    </td>
                    <td className="py-3 px-4">
                      <SupportCell level={row.zeroCost} highlight={row.highlight} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 06 / ROADMAP */}
        <section id="about-roadmap" className="space-y-5 scroll-mt-6 pb-4">
          <div className="space-y-1 pb-3 border-b border-swamp-200/90">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-dark">
              06 // Future Work
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-swamp-950">
              Thesis Roadmap
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-swamp-200/80 rounded-xl bg-white/85 backdrop-blur-md border border-swamp-200/80 shadow-xs">
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-[11px] font-semibold text-primary-dark">
                NEXT / 01
              </div>
              <h3 className="text-sm font-bold text-swamp-950">
                Distributed Microservices Support
              </h3>
              <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                Extend static analysis beyond monolithic repositories to map inter-service
                contracts, API boundaries, and distributed dependency graphs.
              </p>
            </div>
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-[11px] font-semibold text-primary-dark">
                NEXT / 02
              </div>
              <h3 className="text-sm font-bold text-swamp-950">
                Jira &amp; Trello Integration
              </h3>
              <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                Connect detected architectural smells and complexity hotspots to issue trackers to
                generate actionable refactoring tickets automatically.
              </p>
            </div>
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-[11px] font-semibold text-primary-dark">
                NEXT / 03
              </div>
              <h3 className="text-sm font-bold text-swamp-950">
                Async &amp; Parallel Processing
              </h3>
              <p className="text-xs sm:text-sm text-swamp-700 leading-relaxed">
                Introduce asynchronous job queues and parallel AST processing to improve throughput
                on very large codebases and high-concurrency workloads.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default About;
