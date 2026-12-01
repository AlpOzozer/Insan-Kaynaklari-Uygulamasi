import { IconFileSpreadsheet } from '@tabler/icons-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'

export function FileDrop({ title, hint, busy, onFile, accept = '.xlsx,.csv' }: { title: string; hint: string; busy?: boolean; onFile: (f: File) => void; accept?: string }) {
  const [over, setOver] = useState(false)
  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const f = e.dataTransfer.files[0]
        if (f && !busy) onFile(f)
      }}
      className={cn('flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed bg-surface px-4 py-14 text-center focus-within:border-primary hover:border-primary', over && 'border-primary bg-primary-soft')}>
      <IconFileSpreadsheet className="size-9 text-ink-3" stroke={1.4} />
      <span className="font-medium">{busy ? 'Dosya okunuyor…' : title}</span>
      <span className="text-ink-2">{hint}</span>
      <input type="file" accept={accept} disabled={busy} className="sr-only" onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) onFile(f)
      }} />
    </label>
  )
}
