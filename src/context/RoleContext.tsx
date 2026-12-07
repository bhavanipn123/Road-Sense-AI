'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserRole } from '@/types';

interface RoleContextType {
  role: UserRole;
  setRole: (role: UserRole) => void;
  roleTitle: string;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<UserRole>('admin');

  useEffect(() => {
    const saved = localStorage.getItem('roadsense_user_role') as UserRole;
    if (saved && (saved === 'citizen' || saved === 'admin' || saved === 'operator')) {
      setRoleState(saved);
    }
  }, []);

  const setRole = (newRole: UserRole) => {
    setRoleState(newRole);
    localStorage.setItem('roadsense_user_role', newRole);
  };

  const roleTitle =
    role === 'citizen'
      ? 'Public Reporter / Citizen'
      : role === 'operator'
      ? 'Maintenance Crew / Operator'
      : 'Road Authority Administrator';

  return (
    <RoleContext.Provider value={{ role, setRole, roleTitle }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error('useRole must be used within a RoleProvider');
  }
  return context;
}
