import React, { useState } from 'react';
import Swal from 'sweetalert2';
import { api } from '../../api';

const Login = ({ onLogin }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async e => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      onLogin(data.user);
    } catch (error) {
      Swal.fire({ icon: 'error', title: 'Sign in failed', text: error.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="small-container">
      <form onSubmit={handleLogin}>
        <h1>Admin Login</h1>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          name="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
        />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          name="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
        />
        <input style={{ marginTop: '12px' }} type="submit" value={submitting ? 'Signing in...' : 'Login'} disabled={submitting} />
      </form>
    </div>
  );
};

export default Login;
