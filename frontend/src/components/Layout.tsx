import { NavigationProvider, useNavigation } from '../context/NavigationContext'
import { AnalysisProvider } from '../context/AnalysisContext'
import Sidebar from './Sidebar'
import MainContent from './MainContent'
import GlobalAnalysisBanner from './GlobalAnalysisBanner'

const BLUEPRINT_GRID_STYLE = {
    backgroundImage:
        'linear-gradient(to right, rgba(23, 132, 138, 0.065) 1px, transparent 1px), linear-gradient(to bottom, rgba(23, 132, 138, 0.065) 1px, transparent 1px)',
    backgroundSize: '32px 32px',
} as const

function AppShell() {
    const { currentPage } = useNavigation()
    const isDashboard = currentPage === 'dashboard'

    return (
        <div className="h-screen flex overflow-hidden bg-[radial-gradient(ellipse_at_top_right,_rgba(118,243,223,0.24)_0%,_rgba(243,254,252,0.95)_45%,_rgba(241,252,251,0.98)_100%)]">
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
        <NavigationProvider>
            <AnalysisProvider>
                <AppShell />
            </AnalysisProvider>
        </NavigationProvider>
    )
}
