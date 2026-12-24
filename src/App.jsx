import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { SyncProvider } from './context/SyncContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import KatalogPublik from './pages/KatalogPublik';
import RuangAset from './pages/RuangAset';
import PermintaanLab from './pages/PermintaanLab';
import ScanBarang from './pages/ScanBarang';
import RiwayatTransaksi from './pages/RiwayatTransaksi';
import LoginAdmin from './pages/LoginAdmin';

function AdminRoute({ children }) {
  const { isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center text-sm text-slate-400">
        Memeriksa sesi Admin / Host...
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/login-admin" state={{ from: location.pathname }} replace />;
  }

  return children;
}

export default function App() {
  return (
    <SyncProvider>
      <AuthProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<KatalogPublik />} />
              <Route path="/permintaan-lab" element={<PermintaanLab />} />
              <Route path="/scan" element={<ScanBarang />} />
              <Route path="/login-admin" element={<LoginAdmin />} />
              <Route
                path="/ruang-aset"
                element={
                  <AdminRoute>
                    <RuangAset />
                  </AdminRoute>
                }
              />
              <Route
                path="/riwayat"
                element={
                  <AdminRoute>
                    <RiwayatTransaksi />
                  </AdminRoute>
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
