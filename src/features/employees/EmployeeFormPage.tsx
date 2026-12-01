import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { z } from 'zod'
import { Page, QueryView } from '@/components/ui/primitives'
import { type FieldDef, SchemaForm } from '@/components/ui/schema-form'
import { useCompanyOptions } from '@/features/companies/queries'
import { jobDescriptionsQuery } from '@/features/job-descriptions/queries'
import { api, useCompanyScope, usePNav } from '@/lib/app'
import { cleanIban, isValidIban } from '@/lib/iban'
import { CONTRACT, EDUCATION, EMPLOYMENT, GENDER, MARITAL, opts } from '@/lib/labels'
import { blankEmployee, type EmployeeInput } from '@/server/modules/employees'
import { employeeQuery } from './queries'

const name = z.string().trim().min(2, 'En az 2 karakter').max(50, 'En fazla 50 karakter')
const bool = z.boolean()
const str = z.string().trim()
export const employeeSchema = z.object({
  companyUuid: z.string().min(1, 'Şirket seçin'), firstName: name, lastName: name,
  tckn: str.regex(/^(\d{11})?$/, '11 haneli olmalı'), birthDate: str, gender: str, phone: str, email: z.union([z.literal(''), z.email('Geçerli bir e-posta girin')]),
  address: str, education: str, maritalStatus: str, bloodType: str, militaryService: str, position: str, department: str,
  employmentStartDate: str.min(1, 'İşe giriş tarihi zorunlu'), contractType: str, contractEndDate: str, employmentType: str, exitDate: str, exitReason: str,
  iban: str.transform(cleanIban).refine((v) => !v || isValidIban(v), 'Geçerli bir TR IBAN girin'),
  pdksCardNo: str, isRetired: bool, hasBes: bool, hasEnforcement: bool,
  probationMonths: z.coerce.number().int().min(0, '0–4 ay').max(4, '0–4 ay'), jobDescriptionUuid: str, notes: str,
  netSalary: z.number().positive('Sıfırdan büyük olmalı').nullable(),
}).refine((v) => !v.exitDate || v.exitDate >= v.employmentStartDate, { path: ['exitDate'], message: 'İşe girişten önce olamaz' })
  .refine((v) => !v.exitDate || v.exitReason, { path: ['exitReason'], message: 'Çıkış nedeni girin' })
  .refine((v) => v.contractType !== 'DEFINITE' || v.contractEndDate, { path: ['contractEndDate'], message: 'Bitiş tarihi girin' })

