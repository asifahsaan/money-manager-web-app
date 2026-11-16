import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { apiErrorMessage } from '@/lib/api-error';
import { User, Mail, Lock } from 'lucide-react';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/stores/auth.store';
import { useAccountStore } from '@/stores/account.store';
import { accountService } from '@/services/account.service';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { cacheHome, pendingInvite, postAuthPath, saveHomePreference } from '@/lib/home';
import { FormField } from '@/components/ui/FormField';

const schema = z
  .object({
    name: z.string().min(1, 'Name is required').max(100),
    email: z.string().email('Enter a valid email'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type FormData = z.infer<typeof schema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const setAccounts = useAccountStore((s) => s.setAccounts);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    try {
      const res = await authService.register({
        name: data.name,
        email: data.email,
        password: data.password,
      });

      if (res.success && res.data) {
        // A new account starts from its own default, not the last person's choice on this device
        cacheHome(pendingInvite() ? 'split' : 'overview');
        setAuth(res.data.user, res.data.token);

        // Fetch accounts so the store is populated immediately
        try {
          const accountsRes = await accountService.list();
          if (accountsRes.success) {
            setAccounts(accountsRes.data);
          }
        } catch {
          // Non-fatal — dashboard will refetch
        }

        // Someone who signed up from an invite link came for the group: open Split first
        // from now on. They can change it in Settings.
        if (pendingInvite()) {
          try {
            await saveHomePreference('split');
          } catch {
            // Non-fatal — they still land on the invite right now
          }
        }

        toast.success('Account created! Welcome to Money Manager.');
        navigate(postAuthPath(), { replace: true });
      }
    } catch (err: unknown) {
      toast.error(apiErrorMessage(err, 'Registration failed. Please try again.'));
    }
  };

  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight text-app-text mb-1">Create account</h2>
      <p className="text-sm text-app-text-secondary mb-6">
        {pendingInvite()
          ? 'One account for the group you were invited to, and for your own money if you want it'
          : 'Start tracking your finances today'}
      </p>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormField label="Full Name" required error={errors.name?.message}>
          <Input
            {...register('name')}
            type="text"
            placeholder="Your name"
            autoComplete="name"
            error={!!errors.name}
            leftIcon={<User size={16} />}
          />
        </FormField>

        <FormField label="Email" required error={errors.email?.message}>
          <Input
            {...register('email')}
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            error={!!errors.email}
            leftIcon={<Mail size={16} />}
          />
        </FormField>

        <FormField label="Password" required error={errors.password?.message}>
          <PasswordInput
            {...register('password')}
            placeholder="Min. 6 characters"
            autoComplete="new-password"
            error={!!errors.password}
            leftIcon={<Lock size={16} />}
          />
        </FormField>

        <FormField
          label="Confirm Password"
          required
          error={errors.confirmPassword?.message}
        >
          <PasswordInput
            {...register('confirmPassword')}
            placeholder="Repeat password"
            autoComplete="new-password"
            error={!!errors.confirmPassword}
            leftIcon={<Lock size={16} />}
          />
        </FormField>

        <Button
          type="submit"
          fullWidth
          size="lg"
          loading={isSubmitting}
          className="mt-2"
        >
          Create Account
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-app-text-secondary">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-medium text-primary-600 hover:text-primary-700"
        >
          Sign in
        </Link>
      </p>
      <p className="mt-2 text-center text-xs text-app-text-secondary">
        <Link to="/privacy" className="hover:underline">How your data is kept</Link>
      </p>
    </div>
  );
}
