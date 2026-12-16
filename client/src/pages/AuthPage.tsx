import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthCard } from '../components/AuthModal';
import { useApp } from '../context/AppContext';

export const AuthPage: React.FC<{ initialTab?: 'login' | 'register' }> = ({ initialTab = 'login' }) => {
  const { user } = useApp();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, navigate]);

  return (
    <div className="pt-24 pb-24 min-h-screen bg-surface-bg flex items-center justify-center px-4 mobile-bottom-pad">
      <AuthCard
        initialTab={initialTab}
        isModal={false}
        onSuccess={() => navigate('/dashboard')}
      />
    </div>
  );
};
