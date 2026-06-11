import { ReactElement } from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ConfigProvider, App as AntApp } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import Login from '../src/pages/Login';
import Register from '../src/pages/Register';

const themeConfig = {
  locale: zhCN,
  theme: { token: { colorPrimary: '#3b82f6', borderRadius: 8 } },
};

const AntWrapper = ({ children }: { children: React.ReactNode }) => (
  <ConfigProvider {...themeConfig}>
    <AntApp>{children}</AntApp>
  </ConfigProvider>
);

/**
 * 带路由和 Ant Design 主题的 render 封装。
 * 所有组件测试都应使用 renderWithProviders 而非 render。
 */
export function renderWithProviders(
  ui: ReactElement,
  options?: Omit<RenderOptions, 'wrapper'> & {
    route?: string;
  }
) {
  const { route = '/', ...rest } = options || {};

  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <AntWrapper>
      <MemoryRouter initialEntries={[route]}>
        {children}
      </MemoryRouter>
    </AntWrapper>
  );

  return render(ui, { wrapper: Wrapper, ...rest });
}

/**
 * 渲染带路由配置的页面（支持 navigate 测试）。
 * 提供完整的路由表，使 navigate 可以真正跳转。
 */
export function renderWithRoutes(
  initialRoute: string = '/login',
) {
  return render(
    <AntWrapper>
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/documents" element={<div data-testid="documents-page">Documents</div>} />
          <Route path="/documents/:id" element={<div data-testid="editor-page">Editor</div>} />
        </Routes>
      </MemoryRouter>
    </AntWrapper>
  );
}

/**
 * 渲染需要 useParams 的组件。
 * 例如 DocumentEditor 需要 /documents/:id 中的 id 参数。
 */
export function renderWithRouteMatch(
  ui: ReactElement,
  options?: {
    path?: string;
    route?: string;
  }
) {
  const { path = '/documents/:id', route = '/documents/doc-1' } = options || {};

  return render(
    <AntWrapper>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
        </Routes>
      </MemoryRouter>
    </AntWrapper>
  );
}

export * from '@testing-library/react';
export { renderWithProviders as render };
