import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { SmoothScrollProvider } from './context/SmoothScrollContext';
import { AppRoutes } from './routes/AppRoutes';

export default function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <SmoothScrollProvider>
            <AuthProvider>
              <AppRoutes />
            </AuthProvider>
          </SmoothScrollProvider>
        </BrowserRouter>
      </MotionConfig>
    </ThemeProvider>
  );
}
