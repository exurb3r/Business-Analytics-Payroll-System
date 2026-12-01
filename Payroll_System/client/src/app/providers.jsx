import { ErrorBoundary } from '../components/common/ErrorBoundary/ErrorBoundary.jsx';
import { ToastProvider } from '../components/ui/Toast/Toast.jsx';
import { AuthProvider } from '../features/auth/context/AuthContext.jsx';

export function AppProviders({ children }) {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>{children}</ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
