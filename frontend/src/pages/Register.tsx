import { useNavigate, Link } from 'react-router-dom';
import { Form, Input, Button, App } from 'antd';
import { UserOutlined, LockOutlined, MailOutlined } from '@ant-design/icons';
import { useAuthStore } from '../store/authStore';
import type { RegisterRequest } from '../types';

export default function Register() {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const register = useAuthStore((s) => s.register);
  const loading = useAuthStore((s) => s.loading);

  const onFinish = async (values: RegisterRequest) => {
    try {
      await register(values);
      message.success('注册成功');
      navigate('/documents');
    } catch (error: unknown) {
      const err = error as { response?: { data?: { detail?: string } } };
      message.error(err.response?.data?.detail || '注册失败，请稍后重试');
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
          创建账号
        </h1>
        <p style={{ margin: '8px 0 0', color: '#9ca3af', fontSize: 14 }}>
          注册一个新的知识管理系统账号
        </p>
      </div>

      <Form<RegisterRequest>
        name="register"
        onFinish={onFinish}
        autoComplete="off"
        size="large"
      >
        <Form.Item
          name="username"
          rules={[
            { required: true, message: '请输入用户名' },
            { min: 3, message: '用户名至少 3 个字符' },
          ]}
        >
          <Input prefix={<UserOutlined />} placeholder="用户名" />
        </Form.Item>

        <Form.Item
          name="email"
          rules={[
            { required: true, message: '请输入邮箱' },
            { type: 'email', message: '请输入有效的邮箱地址' },
          ]}
        >
          <Input prefix={<MailOutlined />} placeholder="邮箱" />
        </Form.Item>

        <Form.Item
          name="password"
          rules={[
            { required: true, message: '请输入密码' },
            { min: 6, message: '密码至少 6 个字符' },
          ]}
        >
          <Input.Password prefix={<LockOutlined />} placeholder="密码" />
        </Form.Item>

        <Form.Item
          name="confirm"
          dependencies={['password']}
          rules={[
            { required: true, message: '请确认密码' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('password') === value) {
                  return Promise.resolve();
                }
                return Promise.reject(new Error('两次输入的密码不一致'));
              },
            }),
          ]}
        >
          <Input.Password prefix={<LockOutlined />} placeholder="确认密码" />
        </Form.Item>

        <Form.Item style={{ marginBottom: 16 }}>
          <Button
            type="primary"
            htmlType="submit"
            loading={loading}
            block
            style={{ borderRadius: 8, height: 44 }}
          >
            注册
          </Button>
        </Form.Item>
      </Form>

      <div style={{ textAlign: 'center', color: '#6b7280', fontSize: 14 }}>
        已有账号？
        <Link to="/login" style={{ color: '#3b82f6', marginLeft: 4 }}>
          立即登录
        </Link>
      </div>
    </div>
  );
}
