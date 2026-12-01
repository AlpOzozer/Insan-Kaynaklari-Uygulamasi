import { zodResolver } from '@hookform/resolvers/zod'
import { IconEye, IconEyeOff } from '@tabler/icons-react'
import { useId, useState } from 'react'
import { Controller, type DefaultValues, type FieldValues, type Path, type Resolver, useForm, type UseFormReturn } from 'react-hook-form'
import type { z } from 'zod'
import { cn, parseNum } from '@/lib/utils'
import { Button, Card, Checkbox, Dialog, Input, Select, Textarea } from './primitives'

export interface FieldDef<T extends FieldValues> {
  name: Path<T>
  label: string
  /** lines = satır başına bir öğe; multi = çoklu seçim */
  type?: 'text' | 'number' | 'date' | 'month' | 'email' | 'password' | 'select' | 'textarea' | 'switch' | 'lines' | 'multi' | 'image'
  options?: ReadonlyArray<{ value: string; label: string }>
  placeholder?: string
  hint?: string
  wide?: boolean
  section?: string
  show?: (v: T) => boolean
  disabled?: boolean
  /** Yazılan/yapıştırılan metni anında süzer (ör. yalnızca harf) */
  filter?: (s: string) => string
  inputMode?: 'tel'
}
interface Props<T extends FieldValues> {
  schema: z.ZodType
  defaultValues: T
  fields: FieldDef<T>[] | ((v: T, form: UseFormReturn<T>) => FieldDef<T>[])
  onSubmit: (v: T) => Promise<unknown>
  submitLabel: string
  onCancel?: () => void
  sections?: boolean
}

export function SchemaForm<T extends FieldValues>({ schema, defaultValues, fields, onSubmit, submitLabel, onCancel, sections }: Props<T>) {
  const form = useForm<T>({ resolver: zodResolver(schema as never) as unknown as Resolver<T>, defaultValues: defaultValues as DefaultValues<T> })
  const id = useId()
  const values = form.watch()
  const list = (typeof fields === 'function' ? fields(values, form) : fields).filter((f) => !f.show || f.show(values))
  const grid = (items: FieldDef<T>[]) => (
    <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
      {items.map((f) => <FormField key={f.name} f={f} form={form} id={`${id}-${f.name}`} />)}
    </div>
  )
  const names = [...new Set(list.map((f) => f.section ?? ''))]
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={form.handleSubmit(async (v) => {
      try {
        await onSubmit(v)
      } catch { /* hata bildirimi global olarak gösterilir */ }
    })}>
      {sections ? names.map((n) => <Card key={n} title={n}>{grid(list.filter((f) => (f.section ?? '') === n))}</Card>) : grid(list)}
      <div className="flex justify-end gap-2">
        {onCancel && <Button variant="outline" onClick={onCancel}>Vazgeç</Button>}
        <Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? 'Kaydediliyor…' : submitLabel}</Button>
      </div>
    </form>
  )
}

