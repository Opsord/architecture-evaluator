import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export type PageType = 'home' | 'load' | 'dashboard' | 'metrics' | 'instructions' | 'about';

interface NavigationContextType {
  currentPage: PageType;
  setCurrentPage: (page: PageType) => void;
  focusedClassId: string | null;
  clearFocusedClassId: () => void;
  openClassInDashboard: (classId: string) => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

export const NavigationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentPage, setCurrentPage] = useState<PageType>('home');
  const [focusedClassId, setFocusedClassId] = useState<string | null>(null);

  const clearFocusedClassId = useCallback(() => {
    setFocusedClassId(null);
  }, []);

  const openClassInDashboard = useCallback((classId: string) => {
    setFocusedClassId(classId);
    setCurrentPage('dashboard');
  }, []);

  const value = useMemo(
    () => ({
      currentPage,
      setCurrentPage,
      focusedClassId,
      clearFocusedClassId,
      openClassInDashboard,
    }),
    [currentPage, focusedClassId, clearFocusedClassId, openClassInDashboard],
  );

  return (
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  );
};

// oxlint-disable-next-line react/only-export-components
export const useNavigation = () => {
  const context = useContext(NavigationContext);
  if (context === undefined) {
    throw new Error('useNavigation must be used within a NavigationProvider');
  }
  return context;
};
