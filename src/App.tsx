/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider } from './contexts/AuthContext.tsx';
import { ThemeProvider } from './contexts/ThemeContext.tsx';
import { Layout, NavSection, ToastMessage } from './components/Layout.tsx';
import { WelcomePage } from './components/WelcomePage.tsx';
import { FindTutorsPage } from './components/FindTutorsPage.tsx';
import { TutorProfilePage } from './components/TutorProfilePage.tsx';
import { RequestSessionPage } from './components/RequestSessionPage.tsx';
import { MySessionsPage } from './components/MySessionsPage.tsx';
import { BecomeTutorPage } from './components/BecomeTutorPage.tsx';
import { AdminPage } from './components/AdminPage.tsx';

type RouteState =
  | { view: 'welcome' }
  | { view: 'find'; initialSubject: string }
  | { view: 'tutor'; tutorId: string }
  | { view: 'request'; tutorId: string; slotId?: number }
  | { view: 'sessions' }
  | { view: 'become-tutor' }
  | { view: 'admin' };

function parseLocation(pathname: string, search: string): RouteState {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (cleanPath === '/') {
    return { view: 'welcome' };
  }
  if (cleanPath === '/tutors') {
    return { view: 'find', initialSubject: params.get('subject') || '' };
  }
  if (cleanPath === '/sessions') {
    return { view: 'sessions' };
  }
  if (cleanPath === '/become-a-tutor') {
    return { view: 'become-tutor' };
  }
  if (cleanPath === '/admin') {
    return { view: 'admin' };
  }

  const requestMatch = cleanPath.match(/^\/tutors\/([^/]+)\/request$/);
  if (requestMatch) {
    const slotParam = params.get('slot');
    const parsedSlot = slotParam ? Number(slotParam) : undefined;
    return {
      view: 'request',
      tutorId: decodeURIComponent(requestMatch[1]),
      slotId: parsedSlot && Number.isInteger(parsedSlot) && parsedSlot > 0 ? parsedSlot : undefined,
    };
  }

  const tutorMatch = cleanPath.match(/^\/tutors\/([^/]+)$/);
  if (tutorMatch) {
    return { view: 'tutor', tutorId: decodeURIComponent(tutorMatch[1]) };
  }

  return { view: 'welcome' };
}

function PeerBridgeApp() {
  const [route, setRoute] = useState<RouteState>(() =>
    parseLocation(window.location.pathname, window.location.search)
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const navigate = useCallback((path: string, replace = false) => {
    const targetUrl = new URL(path, window.location.origin);
    const fullPath = `${targetUrl.pathname}${targetUrl.search}`;
    const currentFull = `${window.location.pathname}${window.location.search}`;

    if (fullPath !== currentFull) {
      if (replace) {
        window.history.replaceState(null, '', fullPath);
      } else {
        window.history.pushState(null, '', fullPath);
      }
    }

    setRoute(parseLocation(targetUrl.pathname, targetUrl.search));
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseLocation(window.location.pathname, window.location.search));
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (route.view === 'welcome') {
    return <WelcomePage onNavigate={navigate} />;
  }

  const activeNav: NavSection =
    route.view === 'sessions'
      ? 'sessions'
      : route.view === 'become-tutor'
        ? 'become-tutor'
        : route.view === 'admin'
          ? 'admin'
          : 'find';

  const breadcrumb =
    route.view === 'find'
      ? 'PeerBridge / Find Tutors'
      : route.view === 'tutor'
        ? 'PeerBridge / Find Tutors / Tutor Profile'
        : route.view === 'request'
          ? 'PeerBridge / Find Tutors / Request Session'
          : route.view === 'sessions'
            ? 'PeerBridge / My Sessions'
            : route.view === 'admin'
              ? 'PeerBridge / Admin'
              : 'PeerBridge / Become a Tutor';

  return (
    <Layout
      activeNav={activeNav}
      breadcrumb={breadcrumb}
      onNavigatePath={navigate}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      {route.view === 'find' && (
        <FindTutorsPage
          initialSubject={route.initialSubject}
          onViewProfile={(tutorId) => navigate(`/tutors/${encodeURIComponent(tutorId)}`)}
          onRequestSession={(tutorId, slotId) => {
            const query = slotId ? `?slot=${slotId}` : '';
            navigate(`/tutors/${encodeURIComponent(tutorId)}/request${query}`);
          }}
        />
      )}

      {route.view === 'tutor' && (
        <TutorProfilePage
          tutorId={route.tutorId}
          onBack={() => navigate('/tutors')}
          onRequestSlot={(tutorId, slotId) => {
            const query = slotId ? `?slot=${slotId}` : '';
            navigate(`/tutors/${encodeURIComponent(tutorId)}/request${query}`);
          }}
        />
      )}

      {route.view === 'request' && (
        <RequestSessionPage
          tutorId={route.tutorId}
          initialSlotId={route.slotId}
          onBack={() => navigate(`/tutors/${encodeURIComponent(route.tutorId)}`)}
          onGoToSessions={() => navigate('/sessions')}
          onNotify={notify}
        />
      )}

      {route.view === 'sessions' && (
        <MySessionsPage
          onFindTutors={() => navigate('/tutors')}
          onNotify={notify}
        />
      )}

      {route.view === 'become-tutor' && <BecomeTutorPage onNotify={notify} />}

      {route.view === 'admin' && <AdminPage onGoHome={() => navigate('/')} />}
    </Layout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <PeerBridgeApp />
      </AuthProvider>
    </ThemeProvider>
  );
}
