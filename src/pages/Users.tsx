import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { KeyRound, Pencil, Plus, UserCheck, UserX } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { PasswordInput } from '../components/PasswordForm'
import { Actions, Avatar, Badge, Button, Confirm, Dialog, ErrorNote, ErrorState, Field, IconButton, Input, ListSkeleton, PageHeader, Pagination, Select } from '../components/ui'
import { getPage, send, type ApiError } from '../lib/api'
import { fmtDateTime } from '../lib/format'
import { useFilters } from '../lib/hooks'
import { useAction } from '../lib/queries'
import { ROLES, type PageMeta, type Role, type UserRow } from '../lib/types'
import { useSession } from '../stores/session'

function UserDialog({ user, onClose }: { user: UserRow | null; onClose: () => void }) {
  const { t } = useTranslation(); const [f, setF] = useState({ name: user?.name ?? '', email: '', role: user?.role ?? ('STOCK_MANAGER' as Role), password: '' }); const save = useAction(() => (user ? send('patch', `/users/${user.id}`, { name: f.name, role: f.role }) : send('post', '/users', f)), ['users'], () => { toast.success(t('common.saved')); onClose() })
  return (
    <Dialog title={user ? user.name : t('users.new')} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined) }}>
      <Field label={t('field.name')}>{(a) => <Input {...a} required autoFocus maxLength={100} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>{!user && <Field label={t('field.email')}>{(a) => <Input {...a} type="email" required autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>}
      <Field label={t('field.role')} hint={t(`roleText.${f.role}`)}>{(a) => <Select {...a} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}</Select>}</Field>
      {!user && <Field label={t('users.temporary')} hint={`${t('auth.passwordRule')} ${t('users.temporaryHint')}`}>{(a) => <PasswordInput {...a} required minLength={10} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />}</Field>}
      <ErrorNote error={save.error} /><Actions><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" busy={save.isPending}>{t('common.save')}</Button></Actions>
    </form></Dialog>
  )
}
function ResetDialog({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const { t } = useTranslation(); const [password, setPassword] = useState(''); const run = useAction(() => send('post', `/users/${user.id}/reset-password`, { password }), ['users'], () => { toast.success(t('users.resetDone')); onClose() })
  return <Dialog title={t('users.reset')} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run.mutate(undefined) }}><p className="text-muted">{t('users.resetText', { name: user.name })}</p><Field label={t('users.temporary')} hint={t('auth.passwordRule')}>{(a) => <PasswordInput {...a} required minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field><ErrorNote error={run.error} /><Actions><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" busy={run.isPending}>{t('users.reset')}</Button></Actions></form></Dialog>
}
/** Nothing is preselected: the superadmin decides which role this person gets. */
function ReviewDialog({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const { t } = useTranslation(); const [role, setRole] = useState<Role | ''>(''); const done = (text: string) => () => { toast.success(text); onClose() }
  const approve = useAction(() => send('post', `/users/${user.id}/approve`, { role }), ['users', 'notifications'], done(t('users.approved'))); const reject = useAction(() => send('post', `/users/${user.id}/reject`), ['users', 'notifications'], done(t('users.rejected')))
  return (
    <Dialog title={user.name} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); approve.mutate(undefined) }}>
      <p className="break-words text-muted">{t('users.reviewText', { email: user.email })}</p>
      <Field label={t('users.grantRole')} hint={role && t(`roleText.${role}`)}>{(a) => <Select {...a} required value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="" disabled>{t('common.choose')}</option>{ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}</Select>}</Field>
      <ErrorNote error={approve.error ?? reject.error} /><Actions><Button variant="secondary" className="text-danger" busy={reject.isPending} disabled={approve.isPending} onClick={() => reject.mutate(undefined)}>{t('corrections.reject')}</Button><Button type="submit" busy={approve.isPending} disabled={reject.isPending || !role}>{t('users.approve')}</Button></Actions>
    </form></Dialog>
  )
}
export default function Users() {
  const { t } = useTranslation(); const f = useFilters(); const me = useSession((s) => s.user?.id); const [dialog, setDialog] = useState<{ kind: 'new' } | { kind: 'edit' | 'reset' | 'toggle' | 'review'; user: UserRow } | null>(null)
  const q = useQuery<{ items: UserRow[]; meta: PageMeta }, ApiError>({ queryKey: ['users', f.page], queryFn: ({ signal }) => getPage('/users', { page: f.page }, signal), placeholderData: keepPreviousData }); const toggle = useAction((u: UserRow) => send('patch', `/users/${u.id}`, { active: !u.active }), ['users'], () => setDialog(null)); const close = () => { setDialog(null); toggle.reset() }
  const toggleLabel = (u: UserRow) => t(u.active ? 'users.deactivate' : 'users.activate')
  return (
    <>
      <PageHeader title={t('nav.users')}><Button onClick={() => setDialog({ kind: 'new' })}><Plus />{t('users.new')}</Button></PageHeader>
      {q.isPending ? <ListSkeleton rows={3} /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : <><ul className="panel divide-y divide-line">{q.data.items.map((u) => <li key={u.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4"><div className="flex min-w-0 flex-1 basis-72 gap-3"><Avatar name={u.name} muted={u.pending || !u.active} /><div className="min-w-0"><p className="font-semibold">{u.name} {u.pending ? <Badge tone="warn">{t('users.pending')}</Badge> : !u.active && <Badge tone="danger">{t('common.inactive')}</Badge>}</p><p className="text-sm break-all text-muted">{u.email}</p><p className="text-sm text-muted">{u.role ? t(`role.${u.role}`) : t('users.noRole')} · {u.pending ? fmtDateTime(u.createdAt) : u.lastLoginAt ? t('users.lastLogin', { date: fmtDateTime(u.lastLoginAt) }) : t('users.never')}</p></div></div>{u.pending ? <Button onClick={() => setDialog({ kind: 'review', user: u })}>{t('users.review')}</Button> : <div className="-mr-2 flex"><IconButton label={t('common.edit')} onClick={() => setDialog({ kind: 'edit', user: u })}><Pencil /></IconButton><IconButton label={t('users.reset')} disabled={u.id === me} onClick={() => setDialog({ kind: 'reset', user: u })}><KeyRound /></IconButton><IconButton label={toggleLabel(u)} disabled={u.id === me} onClick={() => setDialog({ kind: 'toggle', user: u })}>{u.active ? <UserX /> : <UserCheck />}</IconButton></div>}</li>)}</ul><Pagination meta={q.data.meta} onPage={(page) => f.set({ page })} /></>}
      {dialog?.kind === 'new' && <UserDialog user={null} onClose={close} />}{dialog?.kind === 'edit' && <UserDialog user={dialog.user} onClose={close} />}{dialog?.kind === 'review' && <ReviewDialog user={dialog.user} onClose={close} />}{dialog?.kind === 'reset' && <ResetDialog user={dialog.user} onClose={close} />}
      {dialog?.kind === 'toggle' && <Confirm danger={dialog.user.active} title={toggleLabel(dialog.user)} message={t(dialog.user.active ? 'users.deactivateText' : 'users.activateText', { name: dialog.user.name })} action={toggleLabel(dialog.user)} busy={toggle.isPending} error={toggle.error} onClose={close} onConfirm={() => toggle.mutate(dialog.user)} />}
    </>
  )
}
