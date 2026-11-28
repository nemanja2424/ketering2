'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { FaPen, FaSignOutAlt, FaTrash } from 'react-icons/fa';
import { AdminOrderNotifications, useAdminOrders } from '@/components/AdminOrders';
import styles from '../page.module.css';
import noticeStyles from './page.module.css';

const EMPTY_FORM = { message: '', startsOn: '', endsOn: '' };
const STATUS_LABELS = { active: 'Aktivno', scheduled: 'Zakazano', expired: 'Isteklo' };

function formatDate(value) {
  const [year, month, day] = value.split('-');
  return `${day}.${month}.${year}.`;
}

export default function ObavestenjaAdminPage() {
  const { checkingSession, isLoggedIn, handleLogout } = useAdminOrders();
  const [notices, setNotices] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadNotices = useCallback(async (signal) => {
    const response = await fetch('/api/obavestenja?admin=1', { cache: 'no-store', signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Učitavanje nije uspelo.');
    if (!signal?.aborted) setNotices(data);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return undefined;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      loadNotices(controller.signal)
        .catch((err) => { if (!controller.signal.aborted) setError(err.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 0);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [isLoggedIn, loadNotices]);

  const saveNotice = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/obavestenja', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, id: editingId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Čuvanje nije uspelo.');
      setNotices((current) => [data, ...current.filter((notice) => notice.id !== data.id)]);
      setForm(EMPTY_FORM);
      setEditingId(null);
      setSuccess('Obaveštenje je sačuvano. Prikazuje se posetiocima u izabranom periodu.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteNotice = async (notice) => {
    if (!window.confirm('Obrisati ovo obaveštenje?')) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/obavestenja', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: notice.id }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Brisanje nije uspelo.');
      }
      setNotices((current) => current.filter((item) => item.id !== notice.id));
      if (editingId === notice.id) {
        setEditingId(null);
        setForm(EMPTY_FORM);
      }
      setSuccess('Obaveštenje je obrisano.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (checkingSession || !isLoggedIn) {
    return (
      <main className={styles.loginContainer}>
        <div className={styles.loginBox}>
          <h1>Obaveštenja</h1>
          {checkingSession ? <p>Učitavanje admin panela...</p> : (
            <>
              <p className={noticeStyles.loginText}>Prijavite se za upravljanje obaveštenjima.</p>
              <Link href="/admin" className={styles.loginButton}>Prijava</Link>
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className={styles.dashboard}>
      <header className={styles.header}>
        <div><span>Admin</span><h1>Obaveštenja</h1></div>
        <div className={styles.headerActions}>
          <Link href="/admin" className={styles.refreshButton}>Narudžbine</Link>
          <Link href="/admin/pretplate" className={styles.refreshButton}>Pretplate</Link>
          <button type="button" onClick={handleLogout} className={styles.logoutButton}>
            <FaSignOutAlt aria-hidden="true" /> Odjava
          </button>
        </div>
      </header>
      <AdminOrderNotifications />

      <section className={noticeStyles.card} aria-labelledby="notice-form-title">
        <h2 id="notice-form-title">{editingId ? 'Izmeni obaveštenje' : 'Novo obaveštenje za posetioce'}</h2>
        <p className={noticeStyles.help}>
          Poruka se prikazuje jednom u istom pregledaču, pri ulasku na bilo koju javnu stranicu.
          Izmenjena poruka prikazuje se ponovo. Oba datuma su uključena, po vremenu u Srbiji.
        </p>
        <form onSubmit={saveNotice} className={noticeStyles.form}>
          <label>
            Poruka za posetioce
            <textarea required maxLength={3000} rows={5} value={form.message} disabled={saving}
              onChange={(event) => setForm({ ...form, message: event.target.value })}
              placeholder="Napišite važno obaveštenje za posetioce..." />
          </label>
          <div className={noticeStyles.dates}>
            <label>Od datuma
              <input type="date" required value={form.startsOn} disabled={saving}
                onChange={(event) => setForm({ ...form, startsOn: event.target.value })} />
            </label>
            <label>Do datuma
              <input type="date" required min={form.startsOn || undefined} value={form.endsOn} disabled={saving}
                onChange={(event) => setForm({ ...form, endsOn: event.target.value })} />
            </label>
          </div>
          <div className={noticeStyles.actions}>
            <button type="submit" disabled={saving || loading} className={styles.refreshButton}>
              {saving ? 'Čuvanje...' : 'Sačuvaj obaveštenje'}
            </button>
            {editingId && <button type="button" disabled={saving} className={styles.refreshButton}
              onClick={() => { setEditingId(null); setForm(EMPTY_FORM); }}>Otkaži izmenu</button>}
          </div>
        </form>
        <div role="status" aria-live="polite">
          {error && <p className={styles.error}>{error}</p>}
          {success && <p className={noticeStyles.success}>{success}</p>}
        </div>
      </section>

      <section className={noticeStyles.card} aria-labelledby="notice-list-title">
        <h2 id="notice-list-title">Sačuvana obaveštenja</h2>
        {loading ? <p>Učitavanje...</p> : notices.length === 0 ? <p>Nema sačuvanih obaveštenja.</p> : (
          <ul className={noticeStyles.list}>
            {notices.map((notice) => (
              <li key={notice.id}>
                <div className={noticeStyles.meta}>
                  <strong>{STATUS_LABELS[notice.status]}</strong>
                  <span>{formatDate(notice.startsOn)} – {formatDate(notice.endsOn)}</span>
                </div>
                <p className={noticeStyles.message}>{notice.message}</p>
                <div className={noticeStyles.actions}>
                  <button type="button" disabled={saving} className={styles.refreshButton} onClick={() => {
                    setEditingId(notice.id);
                    setForm({ message: notice.message, startsOn: notice.startsOn, endsOn: notice.endsOn });
                    setSuccess('');
                    setError('');
                    document.getElementById('notice-form-title')?.scrollIntoView({ block: 'start' });
                  }}><FaPen aria-hidden="true" /> Izmeni</button>
                  <button type="button" disabled={saving} className={styles.logoutButton}
                    onClick={() => deleteNotice(notice)}><FaTrash aria-hidden="true" /> Obriši</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
