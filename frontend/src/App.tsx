import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { App as AntApp, ConfigProvider, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import AppLayout from './layouts/AppLayout';
import AuthLayout from './layouts/AuthLayout';
import KnowledgeBase from './pages/KnowledgeBase';
import DocumentEditor from './pages/DocumentEditor';
import AIChat from './pages/AIChat';
import Tags from './pages/Tags';
import Favorites from './pages/Favorites';
import Recent from './pages/Recent';
import KnowledgeGraph from './pages/KnowledgeGraph';
import Shared from './pages/Shared';
import Settings from './pages/Settings';
import Login from './pages/Login';
import Register from './pages/Register';
import { useAuthStore } from './store/authStore';
import { useThemeStore } from './store/themeStore';
import './styles/tokens.css';

/** 需要登录才能访问的路由 */
function ProtectedRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

/** 已登录用户访问登录/注册页时重定向 */
function GuestRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (isAuthenticated) {
    return <Navigate to="/documents" replace />;
  }
  return <Outlet />;
}

function App() {
  const loadUser = useAuthStore((s) => s.loadUser);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const effectiveTheme = useThemeStore((s) => s.effective);

  // 启动时若已有 token 但 user 未加载（如刷新页面），重新拉取用户信息，
  // 避免侧边栏头像等依赖 user 的组件长时间显示 fallback。
  useEffect(() => {
    if (isAuthenticated) {
      loadUser();
    }
  }, [isAuthenticated, loadUser]);

  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: effectiveTheme === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: '#3b82f6',
          borderRadius: 8,
          colorLink: '#3b82f6',
        },
      }}
    >
      <AntApp>
        <BrowserRouter>
          <Routes>
            {/* 需要认证的路由 */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<Navigate to="/documents" replace />} />
                <Route path="/documents" element={<KnowledgeBase />} />
                <Route path="/documents/:id" element={<DocumentEditor />} />
                <Route path="/ai" element={<AIChat />} />
                <Route path="/ai/:conversationId" element={<AIChat />} />
                <Route path="/tags" element={<Tags />} />
                <Route path="/tags/:id" element={<Tags />} />
                <Route path="/favorites" element={<Favorites />} />
                <Route path="/recent" element={<Recent />} />
                <Route path="/graph" element={<KnowledgeGraph />} />
                <Route path="/shared" element={<Shared />} />
                <Route path="/settings" element={<Settings />} />
              </Route>
            </Route>

            {/* 游客路由：已登录时重定向 */}
            <Route element={<GuestRoute />}>
              <Route element={<AuthLayout />}>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </AntApp>
    </ConfigProvider>
  );
}

export default App;
