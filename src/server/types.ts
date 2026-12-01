/** Veri modeli — kapsam dokümanı §8 */
export type ISODate = string // yyyy-mm-dd

export interface Base {
  uuid: string
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export type RoleKey = 'SYSTEM_OWNER' | 'HR_MANAGER' | 'HR' | 'ACCOUNTING' | 'ADVISOR'
export type CompanyRole = 'HR' | 'ACCOUNTING' | 'ADVISOR'

export interface User extends Base {
  name: string
  /** `name` içindeki soyad kısmı; birden çok sözcüklü soyadları ayırt eder */
  lastName?: string
  email: string
  phone?: string
  passwordHash: string
  /** Global (şirketten bağımsız) rol; yoksa yetki CompanyMember üzerinden gelir */
  globalRole?: 'SYSTEM_OWNER' | 'HR_MANAGER'
}
export interface CompanyMember extends Base {
  userUuid: string
  companyUuid: string
  role: CompanyRole
}

export interface Company extends Base {
  name: string
  legalName: string
  brand: string
  taxOffice: string
  taxNumber: string
  sgkNumber: string
  ownerName: string
  address: string
  logo?: string
  salaryDay: number
  advanceDay: number
  advisorName: string
  advisorFirm: string
  advisorEmail: string
  advisorPhone: string
  advisorCc: string
  autoEmailAdvisor: boolean
}

export type Bank = 'GARANTI' | 'ISBANK' | 'ZIRAAT' | 'YAPIKREDI' | 'AKBANK' | 'GENERIC'
export type AccountPurpose = 'SALARY' | 'ADVANCE' | 'OTHER'
export interface CompanyBankAccount extends Base {
  companyUuid: string
  bank: Bank
  branch: string
  accountName: string
  iban: string
  purposes: AccountPurpose[]
  isDefault: boolean
}

export interface Employee extends Base {
  companyUuid: string
  firstName: string
  lastName: string
  tckn: string
  birthDate: ISODate | ''
  gender: 'MALE' | 'FEMALE' | 'UNSPECIFIED'
  phone: string
  email: string
  address: string
  education: '' | 'PRIMARY' | 'SECONDARY' | 'HIGH_SCHOOL' | 'ASSOCIATE' | 'BACHELOR' | 'MASTER' | 'DOCTORATE' | 'NONE'
  maritalStatus: 'MARRIED' | 'SINGLE' | 'DIVORCED' | 'UNSPECIFIED'
  bloodType: string
  militaryService: string
  position: string
  department: string
  employmentStartDate: ISODate
  contractType: 'DEFINITE' | 'INDEFINITE'
  contractEndDate: ISODate | ''
  employmentType: 'FULLTIME' | 'PARTTIME' | 'INTERN' | 'FREELANCE' | 'DAILY' | 'CONTRACTED' | 'MOBILE'
  status: 'ACTIVE' | 'LEFT'
  exitDate: ISODate | ''
  exitReason: string
  iban: string
  pdksCardNo: string
  isRetired: boolean
  hasBes: boolean
  hasEnforcement: boolean
  probationMonths: number
  jobDescriptionUuid: string
  notes: string
}

export interface Compensation extends Base {
  employeeUuid: string
  amount: number
  currency: 'TRY' | 'USD' | 'EUR'
  payPeriod: 'MONTHLY' | 'DAILY' | 'HOURLY' | 'WEEKLY' | 'YEARLY'
  gross: boolean
  effectiveDate: ISODate
  isActive: boolean
  comment: string
}

export type DocumentType =
  | 'IDENTITY' | 'DIPLOMA' | 'CONTRACT' | 'APPLICATION_FORM' | 'HEALTH_REPORT' | 'CRIMINAL_RECORD' | 'PHOTO' | 'OTHER'
export interface EmployeeDocument extends Base {
  employeeUuid: string
  type: DocumentType
  title: string
  fileName: string
  fileSize: number
  mimeType: string
  retentionUntil: ISODate | ''
}

export type CodeEffect =
  | 'WORKED' | 'WEEKLY_HOLIDAY' | 'PAID_LEAVE' | 'UNPAID_LEAVE' | 'REPORTED' | 'EXTRA_PAYMENT' | 'DEDUCTION'
export type CodeColor = 'teal' | 'gray' | 'violet' | 'red' | 'blue' | 'amber' | 'orange' | 'pink' | 'cyan'
export interface AttendanceCode extends Base {
  companyUuid: string | null
  code: string
  label: string
  effect: CodeEffect
  countsAsWorkedDay: boolean
  affectsPayroll: boolean
  multiplier: number
  tracksHours: boolean
  color: CodeColor
  isActive: boolean
  isSystem: boolean
}

export type PeriodStatus = 'DRAFT' | 'SENT_TO_ADVISOR' | 'RECEIVED_BY_ADVISOR' | 'COMPLETED'
export interface TimesheetPeriod extends Base {
  companyUuid: string
  year: number
  month: number
  status: PeriodStatus
  sentAt?: string | null
  sentByName?: string
  sentToEmail?: string
  receivedAt?: string | null
  completedAt?: string | null
  advisorNote?: string
  /** Gönderim anında satır listesi sabitlenir; kilitli dönem sonradan değişmez */
  employeeUuids?: string[] | null
}

export type PdksFlag =
  | 'NO_EXIT' | 'NO_ENTRY' | 'WORKED_ON_WEEKLY_HOLIDAY' | 'LEAVE_CONFLICT' | 'UNKNOWN_STATUS'
  | 'LAST_DAY_INCOMPLETE' | 'ABSENT' | 'START_ABSENT' | 'END_ABSENT'

export interface TimesheetDay extends Base {
  periodUuid: string
  employeeUuid: string
  date: ISODate
  code: string | null
  overtimeHours: number
  note: string
  flags?: PdksFlag[]
  /** İzin yazılmadan önceki kod — izin silinince geri alınır */
  prevCode?: string | null
}

export interface PdksImport extends Base {
  companyUuid: string
  periodUuid: string
  fileName: string
  rowCount: number
  status: 'PENDING' | 'PROCESSED' | 'FAILED'
  error?: string
  matchedCount: number
  unmatchedCount: number
  importedByName: string
}

export interface LeaveType extends Base {
  companyUuid: string | null
  name: string
  isPaid: boolean
  countsAgainstBalance: boolean
  attendanceCode: string
}
export interface LeaveRecord extends Base {
  employeeUuid: string
  leaveTypeUuid: string
  startDate: ISODate
  endDate: ISODate
  days: number
  note: string
}
export interface LeaveBalance extends Base {
  employeeUuid: string
  year: number
  carriedDays: number
}

export interface CreditLeaveEntry extends Base {
  employeeUuid: string
  date: ISODate
  type: 'OVERTIME_EARNED' | 'CREDIT_USED' | 'ADJUSTMENT'
  hours: number
  note: string
  formNote: string
}

export interface PayrollEntry extends Base {
  periodUuid: string
  employeeUuid: string
  netSalary: number
  advance: number
  besAmount: number
  hasEnforcement: boolean
  note: string
}

export type PaymentType = 'SALARY' | 'ADVANCE' | 'BONUS' | 'OTHER'
export type PaymentStatus = 'PENDING' | 'PAID' | 'CANCELLED'
export interface Payment extends Base {
  companyUuid: string
  employeeUuid: string
  type: PaymentType
  amount: number
  period: string // yyyy-mm
  paymentDate: ISODate
  status: PaymentStatus
  bankName: string
  note: string
  /** Maaş hesabından üretildiyse kaynağı */
  sourcePeriodUuid?: string
}

export interface JobDescription extends Base {
  companyUuid: string | null
  title: string
  department: string
  summary: string
  responsibilities: string[]
  requirements: string[]
  workingHours: string
}

export interface MailLog extends Base {
  toAddresses: string[]
  ccAddresses: string[]
  subject: string
  bodyText: string
  status: 'LOGGED' | 'SENT' | 'FAILED'
  mode: 'log' | 'smtp'
  error?: string
  relatedType?: string
  relatedUuid?: string
  createdByName: string
  sentAt: string | null
}

export interface AuditLog extends Base {
  action: string
  userName: string
  summary: string
}
