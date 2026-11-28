'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { FaVolumeMute, FaVolumeUp } from 'react-icons/fa';
import styles from './AdminOrders.module.css';

const AdminOrdersContext = createContext(null);
const POLL_INTERVAL_MS = 40_000;
const NOTIFICATION_SOUND_URL = '/sounds/nova-porudzbina.wav';

function playOrderSound(context, buffer, loop = false) {
  if (context.state !== 'running' || !buffer) {
    throw new Error('Audio nije aktivan');
  }

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = loop;
  source.connect(context.destination);
  source.onended = () => source.disconnect();
  source.start();
  return source;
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
  const [pendingOrderCount, setPendingOrderCount] = useState(0);
  const notificationPending = useRef(false);
  const seenIds = useRef(null);
  const audioContext = useRef(null);
  const audioBuffer = useRef(null);
  const soundSource = useRef(null);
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
        notificationPending.current = true;
        setPendingOrderCount((count) => count + newOrders.length);
        if (soundActive.current && !soundSource.current?.loop) {
          try {
            soundSource.current?.stop();
            soundSource.current = playOrderSound(audioContext.current, audioBuffer.current, true);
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
    soundSource.current = null;
    if (context && context.state !== 'closed') {
      context.close().catch(() => {});
    }
  }, []);

  const toggleSound = async () => {
    setSoundError('');
    if (soundActive.current) {
      soundActive.current = false;
      soundSource.current?.stop();
      soundSource.current = null;
      setSoundEnabled(false);
      return;
    }

    setEnablingSound(true);
    let context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!audioContext.current || audioContext.current.state === 'closed') {
        audioContext.current = new AudioContext();
      }
      context = audioContext.current;
      await context.resume();
      if (!audioBuffer.current) {
        const response = await fetch(NOTIFICATION_SOUND_URL);
        if (!response.ok) {
          throw new Error('Zvučni fajl nije dostupan');
        }
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        if (audioContext.current !== context) {
          return;
        }
        audioBuffer.current = buffer;
      }
      if (audioContext.current !== context) {
        return;
      }
      soundSource.current = playOrderSound(context, audioBuffer.current, notificationPending.current);
      soundActive.current = true;
      setSoundEnabled(true);
    } catch {
      if (context && audioContext.current !== context) {
        return;
      }
      setSoundError('Zvuk nije moguće uključiti. Proverite zvučni fajl i podešavanja zvuka u pregledaču, pa pokušajte ponovo.');
    } finally {
      setEnablingSound(false);
    }
  };

  const handleLoginSuccess = () => {
    sessionStorage.setItem('adminLoggedIn', 'true');
    setIsLoggedIn(true);
  };

  const acceptNotification = () => {
    soundSource.current?.stop();
    soundSource.current = null;
    notificationPending.current = false;
    setPendingOrderCount(0);
  };

  const handleLogout = () => {
    sessionStorage.removeItem('adminLoggedIn');
    pendingRequest.current?.abort();
    pendingRequest.current = null;
    seenIds.current = null;
    soundActive.current = false;
    const context = audioContext.current;
    audioContext.current = null;
    soundSource.current = null;
    if (context && context.state !== 'closed') {
      context.close().catch(() => {});
    }
    setIsLoggedIn(false);
    setNarudzbine([]);
    setLoadingData(false);
    setSoundEnabled(false);
    setSoundError('');
    setFetchError('');
    notificationPending.current = false;
    setPendingOrderCount(0);
  };

  return (
    <AdminOrdersContext.Provider value={{
      checkingSession, isLoggedIn, narudzbine, loadingData, fetchNarudzbine,
      handleLoginSuccess, handleLogout, soundEnabled, enablingSound, toggleSound,
      soundError, fetchError,
    }}>
      {children}
      {isLoggedIn && pendingOrderCount > 0 && (
        <AdminOrderAlert
          count={pendingOrderCount}
          onAccept={acceptNotification}
          soundEnabled={soundEnabled}
          soundError={soundError}
        />
      )}
    </AdminOrdersContext.Provider>
  );
}

export function useAdminOrders() {
  return useContext(AdminOrdersContext);
}

function AdminOrderAlert({ count, onAccept, soundEnabled, soundError }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();

    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="admin-order-alert-title"
      aria-describedby="admin-order-alert-description"
      onCancel={(event) => event.preventDefault()}
    >
      <span className={styles.dialogLabel}>Novo obaveštenje</span>
      <h2 id="admin-order-alert-title">
        {count === 1 ? 'Stigla je nova porudžbina!' : 'Stigle su nove porudžbine!'}
      </h2>
      <p id="admin-order-alert-description" aria-live="polite" aria-atomic="true">
        {count === 1 ? 'Imate 1 novu porudžbinu.' : `Broj novih porudžbina: ${count}.`}
        {' '}
        {soundEnabled
          ? 'Prihvatite porudžbinu.'
          : 'Kliknite „Prihvati” da zatvorite obaveštenje.'}
      </p>
      {soundError && <p className={styles.error}>{soundError}</p>}
      <button type="button" className={styles.acceptButton} onClick={onAccept}>
        Prihvati
      </button>
    </dialog>
  );
}

export function AdminOrderNotifications() {
  const {
    soundEnabled, enablingSound, toggleSound, soundError, fetchError,
  } = useAdminOrders();
  const soundButtonLabel = enablingSound
    ? 'Uključivanje zvuka...'
    : soundEnabled ? 'Isključi zvuk' : 'Uključi zvuk';

  return (
    <section className={styles.panel} aria-label="Obaveštenja o novim porudžbinama">
      <div className={styles.controls}>
        <div>
          <strong>Zvučna obaveštenja: {soundEnabled ? 'uključena' : 'isključena'}</strong>
          <p>Admin panel mora da ostane otvoren zbog obaveštenja.</p>
        </div>
        <button
          type="button"
          onClick={toggleSound}
          disabled={enablingSound}
          aria-pressed={soundEnabled}
          aria-busy={enablingSound}
          aria-label={soundButtonLabel}
          title={soundButtonLabel}
        >
          {soundEnabled ? <FaVolumeUp aria-hidden="true" /> : <FaVolumeMute aria-hidden="true" />}
        </button>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        {soundError && <p className={styles.error}>{soundError}</p>}
        {fetchError && <p className={styles.error}>{fetchError}</p>}
      </div>
    </section>
  );
}
