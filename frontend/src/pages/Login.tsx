import { useNavigate, Link } from 'react-router-dom';
import { Form, Input, Button, App } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useAuthStore } from '../store/authStore';
import type { LoginRequest } from '../types';

export default function Login() {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const login = useAuthStore((s) => s.login);
  const loading = useAuthStore((s) => s.loading);

  const onFinish = async (values: LoginRequest) => {
    try {
      await login(values);
      message.success('登录成功');
      navigate('/documents');
    } catch (error: unknown) {
      const err = error as { response?: { data?: { detail?: string } } };
      message.error(err.response?.data?.detail || '登录失败，请检查用户名和密码');
    }
  };

  return (
    <div
      style={{
        background: '#fff',
        padding: '40px 32px',
        borderRadius: 12,
        boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
        width: 400,
      }}
    >
      {/* Logo */}
      <div style={{ textAlign: 'center', marginBottom: 32 }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
            color: '#fff',
            fontSize: 24,
            fontWeight: 700,
            marginBottom: 12,
          }}
        >
          K
        </div>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600, color: '#1f2937' }}>
          登录知识管理系统
        </h1>
        <p style={{ margin: '8px 0 0', color: '#9ca3af', fontSize: 14 }}>
          输入您的账号和密码
        </p>
      </div>

      <Form<LoginRequest>
        name="login"
        onFinish={onFinish}
        autoComplete="off"
        size="large"
      >
        <Form.Item
          name="username"
          rules={[{ required: true, message: '请输入用户名' }]}
        >
          <Input prefix={<UserOutlined />} placeholder="用户名" />
        </Form.Item>

        <Form.Item
          name="password"
          rules={[{ required: true, message: '请输入密码' }]}
        >
          <Input.Password prefix={<LockOutlined />} placeholder="密码" />
        </Form.Item>

        <Form.Item style={{ marginBottom: 16 }}>
          <Button
            type="primary"
            htmlType="submit"
            loading={loading}
            block
            style={{ borderRadius: 8, height: 44 }}
          >
            登录
          </Button>
        </Form.Item>
      </Form>

      <div style={{ textAlign: 'center', color: '#6b7280', fontSize: 14 }}>
        还没有账号？
        <Link to="/register" style={{ color: '#3b82f6', marginLeft: 4 }}>
          立即注册
        </Link>
      </div>
    </div>
  );
}
