import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { ErrorNote, Page } from '../components/ui'
import { AuthProvider, ProtectedRoute } from '../features/auth/AuthProvider'
import { LoginPage } from '../features/auth/LoginPage'
import { HostPage } from '../features/live/host/HostPage'
import { JoinPage } from '../features/live/player/JoinPage'
import { PlayPage } from '../features/live/player/PlayPage'
import { DashboardPage } from '../features/quiz/DashboardPage'
import { PreviewPage } from '../features/quiz/PreviewPage'
import { PrintableQuizPage } from '../features/quiz/PrintableQuizPage'
import { QuizEditorPage } from '../features/quiz/QuizEditorPage'
import { ResultsPage } from '../features/results/ResultsPage'
import { AccessibilityProvider } from '../lib/accessibility'
import { I18nProvider } from '../lib/i18n'
import { configured } from '../lib/supabase'
import { ThemeProvider } from '../lib/theme'
import './index.css'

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
            ? <AuthProvider><RouterProvider router={router} /></AuthProvider>
            : <Page narrow><ErrorNote message="Konfigurasi belum ada. Salin .env.example menjadi .env.local lalu isi URL dan anon key Supabase." /></Page>}
        </I18nProvider>
      </AccessibilityProvider>
    </ThemeProvider>
  </StrictMode>,
)
