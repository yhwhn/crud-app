import React, { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import { api } from '../../api';

import Header from './Header';
import Table from './Table';
import Add from './Add';
import Edit from './Edit';

const Dashboard = ({ onLogout }) => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    api('/employees').then(data => setEmployees(data.employees)).catch(error => {
      if (error.status === 401) onLogout();
      else Swal.fire({ icon: 'error', title: 'Unable to load employees', text: error.message });
    }).finally(() => setLoading(false));
  }, [onLogout]);

  const handleEdit = id => {
    const employee = employees.find(employee => employee.id === id);

    setSelectedEmployee(employee);
    setIsEditing(true);
  };

  const handleDelete = async id => {
    const result = await Swal.fire({
      icon: 'warning',
      title: 'Are you sure?',
      text: "You won't be able to revert this!",
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'No, cancel!',
    });
    if (!result.isConfirmed) return;
    try {
      await api(`/employees/${id}`, { method: 'DELETE', body: '{}' });
      setEmployees(current => current.filter(employee => employee.id !== id));
      Swal.fire({ icon: 'success', title: 'Deleted!', showConfirmButton: false, timer: 1500 });
    } catch (error) {
      if (error.status === 401) onLogout();
      else Swal.fire({ icon: 'error', title: 'Delete failed', text: error.message });
    }
  };

  if (loading) return <p className="container">Loading employees...</p>;
  return (
    <div className="container">
      {!isAdding && !isEditing && (
        <>
          <Header
            setIsAdding={setIsAdding}
            onLogout={onLogout}
          />
          <Table
            employees={employees}
            handleEdit={handleEdit}
            handleDelete={handleDelete}
          />
        </>
      )}
      {isAdding && (
        <Add
          setEmployees={setEmployees}
          setIsAdding={setIsAdding}
          onUnauthorized={onLogout}
        />
      )}
      {isEditing && (
        <Edit
          selectedEmployee={selectedEmployee}
          setEmployees={setEmployees}
          setIsEditing={setIsEditing}
          onUnauthorized={onLogout}
        />
      )}
    </div>
  );
};

export default Dashboard;
