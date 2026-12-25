import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { SignInPromptCard } from './SignInPromptCard';

interface RequireAuthProps {
  children: React.ReactNode;
}

export const RequireAuth: React.FC<RequireAuthProps> = ({ children }) => {
  const { isVerified, openSignIn } = useAuth();
  const navigate = useNavigate();
  const autoOpenedRef = useRef(false);

  useEffect(() => {
    if (!isVerified && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      openSignIn({
        title: 'Please sign in',
        subtitle: 'Verify your UAE mobile number to view your account and orders.',
      });
    }
  }, [isVerified, openSignIn]);

  if (!isVerified) {
    return (
      <main
        id="main-content"
        className="flex min-h-[calc(100svh-4rem)] items-center justify-center bg-[#F6F8FB] px-4 py-12"
      >
        <SignInPromptCard
          title="Please sign in"
          description="Verify your UAE mobile number to view your sold phones, saved quotes, and account details."
          onSignIn={() =>
            openSignIn({
              title: 'Please sign in',
              subtitle: 'Verify your UAE mobile number to view your account and orders.',
            })
          }
          secondaryAction={{
            label: 'Back to home',
            onClick: () => navigate('/'),
          }}
        />
      </main>
    );
  }

  return <>{children}</>;
};