export function EmployeeFormPage({ uuid }: { uuid?: string }) {
  const nav = usePNav()
  const scope = useCompanyScope()
  const companies = useCompanyOptions()
  const jobs = useQuery(jobDescriptionsQuery()).data ?? []
  const query = useQuery({ ...employeeQuery(uuid ?? ''), enabled: !!uuid })
  const save = useMutation({ mutationFn: (v: EmployeeInput) => (uuid ? api.employees.update(uuid, v) : api.employees.create(v)) })

  const fields = (v: EmployeeInput): FieldDef<EmployeeInput>[] => {
    const s = (section: string, list: Array<Omit<FieldDef<EmployeeInput>, 'section'>>) => list.map((f) => ({ ...f, section }))
    return [
      ...s('Kimlik & İletişim', [
        { name: 'firstName', label: 'Ad' }, { name: 'lastName', label: 'Soyad' },
        { name: 'tckn', label: 'T.C. kimlik no', hint: 'İsteğe bağlı' }, { name: 'birthDate', label: 'Doğum tarihi', type: 'date' },
        { name: 'gender', label: 'Cinsiyet', type: 'select', options: opts(GENDER) }, { name: 'maritalStatus', label: 'Medeni durum', type: 'select', options: opts(MARITAL) },
        { name: 'phone', label: 'Telefon' }, { name: 'email', label: 'E-posta', type: 'email' }, { name: 'address', label: 'Adres', wide: true },
      ]),
      ...s('İstihdam', [
        { name: 'companyUuid', label: 'Şirket', type: 'select', options: companies, placeholder: 'Seçin' },
        { name: 'jobDescriptionUuid', label: 'Görev tanımı', type: 'select', placeholder: 'Yok', options: jobs.filter((j) => !j.companyUuid || j.companyUuid === v.companyUuid).map((j) => ({ value: j.uuid, label: j.title })) },
        { name: 'position', label: 'Unvan / görev' }, { name: 'department', label: 'Bölüm', placeholder: 'SALON, MUTFAK, İDARİ…' },
        { name: 'employmentStartDate', label: 'İşe giriş tarihi', type: 'date' }, { name: 'employmentType', label: 'Çalışma şekli', type: 'select', options: opts(EMPLOYMENT) },
        { name: 'contractType', label: 'Sözleşme türü', type: 'select', options: opts(CONTRACT) }, { name: 'contractEndDate', label: 'Sözleşme bitişi', type: 'date', show: (x) => x.contractType === 'DEFINITE' },
        { name: 'exitDate', label: 'İşten çıkış tarihi', type: 'date', hint: 'Sonraki günler taslak puantajda Ç olur', show: () => !!uuid }, { name: 'exitReason', label: 'Çıkış nedeni', show: (x) => !!x.exitDate },
      ]),
      ...s('Ödeme', [
        { name: 'iban', label: 'IBAN', placeholder: 'TR…' }, { name: 'netSalary', label: 'Aylık net maaş (₺)', type: 'number', hint: uuid ? 'Değişirse bugünden geçerli yeni maaş kaydı açılır' : 'İşe giriş tarihinden geçerli olur' },
      ]),
      ...s('Puantaj & Kesintiler', [
        { name: 'pdksCardNo', label: 'PDKS kart no', hint: 'Perkotek eşleştirme anahtarı' }, { name: 'probationMonths', label: 'Deneme süresi (ay)', type: 'select', options: ['0', '1', '2', '3', '4'].map((x) => ({ value: x, label: `${x} ay` })) },
        { name: 'isRetired', label: 'Emekli çalışan', type: 'switch' }, { name: 'hasBes', label: 'BES kesintisi var', type: 'switch' }, { name: 'hasEnforcement', label: 'İcra kesintisi var', type: 'switch' },
      ]),
      ...s('Diğer', [
        { name: 'education', label: 'Eğitim', type: 'select', placeholder: 'Belirtilmemiş', options: opts(EDUCATION) }, { name: 'bloodType', label: 'Kan grubu' },
        { name: 'militaryService', label: 'Askerlik durumu' }, { name: 'notes', label: 'Notlar', type: 'textarea' },
      ]),
    ]
  }
  const form = (defaults: EmployeeInput) => (
    <SchemaForm<EmployeeInput> sections schema={employeeSchema} defaultValues={defaults} fields={fields} submitLabel={uuid ? 'Değişiklikleri kaydet' : 'Çalışanı kaydet'}
      onCancel={() => nav(uuid ? `employees/${uuid}` : 'employees')}
      onSubmit={async (v) => {
        const id = await save.mutateAsync(v)
        toast.success(uuid ? 'Çalışan güncellendi' : 'Çalışan kaydedildi')
        await nav(`employees/${id}`)
      }} />
  )
  if (!uuid) return <Page title="Yeni çalışan">{companies.length > 0 && form({ ...blankEmployee(), companyUuid: scope ?? (companies.length === 1 ? companies[0].value : '') })}</Page>
  return (
    <Page title="Çalışanı düzenle">
      <QueryView query={query}>
        {(e) => {
          const keys = Object.keys(blankEmployee()) as Array<keyof EmployeeInput>
          return companies.length > 0 ? form(Object.fromEntries(keys.map((k) => [k, e[k]])) as unknown as EmployeeInput) : null
        }}
      </QueryView>
    </Page>
  )
}
