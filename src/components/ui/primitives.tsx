import * as D from '@radix-ui/react-dialog'
import { Slot } from '@radix-ui/react-slot'
import * as T from '@radix-ui/react-tabs'
import { IconAlertTriangle, IconInbox, IconX } from '@tabler/icons-react'
import type { UseQueryResult } from '@tanstack/react-query'
import { cva, type VariantProps } from 'class-variance-authority'
import { type ComponentProps, type ReactNode, useState } from 'react'
import type { Tone } from '@/lib/labels'
import { cn } from '@/lib/utils'

const button = cva('inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4', {
  variants: {
    variant: {
      primary: 'bg-primary text-primary-ink hover:opacity-90',
      outline: 'border bg-surface hover:bg-surface-2',
      ghost: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
      danger: 'bg-danger-soft text-danger hover:opacity-80',
    },
    size: { md: 'h-9 px-3.5', sm: 'h-8 px-2.5 text-[13px]', icon: 'size-8' },
  },
  defaultVariants: { variant: 'primary', size: 'md' },
})
export function Button({ className, variant, size, asChild, ...p }: ComponentProps<'button'> & VariantProps<typeof button> & { asChild?: boolean }) {
  const C = asChild ? Slot : 'button'
  return <C {...(asChild ? {} : { type: 'button' as const })} {...p} className={cn(button({ variant, size }), className)} />
}

const field = 'w-full rounded-md border bg-surface px-2.5 text-ink placeholder:text-ink-3 disabled:opacity-60 aria-invalid:border-danger'
export const Input = ({ className, ...p }: ComponentProps<'input'>) => <input {...p} className={cn(field, 'h-9', className)} />
export const Textarea = ({ className, ...p }: ComponentProps<'textarea'>) => <textarea rows={3} {...p} className={cn(field, 'py-2', className)} />
export const Select = ({ className, options, placeholder, ...p }: ComponentProps<'select'> & { options: ReadonlyArray<{ value: string; label: string }>; placeholder?: string }) => (
  <select {...p} className={cn(field, 'h-9 pr-7', className)}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>
)
export const Checkbox = ({ className, ...p }: ComponentProps<'input'>) => <input type="checkbox" {...p} className={cn('size-4 accent-(--primary)', className)} />

const TONES: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-2', ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', danger: 'bg-danger-soft text-danger', info: 'bg-info-soft text-info', primary: 'bg-primary-soft text-primary',
}
export const Badge = ({ tone = 'neutral', className, ...p }: ComponentProps<'span'> & { tone?: Tone }) => (
  <span {...p} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', TONES[tone], className)} />
)

export const Card = ({ className, title, actions, children, pad = true }: { className?: string; title?: ReactNode; actions?: ReactNode; children: ReactNode; pad?: boolean }) => (
  <section className={cn('min-w-0 rounded-lg border bg-surface', className)}>
    {title && (
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <h2 className="font-semibold">{title}</h2>
        {actions}
      </header>
    )}
    <div className={pad ? 'p-4' : ''}>{children}</div>
  </section>
)

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'danger' | 'warn' }) {
  return (
    <div className="min-w-0 rounded-lg border bg-surface px-4 py-3">
      <p className="text-[13px] text-ink-2">{label}</p>
      <p className={cn('mt-1 text-2xl font-semibold tracking-tight', tone === 'danger' && 'text-danger', tone === 'warn' && 'text-warn')}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-3">{hint}</p>}
    </div>
  )
}
export const Stats = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">{children}</div>

export function Page({ title, desc, actions, children }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {desc && <p className="mt-0.5 max-w-prose text-ink-2">{desc}</p>}
        </div>
        {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  )
}

