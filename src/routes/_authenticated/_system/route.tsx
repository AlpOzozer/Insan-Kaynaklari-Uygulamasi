import { createFileRoute } from '@tanstack/react-router'
import { requireOwner } from '@/lib/auth/guards'

export const Route = createFileRoute('/_authenticated/_system')({ beforeLoad: requireOwner })
