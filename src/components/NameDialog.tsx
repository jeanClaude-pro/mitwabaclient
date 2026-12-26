import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { send } from '../lib/api'
import { useAction } from '../lib/queries'
import type { Category, Supplier } from '../lib/types'
import { Actions, Button, Checkbox, Dialog, ErrorNote, Field, Input } from './ui'

/** Creates or edits a category or a supplier. */
export function NameDialog({ kind, item, onClose, onSaved }: { kind: 'categories' | 'suppliers'; item?: Category | Supplier; onClose: () => void; onSaved: (id: string) => void }) {
  const { t } = useTranslation(); const s: Partial<Supplier & Category> = item ?? {}; const isCategory = kind === 'categories'
  const [f, setF] = useState({ name: s.name ?? '', description: s.description ?? '', phone: s.phone ?? '', email: s.email ?? '', address: s.address ?? '', active: s.active ?? true })
  const save = useAction(() => { const { description, phone, email, address, ...rest } = f; return send<{ _id: string }>(item ? 'patch' : 'post', item ? `/${kind}/${item._id}` : `/${kind}`, { ...rest, ...(isCategory ? { description } : { phone, email, address }) }) }, [kind, 'products'], (r) => onSaved(r._id))
  const input = (k: 'name' | 'description' | 'phone' | 'email' | 'address', type = 'text') => <Field label={t(`field.${k}`)} optional={k !== 'name'}>{(a) => <Input {...a} type={type} required={k === 'name'} autoFocus={k === 'name'} maxLength={k === 'name' ? 80 : k === 'phone' ? 60 : 200} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>
  return (
    <Dialog title={item ? item.name : t(isCategory ? 'catalog.newCategory' : 'catalog.newSupplier')} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); save.mutate(undefined) }}>
        {input('name')}{isCategory ? input('description') : <>{input('phone', 'tel')}{input('email', 'email')}{input('address')}</>}
        {item && <Checkbox label={t('common.active')} checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />}
        <ErrorNote error={save.error} /><Actions><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" busy={save.isPending}>{t('common.save')}</Button></Actions>
      </form>
    </Dialog>
  )
}
