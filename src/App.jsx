import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { I18nProvider } from './i18n';
import { SyncProvider } from './context/SyncContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import PortalLoginCard from './components/PortalLoginCard';
import KatalogPublik from './pages/KatalogPublik';
import PermintaanLab from './pages/PermintaanLab';
import ScanBarang from './pages/ScanBarang';

function LandingLoginScreen() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 flex items-center justify-center p-4">
      <PortalLoginCard
        portal="auto"
        showPublicCatalogLink={true}
        onSuccess={() => navigate('/katalog')}
      />
    </div>
  );
}

function HomeGate() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-sm text-slate-400">
        Memuat RuangAset...
      </div>
    );
  }
  if (!isAuthenticated) {
    return <LandingLoginScreen />;
  }
  return (
    <Layout>
      <KatalogPublik />
    </Layout>
  );
}

function ProtectedUserLayout({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-sm text-slate-400">
        Memeriksa sesi login...
      </div>
    );
  }
  if (!isAuthenticated) {
    return <LandingLoginScreen />;
  }
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <I18nProvider>
      <SyncProvider>
        <AuthProvider portal="user">
          <BrowserRouter>
            <Routes>
              {/* Halaman Awal: langsung Login Terpadu (Owner / Admin / User Biasa) */}
              <Route path="/" element={<HomeGate />} />
              <Route path="/login" element={<LandingLoginScreen />} />

              {/* Katalog Publik opsional yang bisa dilihat tanpa login */}
              <Route
                path="/katalog-publik"
                element={
                  <Layout>
                    <KatalogPublik />
                  </Layout>
                }
              />

              {/* Halaman khusus User Biasa setelah login */}
              <Route
                path="/katalog"
                element={
                  <ProtectedUserLayout>
                    <KatalogPublik />
                  </ProtectedUserLayout>
                }
              />
              <Route
                path="/permintaan-lab"
                element={
                  <ProtectedUserLayout>
                    <PermintaanLab />
                  </ProtectedUserLayout>
                }
              />
              <Route
                path="/scan"
                element={
                  <ProtectedUserLayout>
                    <ScanBarang />
                  </ProtectedUserLayout>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </SyncProvider>
    </I18nProvider>
  );
}
