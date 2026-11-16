import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Copy, Link2, LogOut, MoreHorizontal, Pencil, Share2, ShieldCheck, ShieldOff, Trash2, UserMinus, UserPlus, Crown, Receipt,
} from 'lucide-react';
import { splitService } from '@/services/split.service';
import { apiErrorMessage } from '@/lib/api-error';
import { inviteUrl } from '@/lib/home';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import type { SplitGroupDetail, SplitInvite, SplitMember } from '@/types/split';
import { MemberAvatar, RoleBadge, Sheet, fieldClass, labelClass } from './components/ui';
import { SPLIT_REFETCH_MS } from './constants';

type Dialog =
  | { kind: 'rename-group' }
  | { kind: 'rename-member'; member: SplitMember }
  | { kind: 'invite'; invite: SplitInvite }
  | { kind: 'confirm'; title: string; body: string; action: string; run: () => Promise<unknown>; done: string; leaveAfter?: boolean };

export function SplitGroupPage() {
  const groupId = Number(useParams().groupId);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [newName, setNewName] = useState('');

  const { data: group, error, isLoading } = useQuery({
    queryKey: ['split-group', groupId],
    queryFn: () => splitService.getGroup(groupId),
    enabled: Number.isInteger(groupId),
    refetchInterval: SPLIT_REFETCH_MS,
    retry: (count, err) => !(isAxiosError(err) && err.response?.status === 404) && count < 1,
  });

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['split-group', groupId] }),
      qc.invalidateQueries({ queryKey: ['split-groups'] }),
    ]);

  const addMember = useMutation({
    mutationFn: () => splitService.addMember(groupId, newName.trim()),
    onSuccess: (m) => {
      setNewName('');
      toast.success(`${m.displayName} added`);
      void refresh();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not add this person')),
  });

  const invite = useMutation({
    mutationFn: (memberId?: number) => splitService.createInvite(groupId, memberId),
    onSuccess: (inv) => setDialog({ kind: 'invite', invite: inv }),
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not create the invite link')),
  });

  const setRole = useMutation({
    mutationFn: ({ memberId, role }: { memberId: number; role: 'ADMIN' | 'MEMBER' }) =>
      splitService.updateMember(groupId, memberId, { role }),
    onSuccess: () => {
      setOpenRow(null);
      void refresh();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not change the role')),
  });

  if (!Number.isInteger(groupId) || (isAxiosError(error) && error.response?.status === 404)) {
    return (
      <div className="mx-auto max-w-2xl p-4 lg:p-6">
        <div className="card px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-ink">This group isn't available</h2>
          <p className="mt-1 text-sm text-ink-muted">It may have been deleted, or you are no longer a member.</p>
          <Link to="/split" className="mt-4 inline-block text-sm font-semibold text-primary-600 hover:underline">Back to your groups</Link>
        </div>
      </div>
    );
  }

  if (isLoading || !group) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-4 lg:p-6">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-64 rounded-2xl" />
      </div>
    );
  }

  const isAdmin = group.myRole !== 'MEMBER';
  const isOwner = group.myRole === 'OWNER';
  const notJoined = group.members.filter((m) => !m.hasAccount).length;

  const confirmRemove = (m: SplitMember) =>
    setDialog({
      kind: 'confirm',
      title: `Remove ${m.displayName}?`,
      body: m.hasAccount
        ? `${m.displayName} will no longer see this group. They can be invited again later.`
        : `${m.displayName} has not joined yet, so this just takes the name off the list.`,
      action: 'Remove',
      run: () => splitService.removeMember(groupId, m.id),
      done: `${m.displayName} removed`,
    });

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4 lg:p-6">
      <Link to="/split" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={16} /> All groups
      </Link>

      {/* Group header */}
      <section className="card flex items-center gap-4 px-4 py-4 sm:px-5">
        <MemberAvatar name={group.name} size={52} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-lg font-semibold tracking-tight text-ink">{group.name}</h2>
            <RoleBadge role={group.myRole} />
          </div>
          <p className="mt-0.5 text-sm text-ink-muted">
            {group.members.length} {group.members.length === 1 ? 'member' : 'members'} · {group.currency}
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setDialog({ kind: 'rename-group' })}
            aria-label="Rename group"
            title="Rename group"
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-gray-100 hover:text-ink"
          >
            <Pencil size={16} />
          </button>
        )}
      </section>

      {/* What comes next — honest about what this version does */}
      <section className="flex items-start gap-3 rounded-2xl border border-dashed border-line px-4 py-3.5">
        <Receipt size={18} className="mt-0.5 flex-shrink-0 text-ink-muted" />
        <p className="text-sm leading-relaxed text-ink-muted">
          <span className="font-medium text-ink">Bills and balances are coming next.</span> For now, get everyone into the group so it is
          ready when they arrive.
        </p>
      </section>

      {/* Members */}
      <section className="card">
        <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4 sm:px-5">
          <div>
            <h3 className="text-sm font-semibold text-ink">Members</h3>
            {notJoined > 0 && (
              <p className="text-xs text-ink-muted">
                {notJoined} {notJoined === 1 ? 'person has' : 'people have'} not joined yet
              </p>
            )}
          </div>
          {isAdmin && (
            <Button variant="secondary" size="sm" onClick={() => invite.mutate(undefined)} loading={invite.isPending && invite.variables === undefined}>
              <Link2 size={14} /> Invite link
            </Button>
          )}
        </div>

        <ul className="divide-y divide-line">
          {group.members.map((m) => {
            const open = openRow === m.id;
            const canManage = isAdmin && !m.isMe && m.role !== 'OWNER' && (isOwner || m.role === 'MEMBER');
            const hasActions = m.isMe || canManage;
            return (
              <li key={m.id}>
                <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <MemberAvatar name={m.displayName} me={m.isMe} pending={!m.hasAccount} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-ink">{m.displayName}</span>
                      {m.isMe && <span className="text-xs text-ink-muted">you</span>}
                      <RoleBadge role={m.role} />
                    </p>
                    {!m.hasAccount && <p className="text-xs text-ink-muted">Not joined yet</p>}
                  </div>
                  {isAdmin && !m.hasAccount && (
                    <Button variant="secondary" size="sm" onClick={() => invite.mutate(m.id)} loading={invite.isPending && invite.variables === m.id}>
                      Invite
                    </Button>
                  )}
                  {hasActions && (
                    <button
                      onClick={() => setOpenRow(open ? null : m.id)}
                      aria-label={`Options for ${m.displayName}`}
                      aria-expanded={open}
                      className={cn(
                        'flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-gray-100 hover:text-ink',
                        open && 'bg-gray-100 text-ink',
                      )}
                    >
                      <MoreHorizontal size={18} />
                    </button>
                  )}
                </div>

                {open && (
                  <div className="flex flex-wrap gap-2 px-4 pb-3 pl-[4.25rem] sm:px-5 sm:pl-[4.5rem]">
                    {(m.isMe || canManage) && (
                      <RowAction icon={Pencil} onClick={() => setDialog({ kind: 'rename-member', member: m })}>Rename</RowAction>
                    )}
                    {isOwner && !m.isMe && m.hasAccount && m.role === 'MEMBER' && (
                      <RowAction icon={ShieldCheck} onClick={() => setRole.mutate({ memberId: m.id, role: 'ADMIN' })}>Make admin</RowAction>
                    )}
                    {isOwner && !m.isMe && m.role === 'ADMIN' && (
                      <RowAction icon={ShieldOff} onClick={() => setRole.mutate({ memberId: m.id, role: 'MEMBER' })}>Remove admin</RowAction>
                    )}
                    {isOwner && !m.isMe && m.hasAccount && (
                      <RowAction
                        icon={Crown}
                        onClick={() =>
                          setDialog({
                            kind: 'confirm',
                            title: `Make ${m.displayName} the owner?`,
                            body: `${m.displayName} will be able to delete the group and change roles. You will stay in the group as an admin.`,
                            action: 'Make owner',
                            run: () => splitService.updateMember(groupId, m.id, { role: 'OWNER' }),
                            done: `${m.displayName} is now the owner`,
                          })
                        }
                      >
                        Make owner
                      </RowAction>
                    )}
                    {canManage && (
                      <RowAction icon={UserMinus} danger onClick={() => confirmRemove(m)}>Remove</RowAction>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {isAdmin && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newName.trim() && !addMember.isPending) addMember.mutate();
            }}
            className="flex gap-2 border-t border-line px-4 py-3.5 sm:px-5"
          >
            <label htmlFor="split-add-member" className="sr-only">Add a person by name</label>
            <input
              id="split-add-member"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={100}
              placeholder="Add a person by name"
              className={fieldClass}
            />
            <Button type="submit" disabled={!newName.trim()} loading={addMember.isPending} className="h-11 flex-shrink-0">
              <UserPlus size={16} /> Add
            </Button>
          </form>
        )}
        {isAdmin && (
          <p className="px-4 pb-4 text-xs leading-relaxed text-ink-muted sm:px-5">
            Add someone by name to include them straight away, then send them their invite so they can see the group themselves.
          </p>
        )}
      </section>

      {/* Leaving or deleting */}
      <section className="flex flex-wrap gap-2">
        {!isOwner && (
          <Button
            variant="secondary"
            onClick={() =>
              setDialog({
                kind: 'confirm',
                title: `Leave ${group.name}?`,
                body: 'You will no longer see this group. Someone in it can invite you back.',
                action: 'Leave group',
                run: () => splitService.leaveGroup(groupId),
                done: `You left ${group.name}`,
                leaveAfter: true,
              })
            }
          >
            <LogOut size={15} /> Leave group
          </Button>
        )}
        {isOwner && (
          <Button
            variant="secondary"
            className="text-expense"
            onClick={() =>
              setDialog({
                kind: 'confirm',
                title: `Delete ${group.name}?`,
                body: 'The group and its member list are deleted for everyone. This cannot be undone.',
                action: 'Delete group',
                run: () => splitService.deleteGroup(groupId),
                done: `${group.name} deleted`,
                leaveAfter: true,
              })
            }
          >
            <Trash2 size={15} /> Delete group
          </Button>
        )}
      </section>

      {dialog?.kind === 'rename-group' && (
        <RenameSheet
          title="Rename group"
          label="Group name"
          initial={group.name}
          save={(name) => splitService.updateGroup(groupId, { name })}
          onDone={() => void refresh()}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'rename-member' && (
        <RenameSheet
          title={dialog.member.isMe ? 'Your name in this group' : `Rename ${dialog.member.displayName}`}
          label="Name"
          initial={dialog.member.displayName}
          save={(name) => splitService.updateMember(groupId, dialog.member.id, { displayName: name })}
          onDone={() => {
            setOpenRow(null);
            void refresh();
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'invite' && <InviteSheet group={group} invite={dialog.invite} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && (
        <ConfirmSheet
          dialog={dialog}
          onClose={() => setDialog(null)}
          onDone={() => {
            setOpenRow(null);
            if (dialog.leaveAfter) {
              void qc.invalidateQueries({ queryKey: ['split-groups'] });
              navigate('/split', { replace: true });
            } else {
              void refresh();
            }
          }}
        />
      )}
    </div>
  );
}

function RowAction({ icon: Icon, danger = false, onClick, children }: {
  icon: typeof Pencil;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs font-medium transition-colors hover:bg-gray-100',
        danger ? 'text-expense' : 'text-ink',
      )}
    >
      <Icon size={14} /> {children}
    </button>
  );
}

function RenameSheet({ title, label, initial, save, onDone, onClose }: {
  title: string;
  label: string;
  initial: string;
  save: (name: string) => Promise<unknown>;
  onDone: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const rename = useMutation({
    mutationFn: () => save(name.trim()),
    onSuccess: () => {
      onDone();
      onClose();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not save the name')),
  });
  const ready = name.trim().length > 0 && name.trim() !== initial && !rename.isPending;

  return (
    <Sheet
      title={title}
      onClose={onClose}
      busy={rename.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={rename.isPending} className="flex-1">Cancel</Button>
          <Button onClick={() => rename.mutate()} disabled={!ready} loading={rename.isPending} className="flex-1">Save</Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) rename.mutate();
        }}
      >
        <label htmlFor="split-rename" className={labelClass}>{label}</label>
        <input id="split-rename" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={fieldClass} />
      </form>
    </Sheet>
  );
}

function ConfirmSheet({ dialog, onClose, onDone }: {
  dialog: Extract<Dialog, { kind: 'confirm' }>;
  onClose: () => void;
  onDone: () => void;
}) {
  const run = useMutation({
    mutationFn: dialog.run,
    onSuccess: () => {
      toast.success(dialog.done);
      onClose();
      onDone();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'That did not work. Please try again.')),
  });
  return (
    <Sheet
      title={dialog.title}
      onClose={onClose}
      busy={run.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={run.isPending} className="flex-1">Cancel</Button>
          <Button variant={dialog.action === 'Make owner' ? 'primary' : 'danger'} onClick={() => run.mutate()} loading={run.isPending} className="flex-1">
            {dialog.action}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink-muted">{dialog.body}</p>
    </Sheet>
  );
}

function InviteSheet({ group, invite, onClose }: { group: SplitGroupDetail; invite: SplitInvite; onClose: () => void }) {
  const qc = useQueryClient();
  const url = inviteUrl(invite.code);
  const message = `Join "${group.name}" on Money Manager so we can split our bills: ${url}`;
  const expires = new Date(invite.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy. Press and hold the link to copy it.');
    }
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text: message });
      } catch {
        // closed the share sheet: nothing to do
      }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
  };

  const revoke = useMutation({
    mutationFn: () => splitService.revokeInvite(group.id, invite.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['split-group', group.id] });
      toast.success('Link turned off');
      onClose();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not turn the link off')),
  });

  return (
    <Sheet
      title={invite.forName ? `Invite ${invite.forName}` : 'Invite link'}
      subtitle={
        invite.forName
          ? `Only for ${invite.forName}. It works once and links them to the name already in the group.`
          : 'Anyone with this link can join the group.'
      }
      onClose={onClose}
      busy={revoke.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={() => void copy()} className="flex-1">
            <Copy size={15} /> Copy link
          </Button>
          <Button onClick={() => void share()} className="flex-1">
            <Share2 size={15} /> Share
          </Button>
        </>
      }
    >
      <p className="select-all break-all rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink">{url}</p>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">Works until {expires}.</p>
        <button
          onClick={() => revoke.mutate()}
          disabled={revoke.isPending}
          className="text-xs font-semibold text-expense hover:underline disabled:opacity-50"
        >
          Turn this link off
        </button>
      </div>
    </Sheet>
  );
}
