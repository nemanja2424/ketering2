'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import styles from './AdminOrders.module.css';

const AdminOrdersContext = createContext(null);
const POLL_INTERVAL_MS = 40_000;

function playChime(context) {
  if (context.state !== 'running') {
    throw new Error('Audio nije aktivan');
  }

  const startTime = context.currentTime;
  const toneDuration = 0.5;

  for (let index = 0; index < 10; index += 1) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = startTime + index * toneDuration;

    oscillator.frequency.value = index % 2 === 0 ? 660 : 880;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.4, start + 0.02);
    gain.gain.setValueAtTime(0.4, start + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, start + toneDuration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + toneDuration);
  }
}

export function AdminOrdersProvider({ children }) {
  const [checkingSession, setCheckingSession] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [narudzbine, setNarudzbine] = useState([]);
  const [loadingData, setLoadingData] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [enablingSound, setEnablingSound] = useState(false);
  const [soundError, setSoundError] = useState('');
  const [fetchError, setFetchError] = useState('');
  const [notification, setNotification] = useState('');
  const seenIds = useRef(null);
  const audioContext = useRef(null);
  const soundActive = useRef(false);
  const pendingRequest = useRef(null);

  const fetchNarudzbine = useCallback(async () => {
    if (sessionStorage.getItem('adminLoggedIn') !== 'true' || pendingRequest.current) {
      return;
    }

    const controller = new AbortController();
    pendingRequest.current = controller;
    setLoadingData(seenIds.current === null);

    try {
      const response = await fetch('/api/narudzbine', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error('Neuspešna provera narudžbina');
      }
      const data = await response.json();
      if (controller.signal.aborted) {
        return;
      }

      const newOrders = seenIds.current
        ? data.filter((order) => !seenIds.current.has(String(order.id)))
        : [];

      if (seenIds.current === null) {
        seenIds.current = new Set();
      }
      data.forEach((order) => seenIds.current.add(String(order.id)));
      setNarudzbine(data);
      setFetchError('');

      if (newOrders.length > 0) {
        setNotification(
          newOrders.length === 1
            ? 'Stigla je nova porudžbina.'
            : `Stigle su nove porudžbine (${newOrders.length}).`
        );
        if (soundActive.current) {
          try {
            playChime(audioContext.current);
          } catch {
            soundActive.current = false;
            setSoundEnabled(false);
            setSoundError('Zvuk je zaustavljen. Ponovo uključite zvučna obaveštenja.');
          }
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setFetchError('Provera novih porudžbina nije uspela. Ponovni pokušaj za 40 sekundi.');
        console.error('Greška pri učitavanju narudžbina:', error);
      }
    } finally {
      if (pendingRequest.current === controller) {
        pendingRequest.current = null;
        setLoadingData(false);
      }
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setIsLoggedIn(sessionStorage.getItem('adminLoggedIn') === 'true');
      setCheckingSession(false);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      return undefined;
    }

    const timeoutId = window.setTimeout(fetchNarudzbine, 0);
    const intervalId = window.setInterval(fetchNarudzbine, POLL_INTERVAL_MS);
    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
      pendingRequest.current?.abort();
      pendingRequest.current = null;
    };
  }, [fetchNarudzbine, isLoggedIn]);

  useEffect(() => () => {
    soundActive.current = false;
    const context = audioContext.current;
    audioContext.current = null;
    if (context && context.state !== 'closed') {
      context.close().catch(() => {});
    }
  }, []);

  const toggleSound = async () => {
    setSoundError('');
    if (soundActive.current) {
      soundActive.current = false;
      setSoundEnabled(false);
      return;
    }

    setEnablingSound(true);
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!audioContext.current || audioContext.current.state === 'closed') {
        audioContext.current = new AudioContext();
      }
      const context = audioContext.current;
      await context.resume();
      if (audioContext.current !== context) {
        return;
      }
      playChime(context);
      soundActive.current = true;
      setSoundEnabled(true);
    } catch {
      setSoundError('Zvuk nije moguće uključiti. Proverite podešavanja zvuka u pregledaču i pokušajte ponovo.');
    } finally {
      setEnablingSound(false);
    }
  };

  const handleLoginSuccess = () => {
    sessionStorage.setItem('adminLoggedIn', 'true');
    setIsLoggedIn(true);
  };

  const handleLogout = () => {
    sessionStorage.removeItem('adminLoggedIn');
    pendingRequest.current?.abort();
    pendingRequest.current = null;
    seenIds.current = null;
    soundActive.current = false;
    const context = audioContext.current;
    audioContext.current = null;
    if (context && context.state !== 'closed') {
      context.close().catch(() => {});
    }
    setIsLoggedIn(false);
    setNarudzbine([]);
    setLoadingData(false);
    setSoundEnabled(false);
    setSoundError('');
    setFetchError('');
    setNotification('');
  };

  return (
    <AdminOrdersContext.Provider value={{
      checkingSession, isLoggedIn, narudzbine, loadingData, fetchNarudzbine,
      handleLoginSuccess, handleLogout, soundEnabled, enablingSound, toggleSound,
      soundError, fetchError, notification, dismissNotification: () => setNotification(''),
    }}>
      {children}
    </AdminOrdersContext.Provider>
  );
}

export function useAdminOrders() {
  return useContext(AdminOrdersContext);
}

export function AdminOrderNotifications() {
  const {
    soundEnabled, enablingSound, toggleSound, soundError, fetchError,
    notification, dismissNotification,
  } = useAdminOrders();

  return (
    <section className={styles.panel} aria-label="Obaveštenja o novim porudžbinama">
      <div className={styles.controls}>
        <div>
          <strong>Zvučna obaveštenja: {soundEnabled ? 'uključena' : 'isključena'}</strong>
          <p>Provera na svakih 40 sekundi. Admin panel mora da ostane otvoren.</p>
        </div>
        <button type="button" onClick={toggleSound} disabled={enablingSound} aria-pressed={soundEnabled}>
          {enablingSound ? 'Uključivanje...' : soundEnabled ? 'Isključi zvuk' : 'Uključi zvučna obaveštenja'}
        </button>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        {notification && (
          <div className={styles.notification}>
            <strong>{notification}</strong>
            <button type="button" onClick={dismissNotification}>U redu</button>
          </div>
        )}
        {soundError && <p className={styles.error}>{soundError}</p>}
        {fetchError && <p className={styles.error}>{fetchError}</p>}
      </div>
    </section>
  );
}
