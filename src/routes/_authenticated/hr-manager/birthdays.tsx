import { createFileRoute } from '@tanstack/react-router'
import { BirthdaysPage } from '@/features/employees/BirthdaysProbation'

export const Route = createFileRoute('/_authenticated/hr-manager/birthdays')({ component: BirthdaysPage })
