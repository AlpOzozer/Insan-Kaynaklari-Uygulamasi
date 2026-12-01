import { IconArrowDown, IconArrowUp, IconChevronLeft, IconChevronRight, IconSearch } from '@tabler/icons-react'
import { type ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, type SortingState, useReactTable } from '@tanstack/react-table'
import { type ReactNode, useMemo, useState } from 'react'
import { cn, tr } from '@/lib/utils'
import { Button, Empty, Input } from './primitives'

export type Col<R> = {
  key: string
  header: ReactNode
  cell: (r: R) => ReactNode
  sort?: (r: R) => string | number
  align?: 'right' | 'center'
  className?: string
}

export function DataTable<R>({ rows, cols, search, toolbar, empty, onRow, pageSize = 25, rowKey, footer, rowClass }: {
  rows: R[]
  cols: Col<R>[]
  search?: (r: R) => string
  toolbar?: ReactNode
  empty?: string
  onRow?: (r: R) => void
  pageSize?: number
  rowKey: (r: R) => string
  footer?: ReactNode
  rowClass?: (r: R) => string
}) {
  const [text, setText] = useState('')
  const [sorting, setSorting] = useState<SortingState>([])
  const data = useMemo(() => {
    const t = tr(text.trim())
    return t && search ? rows.filter((r) => tr(search(r)).includes(t)) : rows
  }, [rows, text, search])
  const columns: ColumnDef<R>[] = cols.map((c) => ({
    id: c.key,
    header: () => c.header,
    cell: ({ row }) => c.cell(row.original),
    enableSorting: !!c.sort,
    ...(c.sort ? {
      accessorFn: c.sort,
      sortingFn: (a, b) => {
        const x = c.sort!(a.original)
        const y = c.sort!(b.original)
        return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'tr')
      },
    } : {}),
  }))
  const table = useReactTable({
    data, columns, state: { sorting }, onSortingChange: setSorting, getRowId: rowKey,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } }, autoResetPageIndex: false,
  })
  const { pageIndex } = table.getState().pagination
  const pages = table.getPageCount()
  if (pageIndex > 0 && pageIndex >= pages) table.setPageIndex(Math.max(0, pages - 1))
  const align = (c: Col<R>) => (c.align === 'right' ? 'text-right tabular-nums' : c.align === 'center' ? 'text-center' : 'text-left')

  return (
    <section className="min-w-0 rounded-lg border bg-surface">
      {(search || toolbar) && (
        <div className="no-print flex flex-wrap items-center gap-2 border-b p-3">
          {search && (
            <div className="relative w-full sm:w-64">
              <IconSearch className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-ink-3" />
              <Input value={text} onChange={(e) => { setText(e.target.value); table.setPageIndex(0) }} placeholder="Ara" aria-label="Ara" className="pl-8" />
            </div>
          )}
          {toolbar}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id} className="border-b text-xs text-ink-2">
                {g.headers.map((h, i) => {
                  const s = h.column.getIsSorted()
                  return (
                    <th key={h.id} aria-sort={s ? (s === 'asc' ? 'ascending' : 'descending') : undefined} className={cn('px-3 py-2 font-medium whitespace-nowrap', align(cols[i]))}>
                      {h.column.getCanSort() ? (
                        <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 hover:text-ink">
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {s === 'asc' && <IconArrowUp className="size-3" />}
                          {s === 'desc' && <IconArrowDown className="size-3" />}
                        </button>
                      ) : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr key={r.id} onClick={onRow ? () => onRow(r.original) : undefined} className={cn('border-b last:border-0', onRow && 'cursor-pointer hover:bg-surface-2', rowClass?.(r.original))}>
                {r.getVisibleCells().map((c, i) => <td key={c.id} className={cn('px-3 py-2', align(cols[i]), cols[i].className)}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
              </tr>
            ))}
          </tbody>
          {footer && data.length > 0 && <tfoot className="border-t font-medium">{footer}</tfoot>}
        </table>
      </div>
      {!data.length && <Empty title={text ? 'Aramayla eşleşen kayıt yok' : (empty ?? 'Kayıt yok')} />}
      {pages > 1 && (
        <div className="no-print flex items-center justify-between gap-2 border-t px-3 py-2 text-ink-2">
          <span className="text-[13px]">{data.length} kayıt · sayfa {pageIndex + 1}/{pages}</span>
          <div className="flex gap-1">
            <Button variant="outline" size="icon" aria-label="Önceki sayfa" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}><IconChevronLeft /></Button>
            <Button variant="outline" size="icon" aria-label="Sonraki sayfa" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}><IconChevronRight /></Button>
          </div>
        </div>
      )}
    </section>
  )
}
