import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../context/I18nContext';
import { SignInPromptCard } from './SignInPromptCard';

interface RequireAuthProps {
  children: React.ReactNode;
}

export const RequireAuth: React.FC<RequireAuthProps> = ({ children }) => {
  const { isVerified } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  if (!isVerified) {
    return (
      <main
        id="main-content"
        className="flex min-h-[calc(100svh-4rem)] items-center justify-center bg-[#F6F8FB] px-4 py-12"
      >
        <SignInPromptCard
          autoFocus
          showSteps={false}
          title={t('auth.whatsappTitle')}
          description={t('auth.whatsappSubtitle')}
          secondaryAction={{
            label: t('nav.home'),
            onClick: () => navigate('/'),
          }}
        />
      </main>
    );
  }

  return <>{children}</>;
};
