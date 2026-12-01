import { createFileRoute } from '@tanstack/react-router'
import { ProbationPage } from '@/features/employees/BirthdaysProbation'

export const Route = createFileRoute('/_authenticated/hr-manager/probation')({ component: ProbationPage })
