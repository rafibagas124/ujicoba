import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SyncProvider } from './context/SyncContext';
import Layout from './components/Layout';
import KatalogPublik from './pages/KatalogPublik';
import RuangAset from './pages/RuangAset';
import PermintaanLab from './pages/PermintaanLab';
import ScanBarang from './pages/ScanBarang';
import RiwayatTransaksi from './pages/RiwayatTransaksi';

export default function App() {
  return (
    <SyncProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<KatalogPublik />} />
            <Route path="/ruang-aset" element={<RuangAset />} />
            <Route path="/permintaan-lab" element={<PermintaanLab />} />
            <Route path="/scan" element={<ScanBarang />} />
            <Route path="/riwayat" element={<RiwayatTransaksi />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </SyncProvider>
  );
}
