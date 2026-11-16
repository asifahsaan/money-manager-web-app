import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import { Users } from 'lucide-react';
import { splitService } from '@/services/split.service';
import { useAuthStore } from '@/stores/auth.store';
import { useAccountStore } from '@/stores/account.store';
import { apiErrorMessage } from '@/lib/api-error';
import { clearPendingInvite, setPendingInvite } from '@/lib/home';
import { BrandMark } from '@/components/shared/BrandMark';
import { Button } from '@/components/ui/Button';
import { PageLoader } from '@/components/ui/LoadingSpinner';
import { fieldClass, labelClass } from './components/ui';

/**
 * Where an invite link lands. Works signed out (shows the group, then sends the
 * person to sign in or sign up and brings them back) and signed in (joins).
 */
export function JoinPage() {
  const code = useParams().code ?? '';
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { token, user, isInitialized, clearAuth } = useAuthStore();
  const resetAccounts = useAccountStore((s) => s.reset);
  const [displayName, setDisplayName] = useState('');

  const { data: preview, error, isLoading } = useQuery({
    queryKey: ['split-invite', code],
    queryFn: () => splitService.previewInvite(code),
    enabled: !!code,
    retry: (count, err) => !(isAxiosError(err) && err.response?.status === 404) && count < 2,
  });

  useEffect(() => {
    if (user && !displayName) setDisplayName(user.name);
  }, [user, displayName]);

  const join = useMutation({
    mutationFn: () => splitService.acceptInvite(code, preview?.forName ? undefined : displayName.trim() || undefined),
    onSuccess: ({ groupId, alreadyMember }) => {
      clearPendingInvite();
      void qc.invalidateQueries({ queryKey: ['split-groups'] });
      toast.success(alreadyMember ? 'You are already in this group' : `You joined ${preview?.groupName ?? 'the group'}`);
      navigate(`/split/${groupId}`, { replace: true });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not join the group')),
  });

  const goSignIn = (path: '/login' | '/register') => {
    setPendingInvite(code);
    navigate(path);
  };

  const switchAccount = () => {
    setPendingInvite(code);
    clearAuth();
    resetAccounts();
    navigate('/login');
  };

  if (!isInitialized || isLoading) return <PageLoader />;

  const invalid = !preview && isAxiosError(error) && error.response?.status === 404;

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-canvas px-5"
      style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))', paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
    >
      <Link to="/" className="mb-6 flex items-center gap-2.5">
        <BrandMark size={32} />
        <span className="text-base font-semibold tracking-tight text-ink">Money Manager</span>
      </Link>

      <div className="card w-full max-w-sm px-6 py-7 text-center">
        {!preview ? (
          <>
            <h1 className="text-lg font-semibold text-ink">{invalid ? 'This invite link no longer works' : "Couldn't open the invite"}</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {invalid
                ? 'It may have expired, been turned off, or already been used. Ask the person who sent it for a new one.'
                : apiErrorMessage(error, 'Check your internet connection and open the link again.')}
            </p>
            <Link to={token ? '/split' : '/'} className="mt-5 inline-block text-sm font-semibold text-primary-600 hover:underline">
              {token ? 'Go to your groups' : 'Go to Money Manager'}
            </Link>
          </>
        ) : (
          <>
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
              <Users size={26} />
            </span>
            <p className="mt-4 text-sm text-ink-muted">
              {preview.invitedBy ? `${preview.invitedBy} invited you to join` : 'You are invited to join'}
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">{preview.groupName}</h1>
            <p className="mt-1 text-xs text-ink-muted">
              {preview.memberCount} {preview.memberCount === 1 ? 'member' : 'members'} · split bills and see who owes whom
            </p>

            {token ? (
              <div className="mt-6 text-left">
                {preview.forName ? (
                  <p className="rounded-lg bg-canvas px-3 py-2.5 text-sm text-ink">
                    You will join as <span className="font-semibold">{preview.forName}</span>, the name already used for you in this group.
                  </p>
                ) : (
                  <>
                    <label htmlFor="join-name" className={labelClass}>Your name in this group</label>
                    <input id="join-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={100} className={fieldClass} />
                  </>
                )}
                <Button onClick={() => join.mutate()} loading={join.isPending} fullWidth size="lg" className="mt-4">
                  Join group
                </Button>
                <p className="mt-3 text-center text-xs text-ink-muted">
                  Signed in as {user?.email}.{' '}
                  <button onClick={switchAccount} className="font-semibold text-primary-600 hover:underline">Use another account</button>
                </p>
              </div>
            ) : (
              <div className="mt-6 space-y-2.5">
                <Button onClick={() => goSignIn('/register')} fullWidth size="lg">Create an account to join</Button>
                <Button onClick={() => goSignIn('/login')} variant="secondary" fullWidth size="lg">I already have an account</Button>
                <p className="pt-1 text-xs leading-relaxed text-ink-muted">
                  The group only sees the bills you share in it. Nothing else in your account is visible to the others.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
