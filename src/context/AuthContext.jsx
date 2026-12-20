import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { onIdTokenChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiClient, extractApiError, setApiBearerToken } from '../services/apiClient';
import { validateDbuInstitutionalEmail } from '../utils/domainRules';

const AuthContext = createContext(null);

export function getRoleHomePath(role) {
  switch (role) {
    case 'DEPARTMENT_HEAD':
      return '/admin/dashboard';
    case 'ADVISOR':
      return '/advisor/dashboard';
    case 'EXAMINER':
      return '/examiner/dashboard';
    case 'STUDENT':
    default:
      return '/student/dashboard';
  }
}

function formatGoogleAuthError(err) {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err).code ?? '')
      : '';

  if (code === 'auth/unauthorized-domain') {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const port = typeof window !== 'undefined' && window.location.port ? `:${window.location.port}` : '';
    if (hostname === '0.0.0.0') {
      return `Google Sign-In cannot run on 0.0.0.0. Open this app at http://localhost${port}/login (or click "Switch to localhost" below).`;
    }
    const projectId = auth.app.options.projectId || 'your Firebase project';
    return `Domain "${hostname || 'current host'}" is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains (project: ${projectId}).`;
  }

  if (code === 'auth/popup-blocked') {
    return 'Google Sign-In popup was blocked by your browser or Shields. Allow popups for this site and try again.';
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google Sign-In popup was closed before completing authentication.';
  }

  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is not enabled for this Firebase project. Enable the Google provider in Firebase Console → Authentication → Sign-in method.';
  }

  if (code === 'auth/network-request-failed') {
    return 'Network error contacting Google Authentication. Verify your connection and try again.';
  }

  if (axios.isAxiosError(err) && err.response?.status === 403 && err.response?.data?.code === 'NON_DBU_EMAIL') {
    return err.response.data.error || 'Only institutional email addresses formatted as name@dbu.edu.et are allowed for Google Sign-In.';
  }

  if (axios.isAxiosError(err) && err.response?.status === 401) {
    return 'Google account signed in, but server verification failed. Confirm your account is active and Firebase server config matches.';
  }

  return extractApiError(err, 'Google Sign-In was cancelled or failed.');
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const res = await apiClient.get('/auth/me');
    setUser(res.data.user);
  }, []);

  // Listen for Firebase ID token refresh / session restoration (Google Sign-In) or HttpOnly JWT session
  useEffect(() => {
    let active = true;
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const emailCheck = validateDbuInstitutionalEmail(firebaseUser.email);
        if (!emailCheck.valid) {
          setApiBearerToken(null);
          await firebaseSignOut(auth).catch(() => {});
          if (active) setUser(null);
          if (active) setLoading(false);
          return;
        }
        try {
          const idToken = await firebaseUser.getIdToken();
          setApiBearerToken(idToken);
          const res = await apiClient.get('/auth/me');
          if (active) setUser(res.data.user);
        } catch {
          setApiBearerToken(null);
          if (active) setUser(null);
        }
      } else {
        try {
          const sessionRes = await apiClient.get(
            '/auth/session'
          );
          if (active) {
            setUser(sessionRes.data.authenticated ? sessionRes.data.user : null);
          }
        } catch {
          if (active) setUser(null);
        }
      }
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const loginWithPassword = useCallback(async (email, password) => {
    try {
      const res = await apiClient.post('/auth/login', {
        email,
        password,
      });
      setApiBearerToken(res.data.token);
      const profileRes = await apiClient.get('/auth/me');
      setUser(profileRes.data.user);
      return profileRes.data.user;
    } catch (err) {
      const apiError = new Error(extractApiError(err, 'Unable to sign in.'));
      if (axios.isAxiosError(err) && err.response?.data && typeof err.response.data === 'object') {
        apiError.code = err.response.data.code;
        apiError.email = err.response.data.email;
        apiError.verificationMode = err.response.data.verificationMode;
      }
      throw apiError;
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      const emailCheck = validateDbuInstitutionalEmail(credential.user?.email);
      if (!emailCheck.valid) {
        setApiBearerToken(null);
        await firebaseSignOut(auth).catch(() => {});
        const err = new Error(
          'Only Debre Berhan University email addresses formatted as name@dbu.edu.et are allowed for Google Sign-In.'
        );
        err.code = 'NON_DBU_EMAIL';
        throw err;
      }
      const idToken = await credential.user.getIdToken();
      setApiBearerToken(idToken);
      const profileRes = await apiClient.get('/auth/me');
      setUser(profileRes.data.user);
      return profileRes.data.user;
    } catch (err) {
      setApiBearerToken(null);
      if (auth.currentUser) {
        await firebaseSignOut(auth).catch(() => {});
      }
      throw new Error(formatGoogleAuthError(err));
    }
  }, []);

  const logout = useCallback(async () => {
    setApiBearerToken(null);
    setUser(null);
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Ignore logout network errors
    }
    try {
      if (auth.currentUser) {
        await firebaseSignOut(auth);
      }
    } catch {
      // Ignore sign-out errors when logged in via local JWT
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        loginWithPassword,
        loginWithGoogle,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
