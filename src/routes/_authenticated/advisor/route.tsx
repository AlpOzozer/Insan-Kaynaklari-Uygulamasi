import { createFileRoute } from '@tanstack/react-router'
import { requirePanel } from '@/lib/auth/guards'

export const Route = createFileRoute('/_authenticated/advisor')({ beforeLoad: requirePanel('advisor') })
