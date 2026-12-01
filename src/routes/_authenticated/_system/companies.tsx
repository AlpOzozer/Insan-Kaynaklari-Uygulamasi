import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_authenticated/_system/companies')({
  beforeLoad: () => {
    throw redirect({ to: '/hr-manager/companies' })
  },
})
