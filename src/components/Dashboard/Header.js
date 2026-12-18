import React from 'react';

import Logout from '../Logout';

const Header = ({ setIsAdding, onLogout }) => {
  return (
    <header>
      <h1>Employee Management Software</h1>
      <div style={{ marginTop: '30px', marginBottom: '18px' }}>
        <button onClick={() => setIsAdding(true)}>Add Employee</button>
        <Logout onLogout={onLogout} />
      </div>
    </header>
  );
};

export default Header;
