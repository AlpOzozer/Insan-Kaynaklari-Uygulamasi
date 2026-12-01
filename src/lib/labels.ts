import type { AccountPurpose, Bank, CodeColor, CodeEffect, CreditLeaveEntry, DocumentType, Employee, PaymentStatus, PaymentType, PdksFlag, PeriodStatus } from '@/server/types'

export type Tone = 'neutral' | 'ok' | 'warn' | 'danger' | 'info' | 'primary'
export const opts = <K extends string>(m: Record<K, string>) => (Object.entries(m) as Array<[K, string]>).map(([value, label]) => ({ value, label }))

export const PERIOD_STATUS: Record<PeriodStatus, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Taslak', tone: 'neutral' },
  SENT_TO_ADVISOR: { label: 'Gönderildi', tone: 'info' },
  RECEIVED_BY_ADVISOR: { label: 'Teslim alındı', tone: 'warn' },
  COMPLETED: { label: 'Bordro hazır', tone: 'ok' },
}
export const PAYMENT_TYPE: Record<PaymentType, string> = { SALARY: 'Maaş', ADVANCE: 'Avans', BONUS: 'Prim', OTHER: 'Diğer' }
export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  PENDING: { label: 'Bekliyor', tone: 'warn' },
  PAID: { label: 'Ödendi', tone: 'ok' },
  CANCELLED: { label: 'İptal', tone: 'neutral' },
}
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = { PENDING: 'Bekliyor', PAID: 'Ödendi', CANCELLED: 'İptal' }
export const BANK: Record<Bank, string> = { GARANTI: 'Garanti', ISBANK: 'İş Bankası', ZIRAAT: 'Ziraat', YAPIKREDI: 'Yapı Kredi', AKBANK: 'Akbank', GENERIC: 'Genel' }
export const PURPOSE: Record<AccountPurpose, string> = { SALARY: 'Maaş', ADVANCE: 'Avans', OTHER: 'Diğer' }
export const GENDER: Record<Employee['gender'], string> = { MALE: 'Erkek', FEMALE: 'Kadın', UNSPECIFIED: 'Belirtilmemiş' }
export const EDUCATION: Record<Exclude<Employee['education'], ''>, string> = { PRIMARY: 'İlkokul', SECONDARY: 'Ortaokul', HIGH_SCHOOL: 'Lise', ASSOCIATE: 'Ön lisans', BACHELOR: 'Lisans', MASTER: 'Yüksek lisans', DOCTORATE: 'Doktora', NONE: 'Yok' }
export const MARITAL: Record<Employee['maritalStatus'], string> = { MARRIED: 'Evli', SINGLE: 'Bekâr', DIVORCED: 'Boşanmış', UNSPECIFIED: 'Belirtilmemiş' }
export const CONTRACT: Record<Employee['contractType'], string> = { INDEFINITE: 'Belirsiz süreli', DEFINITE: 'Belirli süreli' }
export const EMPLOYMENT: Record<Employee['employmentType'], string> = { FULLTIME: 'Tam zamanlı', PARTTIME: 'Yarı zamanlı', INTERN: 'Stajyer', FREELANCE: 'Serbest', DAILY: 'Günlük', CONTRACTED: 'Sözleşmeli', MOBILE: 'Gezici' }
export const PAY_PERIOD = { MONTHLY: 'Aylık', DAILY: 'Günlük', HOURLY: 'Saatlik', WEEKLY: 'Haftalık', YEARLY: 'Yıllık' }
export const DOCUMENT: Record<DocumentType, string> = { IDENTITY: 'Kimlik', DIPLOMA: 'Diploma', CONTRACT: 'Sözleşme', APPLICATION_FORM: 'Başvuru formu', HEALTH_REPORT: 'Sağlık raporu', CRIMINAL_RECORD: 'Adli sicil', PHOTO: 'Fotoğraf', OTHER: 'Diğer' }
export const CREDIT_TYPE: Record<CreditLeaveEntry['type'], string> = { OVERTIME_EARNED: 'Fazla çalışma (+)', CREDIT_USED: 'Kullanım (−)', ADJUSTMENT: 'Düzeltme (±)' }
export const EFFECT: Record<CodeEffect, string> = { WORKED: 'Çalışma', WEEKLY_HOLIDAY: 'Tatil (ücretli)', PAID_LEAVE: 'Ücretli izin', UNPAID_LEAVE: 'Ücretsiz izin (kesinti)', REPORTED: 'Raporlu (kesinti)', EXTRA_PAYMENT: 'Ek ödeme', DEDUCTION: 'Kesinti' }
export const COLOR: Record<CodeColor, string> = { teal: 'Turkuaz', gray: 'Gri', violet: 'Mor', red: 'Kırmızı', blue: 'Mavi', amber: 'Sarı', orange: 'Turuncu', pink: 'Pembe', cyan: 'Camgöbeği' }
export const FLAG: Record<PdksFlag, string> = {
  ABSENT: 'Devamsız',
  NO_EXIT: 'Çıkış okutulmadı',
  NO_ENTRY: 'Giriş okutulmadı',
  WORKED_ON_WEEKLY_HOLIDAY: 'Hafta tatilinde çalıştı',
  LEAVE_CONFLICT: 'İzin kaydıyla çelişki',
  UNKNOWN_STATUS: 'Bilinmeyen durum',
  LAST_DAY_INCOMPLETE: 'Rapor son günü eksik olabilir',
  START_ABSENT: 'Ayın ilk günleri devamsız (yeni giriş olabilir)',
  END_ABSENT: 'Ay sonu devamsız (ayrılmış olabilir)',
}
