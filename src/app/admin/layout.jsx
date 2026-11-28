import styles from './layout.module.css';
import { AdminOrdersProvider } from '@/components/AdminOrders';

export const metadata = {
  title: 'Admin Panel | Ketering',
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
  description: 'Admin panel za upravljanje narudžbinama',
};

export default function AdminLayout({ children }) {
  return (
    <div className={styles.adminLayout}>
      <AdminOrdersProvider>{children}</AdminOrdersProvider>
    </div>
  );
}
