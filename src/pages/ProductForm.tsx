import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ImagePlus, ScanLine, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { NameDialog } from '../components/NameDialog'
import { ProductImage } from '../components/ProductBits'
import { Scanner } from '../components/Scanner'
import { Button, ErrorNote, ErrorState, Field, IconButton, Input, ListSkeleton, PageHeader, Select } from '../components/ui'
import { get, newKey, send, toApiError, upload, type ApiError } from '../lib/api'
import { fmtQty, moneyText, packageName, parseCount, parseMoney, unitName } from '../lib/format'
import { shrinkImage } from '../lib/image'
import { refreshStock, useCategories, useSettings, useSuppliers } from '../lib/queries'
import { BASE_UNITS, PACKAGE_TYPES, type Product, type Settings } from '../lib/types'

// Zod would otherwise try to compile code, which the site's security policy blocks and reports on every visit.
z.config({ jitless: true })
const count = z.string().refine((s) => !Number.isNaN(parseCount(s)), 'INVALID_NUMBER')
const money = z.string().refine((s) => parseMoney(s) !== undefined, 'INVALID_AMOUNT')
const schema = z.object({
  name: z.string().trim().min(1, 'REQUIRED').max(150), sku: z.string().trim().regex(/^$|^[A-Za-z0-9][A-Za-z0-9._/-]{0,39}$/, 'INVALID_VALUE'), barcode: z.string().trim().regex(/^$|^[A-Za-z0-9._-]{3,64}$/, 'INVALID_VALUE'), description: z.string().max(1000),
  category: z.string().min(1, 'REQUIRED'), supplier: z.string(), baseUnit: z.enum(BASE_UNITS), packageType: z.string(), unitsPerPackage: count, minStock: count, initialPackages: count, initialPieces: count,
  currency: z.string(), cost: money, packageCost: money, price: money, packagePrice: money,
}).refine((v) => !v.packageType || parseCount(v.unitsPerPackage) >= 2, { path: ['unitsPerPackage'], message: 'PACKAGE_SIZE' })
  .refine((v) => v.currency || ![v.cost, v.packageCost, v.price, v.packagePrice].some((x) => x.trim()), { path: ['currency'], message: 'CURRENCY_REQUIRED' })
