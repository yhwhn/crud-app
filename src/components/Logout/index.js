import React from 'react';
import Swal from 'sweetalert2';
import { api } from '../../api';

const Logout = ({ onLogout }) => {
  const handleLogout = async () => {
    const result = await Swal.fire({
      icon: 'question',
      title: 'Logging Out',
      text: 'Are you sure you want to log out?',
      showCancelButton: true,
      confirmButtonText: 'Yes',
    });
    if (!result.isConfirmed) return;
    try {
      await api('/auth/logout', { method: 'POST', body: '{}' });
      onLogout();
    } catch (error) {
      if (error.status === 401) onLogout();
      else Swal.fire({ icon: 'error', title: 'Logout failed', text: error.message });
    }
  };

  return (
    <button
      style={{ marginLeft: '12px' }}
      className="muted-button"
      onClick={handleLogout}
    >
      Logout
    </button>
  );
};

export default Logout;
