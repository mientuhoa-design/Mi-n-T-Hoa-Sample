/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AdminPanel } from './components/AdminPanel.tsx';
import { BotanicalLightBackdrop } from './components/BotanicalMotifs.tsx';
import { EditorialGalleryPage } from './components/EditorialGalleryPage.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { HomePage } from './components/HomePage.tsx';
import { NotFoundPage } from './components/NotFoundPage.tsx';
import { PortalPage } from './components/PortalPage.tsx';
import { SampleDetailPage } from './components/SampleDetailPage.tsx';
import { auth, testConnection } from './lib/firebase.ts';
import {
  checkIsAdminUser,
  fetchCategories,
  fetchPublishedSamples,
} from './lib/sampleRepository.ts';
import {
  getSamplePath,
  type SampleCategory,
  type SampleDocument,
} from './types.ts';

function ScrollToTopAndLegacyRedirect({ samples }: { samples: SampleDocument[] }) {
  const location = useLocation();
  const navigate = useNavigate();

  // Scroll to top on real route changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  // Preserve compatibility with legacy hash routes (#admin, #sample/<slug>)
  useEffect(() => {
    const hash = location.hash;
    if (!hash) return;
    if (hash === '#admin' || hash.startsWith('#admin/')) {
      navigate('/admin', { replace: true });
      return;
    }
    if (hash.startsWith('#sample/')) {
      const target = decodeURIComponent(hash.slice('#sample/'.length));
      const matched =
        samples.find((s) => s.slug === target || s.id === target) ?? null;
      if (matched) {
        navigate(getSamplePath(matched), { replace: true });
      }
    }
  }, [location.hash, samples, navigate]);

  return null;
}

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const isAdminRoute = location.pathname.startsWith('/admin');

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // Public data state (strictly published Firestore records; zero local seed fallback)
  const [samples, setSamples] = useState<SampleDocument[]>([]);
  const [categories, setCategories] = useState<SampleCategory[]>([]);
  const [loadingSamples, setLoadingSamples] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const allowed = await checkIsAdminUser(
            currentUser.uid,
            currentUser.email,
            currentUser.emailVerified,
          );
          setIsAdmin(allowed);
        } catch {
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadPublicData = useCallback(async () => {
    setLoadingSamples(true);
    setLoadError(false);
    try {
      const [published, cats] = await Promise.all([
        fetchPublishedSamples(),
        fetchCategories(),
      ]);
      setCategories(cats);
      setSamples(published);
    } catch (error) {
      console.error('Failed to load published samples:', error);
      setSamples([]);
      setLoadError(true);
    } finally {
      setLoadingSamples(false);
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  return (
    <div className="min-h-screen relative text-[#30342B] flex flex-col">
      <BotanicalLightBackdrop />
      <ScrollToTopAndLegacyRedirect samples={samples} />
      <Header isAdminSignedIn={Boolean(user && isAdmin)} />

      <div className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                samples={samples}
                loading={loadingSamples}
                error={loadError}
                onRetry={loadPublicData}
              />
            }
          />
          <Route
            path="/ielts-writing"
            element={
              <PortalPage
                domain="ielts"
                samples={samples}
                categories={categories}
                loading={loadingSamples}
                error={loadError}
                onRetry={loadPublicData}
              />
            }
          />
          <Route
            path="/ielts-writing/samples"
            element={
              <EditorialGalleryPage
                domain="ielts"
                samples={samples}
                categories={categories}
                loading={loadingSamples}
                error={loadError}
                onRetry={loadPublicData}
              />
            }
          />
          <Route
            path="/ielts-writing/samples/:slug"
            element={
              <SampleDetailPage
                domain="ielts"
                samples={samples}
                loading={loadingSamples}
                error={loadError}
                onRetry={loadPublicData}
              />
            }
          />
          <Route
            path="/ngu-van"
            element={
              <PortalPage
                domain="ngu-van"
                samples={samples}
                categories={categories}
                loading={loadingSamples}
                error={loadError}
                onRetry={loadPublicData}
              />
            }
          />
          <Route
            path="/ngu-van/samples"
            element={
              <EditorialGalleryPage
                domain="ngu-van"
                samples={samples}
                categories={categories}
                loading={loadingSamples}
                error={loadError}
                onRetry={loadPublicData}
              />
            }
          />
          <Route
            path="/ngu-van/samples/:slug"
            element={
              <SampleDetailPage
                domain="ngu-van"
                samples={samples}
                loading={loadingSamples}
                error={loadError}
                onRetry={loadPublicData}
              />
            }
          />
          <Route
            path="/admin"
            element={
              <AdminPanel
                user={user}
                authReady={authReady}
                isAdmin={isAdmin}
                onExitToPublic={() => navigate('/')}
                onPublicDataChanged={loadPublicData}
              />
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>

      {!isAdminRoute && <Footer />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
