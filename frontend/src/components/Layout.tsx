import { NavigationProvider, useNavigation } from '../context/NavigationContext'
import { AnalysisProvider } from '../context/AnalysisContext'
import { ThemeProvider } from '../context/ThemeContext'
import Sidebar from './Sidebar'
import MainContent from './MainContent'
import GlobalAnalysisBanner from './GlobalAnalysisBanner'

const BLUEPRINT_GRID_STYLE = {
    backgroundImage:
        'linear-gradient(to right, var(--blueprint-grid-color) 1px, transparent 1px), linear-gradient(to bottom, var(--blueprint-grid-color) 1px, transparent 1px)',
    backgroundSize: '32px 32px',
} as const

function AppShell() {
    const { currentPage } = useNavigation()
    const isDashboard = currentPage === 'dashboard'

    return (
        <div className="h-screen flex overflow-hidden bg-[radial-gradient(ellipse_at_top_right,_rgba(118,243,223,0.24)_0%,_rgba(243,254,252,0.95)_45%,_rgba(241,252,251,0.98)_100%)] dark:bg-[radial-gradient(ellipse_at_top_right,_rgba(6,222,186,0.12)_0%,_rgba(5,28,31,0.98)_45%,_rgba(4,22,25,1)_100%)] transition-colors duration-200">
            <Sidebar />
            <div
                className={`flex-1 flex flex-col min-w-0 min-h-0 ${
                    isDashboard ? 'overflow-hidden' : 'overflow-y-auto'
                }`}
                style={isDashboard ? undefined : BLUEPRINT_GRID_STYLE}
            >
                <main className="flex-1 flex flex-col items-stretch justify-stretch min-h-0 p-0">
                    <MainContent />
                </main>
            </div>
            <GlobalAnalysisBanner />
        </div>
    )
}

export default function Layout() {
    return (
        <ThemeProvider>
            <NavigationProvider>
                <AnalysisProvider>
                    <AppShell />
                </AnalysisProvider>
            </NavigationProvider>
        </ThemeProvider>
    )
}