type Values = z.infer<typeof schema>
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function Form({ product, settings }: { product: Product | null; settings: Settings }) {
  const { t } = useTranslation(); const nav = useNavigate(); const qc = useQueryClient(); const categories = useCategories(); const suppliers = useSuppliers()
  const [error, setError] = useState<ApiError | null>(null); const [adding, setAdding] = useState<'categories' | 'suppliers' | null>(null); const [scanning, setScanning] = useState(false)
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null); const [removePhoto, setRemovePhoto] = useState(false); const attempt = useRef<{ key: string; content: string } | null>(null)
  const { register, handleSubmit, control, setValue, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: {
    name: product?.name ?? '', sku: product?.sku ?? '', barcode: product?.barcode ?? '', description: product?.description ?? '', category: product?.category?.id ?? '', supplier: product?.supplier?.id ?? '', baseUnit: product?.baseUnit ?? settings.defaultUnit,
    packageType: product?.packageType ?? '', unitsPerPackage: product?.packageType ? String(product.unitsPerPackage) : '', minStock: String(product?.minStock ?? settings.defaultMinStock), initialPackages: '', initialPieces: '', currency: product?.currency ?? '',
    cost: moneyText(product?.costMinor ?? null), packageCost: moneyText(product?.packageCostMinor ?? null), price: moneyText(product?.priceMinor ?? null), packagePrice: moneyText(product?.packagePriceMinor ?? null) } })
  const [baseUnit, packageType, upp, ip, iq, categoryId, supplierId] = useWatch({ control, name: ['baseUnit', 'packageType', 'unitsPerPackage', 'initialPackages', 'initialPieces', 'category', 'supplier'] })
  const pack = PACKAGE_TYPES.find((p) => p === packageType); const locked = !!product && product.stockVersion > 0; const initial = parseCount(ip) * (pack ? parseCount(upp) : 1) + parseCount(iq)
  const issue = (k: keyof Values) => { const m = errors[k]?.message; return m ? t(`issues.${m}` as 'issues.REQUIRED') : undefined }
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])
  const save = async (v: Values) => {
    setError(null)
    const finance = settings.financeEnabled ? { currency: v.currency || null, costMinor: parseMoney(v.cost) ?? null, priceMinor: parseMoney(v.price) ?? null, packageCostMinor: pack ? (parseMoney(v.packageCost) ?? null) : null, packagePriceMinor: pack ? (parseMoney(v.packagePrice) ?? null) : null } : {}
    const body = {
      name: v.name, ...(v.sku ? { sku: v.sku } : {}), barcode: v.barcode, description: v.description, category: v.category, supplier: v.supplier || null, ...(locked ? {} : { baseUnit: v.baseUnit }), packageType: pack ?? null, unitsPerPackage: pack ? parseCount(v.unitsPerPackage) : 1, minStock: parseCount(v.minStock), ...finance,
      ...(product ? {} : { initialPackages: pack ? parseCount(v.initialPackages) : 0, initialPieces: parseCount(v.initialPieces) }),
    }
    try {
      const content = JSON.stringify(body); if (attempt.current?.content !== content) attempt.current = { key: newKey(), content }
      const saved = product ? await send<Product>('patch', `/products/${product.id}`, body) : await send<Product>('post', '/products', body, attempt.current.key)
      try { if (photo) await upload('put', `/products/${saved.id}/image`, photo.blob); else if (removePhoto && product?.imageKey) await send('delete', `/products/${saved.id}/image`) } catch { toast.warning(t('products.photoFailed')) }
      await refreshStock(qc); toast.success(product ? t('common.saved') : t('products.created')); nav(`/products/${saved.id}`, { replace: true })
    } catch (e) { setError(toApiError(e)) }
  }
  const pick = async (file: File | undefined) => { if (!file) return; try { const blob = await shrinkImage(file); setPhoto({ blob, url: URL.createObjectURL(blob) }); setRemovePhoto(false) } catch (e) { setError(toApiError(e)) } }
  const amount = (k: 'cost' | 'packageCost' | 'price' | 'packagePrice', label: string) => <Field label={label} optional error={issue(k)}>{(a) => <Input {...a} inputMode="decimal" {...register(k)} className="num" />}</Field>
  const section = 'panel space-y-4 p-5'
  return (
    <>
      <PageHeader title={product ? t('products.edit') : t('products.new')} back={{ to: product ? `/products/${product.id}` : '/products', label: product?.name ?? t('nav.products') }} />
      <form onSubmit={(e) => void handleSubmit(save)(e)} className="max-w-3xl space-y-4" noValidate>
        <section className={section}>
          <div className="flex items-center gap-4">{photo ? <img src={photo.url} alt="" className="size-20 rounded-xl object-cover" /> : <ProductImage imageKey={removePhoto ? null : (product?.imageKey ?? null)} name="" className="size-20" />}
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-4 font-semibold focus-within:outline-2 focus-within:outline-gold hover:bg-sunken"><ImagePlus className="size-[18px]" />{t('products.photo')}<input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} /></label>
            {(photo || (product?.imageKey && !removePhoto)) && <IconButton label={t('products.removePhoto')} onClick={() => { setPhoto(null); setRemovePhoto(true) }}><Trash2 /></IconButton>}</div>
          <Field label={t('field.name')} error={issue('name')}>{(a) => <Input {...a} {...register('name')} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Field label={t('field.category')} error={issue('category')}>{(a) => <Select {...a} value={categoryId} onChange={(e) => setValue('category', e.target.value, { shouldValidate: true })}><option value="">{t('common.choose')}</option>{categories.data?.filter((c) => c.active || c._id === product?.category?.id).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select>}</Field><button type="button" className="min-h-9 text-sm font-medium text-muted underline" onClick={() => setAdding('categories')}>{t('catalog.newCategory')}</button></div>
            <div><Field label={t('field.supplier')} optional>{(a) => <Select {...a} value={supplierId} onChange={(e) => setValue('supplier', e.target.value)}><option value="">{t('common.none')}</option>{suppliers.data?.filter((s) => s.active || s._id === product?.supplier?.id).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</Select>}</Field><button type="button" className="min-h-9 text-sm font-medium text-muted underline" onClick={() => setAdding('suppliers')}>{t('catalog.newSupplier')}</button></div>
          </div>
        </section>
        <section className={section}><h2 className="font-bold">{t('products.packaging')}</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('field.baseUnit')} hint={locked ? t('products.unitLocked') : t('products.unitHint')}>{(a) => <Select {...a} {...register('baseUnit')} disabled={locked}>{BASE_UNITS.map((u) => <option key={u} value={u}>{cap(unitName(u, 1))}</option>)}</Select>}</Field>
            <Field label={t('field.packageType')}>{(a) => <Select {...a} {...register('packageType')}><option value="">{t('products.noPackage')}</option>{PACKAGE_TYPES.map((p) => <option key={p} value={p}>{cap(packageName(p))}</option>)}</Select>}</Field>
            {pack && <Field label={t('products.perPackage', { unit: cap(unitName(baseUnit)), pack: packageName(pack) })} error={issue('unitsPerPackage')} hint={locked ? t('products.packagingHistory') : undefined}>{(a) => <Input {...a} inputMode="numeric" {...register('unitsPerPackage')} className="num" />}</Field>}
          </div>
          {!product && <fieldset><legend className="mb-2 font-semibold">{t('field.initialStock')}</legend><div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{pack && <Field label={cap(packageName(pack, 2))} error={issue('initialPackages')}>{(a) => <Input {...a} inputMode="numeric" placeholder="0" {...register('initialPackages')} className="num" />}</Field>}<Field label={cap(unitName(baseUnit))} error={issue('initialPieces')}>{(a) => <Input {...a} inputMode="numeric" placeholder="0" {...register('initialPieces')} className="num" />}</Field></div>{pack && initial > 0 && <p className="num mt-2 text-sm text-muted">= {fmtQty(initial, baseUnit)}</p>}</fieldset>}
          <Field label={t('field.minStock')} error={issue('minStock')} hint={t('products.minStockHint', { unit: unitName(baseUnit) })}>{(a) => <Input {...a} inputMode="numeric" {...register('minStock')} className="num sm:max-w-48" />}</Field>
        </section>
        {settings.financeEnabled && <section className={section}><h2 className="font-bold">{t('products.finance')}</h2>
          <Field label={t('field.currency')} error={issue('currency')} hint={locked && product?.currency ? t('products.currencyLocked') : undefined}>{(a) => <Select {...a} {...register('currency')} disabled={locked && !!product?.currency} className="sm:max-w-48"><option value="">{t('common.none')}</option>{settings.currencies.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
          <div className="grid grid-cols-2 gap-4">{amount('cost', `${t('field.cost')} / ${unitName(baseUnit, 1)}`)}{pack && amount('packageCost', `${t('field.cost')} / ${packageName(pack)}`)}{amount('price', `${t('field.price')} / ${unitName(baseUnit, 1)}`)}{pack && amount('packagePrice', `${t('field.price')} / ${packageName(pack)}`)}</div>
        </section>}
        <section className={section}><h2 className="font-bold">{t('products.identification')}</h2>
          <div className="grid gap-4 sm:grid-cols-2"><Field label={t('field.sku')} error={issue('sku')} hint={product ? undefined : t('products.skuHint')}>{(a) => <Input {...a} {...register('sku')} className="uppercase" />}</Field><Field label={t('field.barcode')} optional error={issue('barcode')}>{(a) => <div className="flex gap-2"><Input {...a} {...register('barcode')} /><IconButton label={t('scan.title')} className="border border-line" onClick={() => setScanning(true)}><ScanLine /></IconButton></div>}</Field></div>
          <Field label={t('field.description')} optional>{(a) => <textarea {...a} {...register('description')} rows={3} className="field" />}</Field>
        </section>
        <ErrorNote error={error} />
        <div className="flex justify-end"><Button type="submit" busy={isSubmitting} className="w-full sm:w-auto">{product ? t('common.save') : t('products.create')}</Button></div>
      </form>
      {adding && <NameDialog kind={adding} onClose={() => setAdding(null)} onSaved={(id) => { setValue(adding === 'categories' ? 'category' : 'supplier', id, { shouldValidate: true }); setAdding(null) }} />}
      {scanning && <Scanner onClose={() => setScanning(false)} onCode={(c) => { setValue('barcode', c, { shouldValidate: true }); setScanning(false) }} />}
    </>
  )
}
export default function ProductForm() {
  const { id } = useParams(); const settings = useSettings(); const q = useQuery<Product, ApiError>({ queryKey: ['product', id], queryFn: () => get(`/products/${id}`), enabled: !!id })
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  return !settings || (id && !q.data) ? <ListSkeleton /> : <Form key={id ?? 'new'} product={q.data ?? null} settings={settings} />
}
