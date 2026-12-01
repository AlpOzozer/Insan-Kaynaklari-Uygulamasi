import { createFileRoute } from '@tanstack/react-router'
import { BirthdaysPage } from '@/features/employees/BirthdaysProbation'

export const Route = createFileRoute('/_authenticated/hr/birthdays')({ component: BirthdaysPage })
