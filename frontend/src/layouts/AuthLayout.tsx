import { Outlet } from 'react-router-dom';

export default function AuthLayout() {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      background: 'var(--color-bg-sidebar)',
    }}>
      <Outlet />
    </div>
  );
}