function FormField<T extends FieldValues>({ f, form, id }: { f: FieldDef<T>; form: UseFormReturn<T>; id: string }) {
  const error = form.getFieldState(f.name, form.formState).error
  const aria = { id, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-e` : undefined, disabled: f.disabled }
  const reg = () => form.register(f.name)
  let control: React.ReactNode
  if (f.type === 'switch')
    control = (
      <label className="flex min-h-9 items-center gap-2">
        <Checkbox {...aria} {...reg()} />
        <span>{f.label}</span>
      </label>
    )
  else if (f.type === 'select') control = <Select {...aria} {...reg()} options={f.options ?? []} placeholder={f.placeholder} />
  else if (f.type === 'textarea') control = <Textarea {...aria} {...reg()} placeholder={f.placeholder} />
  else if (f.type === 'number')
    control = (
      <Controller control={form.control} name={f.name} render={({ field }) => (
        <NumberInput {...aria} value={field.value as number | null} onChange={field.onChange} onBlur={field.onBlur} placeholder={f.placeholder} />
      )} />
    )
  else if (f.type === 'lines')
    control = (
      <Controller control={form.control} name={f.name} render={({ field }) => (
        <Textarea {...aria} rows={5} value={(field.value as string[]).join('\n')} onChange={(e) => field.onChange(e.target.value.split('\n'))} placeholder="Her satıra bir madde" />
      )} />
    )
  else if (f.type === 'multi')
    control = (
      <Controller control={form.control} name={f.name} render={({ field }) => {
        const v = (field.value as string[]) ?? []
        return (
          <div className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1">
            {f.options?.map((o) => (
              <label key={o.value} className="flex items-center gap-1.5">
                <Checkbox checked={v.includes(o.value)} onChange={(e) => field.onChange(e.target.checked ? [...v, o.value] : v.filter((x) => x !== o.value))} />
                {o.label}
              </label>
            ))}
          </div>
        )
      }} />
    )
  else if (f.type === 'image')
    control = (
      <Controller control={form.control} name={f.name} render={({ field }) => (
        <div className="flex items-center gap-3">
          {field.value ? <img src={field.value as string} alt="Logo" className="size-12 rounded border object-contain" /> : null}
          <Input {...aria} type="file" accept="image/png,image/jpeg,image/webp" className="pt-1.5" onChange={(e) => {
            const file = e.target.files?.[0]
            if (!file) return
            if (file.size > 500_000) return form.setError(f.name, { message: 'Logo en fazla 500 KB olabilir.' })
            const r = new FileReader()
            r.onload = () => field.onChange(r.result)
            r.readAsDataURL(file)
          }} />
        </div>
      )} />
    )
  else if (f.type === 'password') control = <PasswordInput {...aria} {...reg()} label={f.label} placeholder={f.placeholder} autoComplete="new-password" />
  else if (f.filter) {
    const filter = f.filter
    control = (
      <Controller control={form.control} name={f.name} render={({ field }) => (
        <Input {...aria} {...field} type={f.type ?? 'text'} inputMode={f.inputMode} placeholder={f.placeholder} autoComplete="off" onChange={(e) => field.onChange(filter(e.target.value))} />
      )} />
    )
  } else control = <Input {...aria} {...reg()} type={f.type ?? 'text'} placeholder={f.placeholder} autoComplete="off" />
  return (
    <div className={cn('min-w-0', (f.wide || f.type === 'textarea' || f.type === 'lines') && 'sm:col-span-2')}>
      {f.type !== 'switch' && <label htmlFor={id} className="mb-1 block text-[13px] font-medium text-ink-2">{f.label}</label>}
      {control}
      {f.hint && !error && <p className="mt-1 text-xs text-ink-3">{f.hint}</p>}
      {error && <p id={`${id}-e`} role="alert" className="mt-1 text-xs text-danger">{String(error.message ?? 'Geçersiz değer')}</p>}
    </div>
  )
}

/** Göster / gizle düğmeli şifre kutusu */
export function PasswordInput({ label, className, ...p }: React.ComponentProps<typeof Input> & { label: string }) {
  const [visible, setVisible] = useState(false)
  const text = `${label}: ${visible ? 'gizle' : 'göster'}`
  return (
    <div className="relative">
      <Input {...p} type={visible ? 'text' : 'password'} spellCheck={false} autoCapitalize="none" className={cn('pr-10', className)} />
      <button type="button" aria-label={text} title={visible ? 'Gizle' : 'Göster'} aria-pressed={visible} onClick={() => setVisible(!visible)} className="absolute inset-y-0 right-0 grid w-9 place-items-center rounded-md text-ink-3 hover:text-ink">
        {visible ? <IconEyeOff className="size-4.5" /> : <IconEye className="size-4.5" />}
      </button>
    </div>
  )
}

/** Türkçe ondalık ayırıcı kabul eden sayı girişi */
export function NumberInput({ value, onChange, className, onBlur, ...p }: Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'> & { value: number | null; onChange: (v: number | null) => void }) {
  const [text, setText] = useState<string | null>(null)
  const shown = text ?? (value == null ? '' : String(value).replace('.', ','))
  return (
    <Input {...p} inputMode="decimal" className={cn('tabular-nums', className)} value={shown}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d.,-]/g, '')
        setText(t)
        const neg = t.startsWith('-')
        const n = parseNum(t.replace(/-/g, ''))
        onChange(n == null ? null : neg ? -n : n)
      }}
      onBlur={(e) => {
        setText(null)
        onBlur?.(e)
      }} />
  )
}

export function FormDialog<T extends FieldValues>({ open, onClose, title, desc, wide, ...p }: Props<T> & { open: boolean; onClose: () => void; title: string; desc?: string; wide?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={title} desc={desc} wide={wide}>
      <SchemaForm {...p} onCancel={onClose} onSubmit={async (v) => {
        await p.onSubmit(v)
        onClose()
      }} />
    </Dialog>
  )
}
