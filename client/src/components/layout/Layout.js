import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import RealtimeSync from './RealtimeSync';

const Layout = () => {
  return (
    <div className="min-h-screen bg-black-50 dark:bg-black-950 bg-pattern-grid">
      <RealtimeSync />
      <Navbar />
      <div className="flex">
        <Sidebar />
        <main className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout; 