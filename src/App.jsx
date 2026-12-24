import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { SyncProvider } from './context/SyncContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import PortalLoginCard from './components/PortalLoginCard';
import KatalogPublik from './pages/KatalogPublik';
import PermintaanLab from './pages/PermintaanLab';
import ScanBarang from './pages/ScanBarang';

function UserProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center text-sm text-slate-400">
        Memeriksa sesi User...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="py-6">
        <PortalLoginCard portal="user" />
      </div>
    );
  }

  return children;
}

function UserLoginPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return <Navigate to="/scan" replace />;
  }
  return (
    <div className="py-6">
      <PortalLoginCard portal="user" onSuccess={() => navigate('/scan')} />
    </div>
  );
}

export default function App() {
  return (
    <SyncProvider>
      <AuthProvider portal="user">
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<KatalogPublik />} />
              <Route path="/login" element={<UserLoginPage />} />
              <Route
                path="/permintaan-lab"
                element={
                  <UserProtectedRoute>
                    <PermintaanLab />
                  </UserProtectedRoute>
                }
              />
              <Route
                path="/scan"
                element={
                  <UserProtectedRoute>
                    <ScanBarang />
                  </UserProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AuthProvider>
    </SyncProvider>
  );
}
