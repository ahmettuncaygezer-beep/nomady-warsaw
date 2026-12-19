import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AuthCard } from '../components/AuthModal';
import { useApp } from '../context/AppContext';

function getSafeReturnTo(raw: string | null): string {
  if (!raw) return '/dashboard';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/dashboard';
  }
  return trimmed;
}

export const AuthPage: React.FC<{ initialTab?: 'login' | 'register' }> = ({ initialTab = 'login' }) => {
  const { user } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = getSafeReturnTo(searchParams.get('returnTo'));

  useEffect(() => {
    if (user) {
      navigate(returnTo, { replace: true });
    }
  }, [user, navigate, returnTo]);

  return (
    <div className="pt-24 pb-24 min-h-screen bg-surface-bg flex items-center justify-center px-4 mobile-bottom-pad">
      <AuthCard
        initialTab={initialTab}
        isModal={false}
        returnTo={returnTo}
        onSuccess={() => navigate(returnTo)}
      />
    </div>
  );
};
