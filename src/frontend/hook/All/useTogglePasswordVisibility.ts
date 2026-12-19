// src/frontend/hook/useTogglePasswordVisibility.ts

import { useState, useCallback } from 'react';


interface UseTogglePasswordVisibilityReturn {
  isPasswordShown: boolean;
  togglePasswordVisibility: () => void;
}

export  const useTogglePasswordVisibility = (): UseTogglePasswordVisibilityReturn => {
 
  const [isPasswordShown, setPasswordShown] = useState(false);

  
  const togglePasswordVisibility = useCallback(() => {
    setPasswordShown(prevState => !prevState);
  }, []); 
  return {
    isPasswordShown,
    togglePasswordVisibility,
  };
};