import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { ErrorNote, Loading, Page } from '../components/ui'
import { AuthProvider, ProtectedRoute } from '../features/auth/AuthProvider'
import { AccessibilityProvider } from '../lib/accessibility'
import { I18nProvider } from '../lib/i18n'
import { configured } from '../lib/supabase'
import { ThemeProvider } from '../lib/theme'
import './index.css'

const LoginPage = lazy(() => import('../features/auth/LoginPage').then((m) => ({ default: m.LoginPage })))
const JoinPage = lazy(() => import('../features/live/player/JoinPage').then((m) => ({ default: m.JoinPage })))
const PlayPage = lazy(() => import('../features/live/player/PlayPage').then((m) => ({ default: m.PlayPage })))
const DashboardPage = lazy(() => import('../features/quiz/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const QuizEditorPage = lazy(() => import('../features/quiz/QuizEditorPage').then((m) => ({ default: m.QuizEditorPage })))
const PreviewPage = lazy(() => import('../features/quiz/PreviewPage').then((m) => ({ default: m.PreviewPage })))
const PrintableQuizPage = lazy(() => import('../features/quiz/PrintableQuizPage').then((m) => ({ default: m.PrintableQuizPage })))
const HostPage = lazy(() => import('../features/live/host/HostPage').then((m) => ({ default: m.HostPage })))
const ResultsPage = lazy(() => import('../features/results/ResultsPage').then((m) => ({ default: m.ResultsPage })))

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/join', element: <JoinPage /> },
  { path: '/play/:sessionId', element: <PlayPage /> },
  {
    element: <ProtectedRoute />,
    children: [
      { path: '/', element: <DashboardPage /> },
      { path: '/quiz/:quizId', element: <QuizEditorPage /> },
      { path: '/quiz/:quizId/preview', element: <PreviewPage /> },
      { path: '/quiz/:quizId/print', element: <PrintableQuizPage /> },
      { path: '/host/:sessionId', element: <HostPage /> },
      { path: '/results/:sessionId', element: <ResultsPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <AccessibilityProvider>
        <I18nProvider>
          {configured
            ? (
              <AuthProvider>
                <Suspense fallback={<Page narrow><Loading /></Page>}>
                  <RouterProvider router={router} />
                </Suspense>
              </AuthProvider>
            )
            : <Page narrow><ErrorNote message="Konfigurasi belum ada. Salin .env.example menjadi .env.local lalu isi URL dan anon key Supabase." /></Page>}
        </I18nProvider>
      </AccessibilityProvider>
    </ThemeProvider>
  </StrictMode>,
)
