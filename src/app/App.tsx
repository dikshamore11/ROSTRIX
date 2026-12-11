import { RouterProvider } from 'react-router-dom'
// Applies saved settings (accent, coverage target, shift timings…) before the first render.
import '@/services/settingsService'
import { ToastProvider } from '@/components/ui/ToastProvider'
import { router } from './router'

export default function App() {
  return (
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>
  )
}
