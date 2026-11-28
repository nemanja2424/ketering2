'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { FaBullhorn } from 'react-icons/fa';
import styles from './CustomerAnnouncements.module.css';

const seenInMemory = new Set();

export default function CustomerAnnouncements() {
  const pathname = usePathname();
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');

  // Remount only when crossing between public pages and admin, not on public navigation.
  return isAdmin ? null : <PublicAnnouncements />;
}

function PublicAnnouncements() {
  const [announcements, setAnnouncements] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/obavestenja', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (controller.signal.aborted) return;
        const unseen = data.filter((notice) => {
          const key = `in-ketering:obavestenje:${notice.id}:${notice.revision}`;
          if (seenInMemory.has(key)) return false;
          try {
            if (localStorage.getItem(key)) return false;
          } catch { /* Keep navigation deduplication when storage is unavailable. */ }
          return true;
        });
        setAnnouncements(unseen);
      } catch { /* Public pages remain usable if announcements cannot load. */ }
    }
    load();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!announcements.length) return undefined;
    const nextExpiry = Math.min(...announcements.map((notice) => new Date(notice.expiresAt).getTime()));
    const timeout = window.setTimeout(() => {
      setAnnouncements((current) => current.filter((notice) => new Date(notice.expiresAt).getTime() > Date.now()));
    }, Math.min(Math.max(nextExpiry - Date.now(), 0), 2_147_483_647));
    return () => window.clearTimeout(timeout);
  }, [announcements]);

  return announcements.length ? (
    <AnnouncementDialog announcements={announcements} onClose={() => setAnnouncements([])} />
  ) : null;
}

function AnnouncementDialog({ announcements, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    announcements.forEach((notice) => {
      const key = `in-ketering:obavestenje:${notice.id}:${notice.revision}`;
      seenInMemory.add(key);
      try { localStorage.setItem(key, '1'); } catch { /* Memory fallback is already recorded. */ }
    });
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [announcements]);

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="customer-announcement-title" onCancel={onClose}>
      <div className={styles.heading}>
        <FaBullhorn aria-hidden="true" />
        <h2 id="customer-announcement-title">Obaveštenje</h2>
      </div>
      {announcements.map((notice) => <p key={notice.id} className={styles.message}>{notice.message}</p>)}
      <button type="button" className={styles.closeButton} onClick={onClose}>U redu</button>
    </dialog>
  );
}
