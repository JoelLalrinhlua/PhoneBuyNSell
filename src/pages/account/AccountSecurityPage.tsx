import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Shield, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../lib/adminMetadata';
import { formatUaeMobile } from '../../lib/phone';
import { getSessionStartedAt } from '../../services/sessionService';
import { deleteCustomerAccount } from '../../services/submissionService';

export const AccountSecurityPage: React.FC = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!user) return null;

  const sessionStarted = getSessionStartedAt();

  const handleSignOut = () => {
    signOut();
    navigate('/');
  };

  const handleDeleteAccount = () => {
    setErrorMsg(null);
    const res = deleteCustomerAccount(user.id);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not delete account.');
      return;
    }
    signOut();
    navigate('/');
  };

  return (
    <div className="space-y-5">
      <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#0F172A]">
        Security &amp; account
      </h2>

      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Shield className="h-4.5 w-4.5 text-[#2095D3]" />
          <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#0F172A]">
            Session &amp; verification
          </h3>
        </div>

        <dl className="mt-4 divide-y divide-[#F1F5F9] text-xs">
          <div className="flex items-center justify-between gap-2 py-2.5">
            <dt className="text-[#64748B]">Account ID</dt>
            <dd className="font-mono font-semibold text-[#0F172A]">{user.id}</dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-2.5">
            <dt className="text-[#64748B]">Verified mobile</dt>
            <dd className="font-mono font-semibold text-[#0F172A]">
              {formatUaeMobile(user.phoneE164)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 py-2.5">
            <dt className="text-[#64748B]">Member since</dt>
            <dd className="font-medium text-[#0F172A]">{formatDateTime(user.createdAtIso)}</dd>
          </div>
          {user.lastLoginIso && (
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[#64748B]">Last sign-in</dt>
              <dd className="font-medium text-[#0F172A]">{formatDateTime(user.lastLoginIso)}</dd>
            </div>
          )}
          {sessionStarted && (
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-[#64748B]">Current session started</dt>
              <dd className="font-medium text-[#0F172A]">{formatDateTime(sessionStarted)}</dd>
            </div>
          )}
        </dl>

        <button
          type="button"
          onClick={handleSignOut}
          className="btn-press mt-4 inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[#CBD5E1] bg-white px-5 text-xs font-bold text-[#0F172A] hover:border-[#2095D3]"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </button>
      </section>

      <section className="rounded-3xl border border-[#FECACA] bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Trash2 className="h-4.5 w-4.5 text-[#DC2626]" />
          <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#B91C1C]">
            Delete account
          </h3>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
          This removes your name, mobile number, email, saved addresses, and quotes. Past completed
          orders remain anonymised for accounting. Active orders must be completed or cancelled
          first.
        </p>

        {errorMsg && (
          <p className="mt-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
            {errorMsg}
          </p>
        )}

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="mt-4 cursor-pointer rounded-full border border-[#FECACA] bg-[#FEF2F2] px-5 py-2.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FEE2E2]"
          >
            Delete my account
          </button>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDeleteAccount}
              className="h-10 cursor-pointer rounded-full bg-[#DC2626] px-5 text-xs font-bold text-white"
            >
              Confirm permanent deletion
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                setErrorMsg(null);
              }}
              className="h-10 cursor-pointer rounded-full border border-[#CBD5E1] bg-white px-5 text-xs font-semibold text-[#475569]"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
};

export default AccountSecurityPage;
