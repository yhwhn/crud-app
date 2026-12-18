import React, { useState, useEffect } from 'react';
import { api } from '../../api';
import Login from '../Login';
import Dashboard from '../Dashboard';

const App = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/auth/me').then(data => setUser(data.user)).catch(() => setUser(null)).finally(() => setLoading(false));
  }, []);


  if (loading) return <p className="small-container">Loading...</p>;
  return (
    <>
      {user ? (
        <Dashboard onLogout={() => setUser(null)} />
      ) : (
        <Login onLogin={setUser} />
      )}
    </>
  );
};

export default App;