export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-md bg-surface-2', className)} />
export const Empty = ({ title = 'Kayıt yok', children }: { title?: string; children?: ReactNode }) => (
  <div className="flex flex-col items-center gap-1 px-4 py-10 text-center text-ink-2">
    <IconInbox className="size-7 text-ink-3" stroke={1.5} />
    <p className="font-medium text-ink">{title}</p>
    {children}
  </div>
)
export const Notice = ({ tone = 'info', children, className }: { tone?: Tone; children: ReactNode; className?: string }) => (
  <div className={cn('flex gap-2 rounded-md px-3 py-2', TONES[tone], className)}>
    <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
    <div className="min-w-0">{children}</div>
  </div>
)

export function QueryView<R>({ query, children }: { query: UseQueryResult<R, Error>; children: (d: R) => ReactNode }) {
  if (query.isPending)
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Yükleniyor">
        <Skeleton className="h-20" />
        <Skeleton className="h-64" />
      </div>
    )
  if (query.isError)
    return (
      <Notice tone="danger">
        {query.error.message}{' '}
        <button type="button" className="underline" onClick={() => query.refetch()}>Tekrar dene</button>
      </Notice>
    )
  return <>{children(query.data)}</>
}

export function Dialog({ open, onOpenChange, title, desc, children, wide }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; desc?: string; children: ReactNode; wide?: boolean }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <D.Content {...(desc ? {} : { 'aria-describedby': undefined })} className={cn('fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-surface p-5 shadow-xl', wide ? 'max-w-3xl' : 'max-w-lg')}>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <D.Title className="text-base font-semibold">{title}</D.Title>
              {desc && <D.Description className="mt-0.5 text-ink-2">{desc}</D.Description>}
            </div>
            <D.Close asChild><Button variant="ghost" size="icon" aria-label="Kapat"><IconX /></Button></D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

/** Onay gerektiren aksiyon düğmesi */
export function Confirm({ title, desc, confirmLabel, onConfirm, children, danger, ...b }: { title: string; desc?: string; confirmLabel: string; onConfirm: () => Promise<unknown> | unknown; danger?: boolean } & ComponentProps<typeof Button>) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    // Portal içindeki tıklamalar React ağacında tablo satırına kabarcıklanmasın
    <span className="contents" onClick={(e) => e.stopPropagation()}>
      <Button {...b} onClick={() => setOpen(true)}>{children}</Button>
      <Dialog open={open} onOpenChange={setOpen} title={title} desc={desc}>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Vazgeç</Button>
          <Button variant={danger ? 'danger' : 'primary'} disabled={busy} onClick={async () => {
            setBusy(true)
            try {
              await onConfirm()
              setOpen(false)
            } catch { /* hata bildirimi global olarak gösterilir */ } finally {
              setBusy(false)
            }
          }}>{confirmLabel}</Button>
        </div>
      </Dialog>
    </span>
  )
}

export function Tabs({ items }: { items: Array<{ key: string; label: string; content: ReactNode }> }) {
  return (
    <T.Root defaultValue={items[0].key}>
      <T.List className="mb-4 flex gap-1 overflow-x-auto border-b">
        {items.map((i) => (
          <T.Trigger key={i.key} value={i.key} className="-mb-px border-b-2 border-transparent px-3 py-2 font-medium whitespace-nowrap text-ink-2 data-[state=active]:border-primary data-[state=active]:text-ink">{i.label}</T.Trigger>
        ))}
      </T.List>
      {items.map((i) => <T.Content key={i.key} value={i.key} className="flex flex-col gap-4">{i.content}</T.Content>)}
    </T.Root>
  )
}

export const Facts = ({ items }: { items: Array<[string, ReactNode]> }) => (
  <dl className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-6 gap-y-3">
    {items.map(([k, v]) => (
      <div key={k} className="min-w-0">
        <dt className="text-xs text-ink-3">{k}</dt>
        <dd className="break-words">{v || '—'}</dd>
      </div>
    ))}
  </dl>
)

export const Code = ({ code, color = 'gray', title }: { code: string; color?: string; title?: string }) => (
  <span title={title} className={cn('inline-flex min-w-7 justify-center rounded px-1 py-0.5 text-xs font-semibold', `code-${color}`)}>{code}</span>
)
