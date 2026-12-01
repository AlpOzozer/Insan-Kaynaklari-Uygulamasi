import {
  IconBriefcase, IconBuildingBank, IconBuildings, IconCake, IconCalendarEvent, IconCalendarStats, IconCash, IconClipboardText, IconClockPlus, IconFileInvoice,
  IconHistory, IconHourglass, IconInbox, IconLayoutDashboard, IconLetterCase, IconMail, IconScale, IconShieldLock, IconTable, IconTags, IconUsers, IconUserCog,
} from '@tabler/icons-react'
import type { PanelKey } from '@/lib/auth/panels'

type Item = { label: string; to: string; icon: typeof IconUsers }
export type MenuGroup = { title: string; items: Item[] }

export const PANEL_MENUS: Record<PanelKey, MenuGroup[]> = {
  hr: [
    { title: 'Genel', items: [{ label: 'Dashboard', to: '/hr', icon: IconLayoutDashboard }] },
    { title: 'Personel', items: [
      { label: 'Çalışanlar', to: '/hr/employees', icon: IconUsers },
      { label: 'Doğum Günleri', to: '/hr/birthdays', icon: IconCake },
      { label: 'Deneme Süresi', to: '/hr/probation', icon: IconHourglass },
      { label: 'Puantaj', to: '/hr/timesheets', icon: IconTable },
    ] },
    { title: 'İzin', items: [
      { label: 'İzin Kayıtları', to: '/hr/leaves', icon: IconCalendarEvent },
      { label: 'İzin Bakiyeleri', to: '/hr/leave-balances', icon: IconScale },
      { label: 'Alacak İzin', to: '/hr/credit-leaves', icon: IconClockPlus },
      { label: 'İzin Türleri', to: '/hr/leave-types', icon: IconTags },
    ] },
    { title: 'Tanımlar', items: [
      { label: 'Görev Tanımları', to: '/hr/job-descriptions', icon: IconBriefcase },
      { label: 'Devam Kodları', to: '/hr/attendance-codes', icon: IconLetterCase },
    ] },
  ],
  'hr-manager': [
    { title: 'Genel', items: [{ label: 'Dashboard', to: '/hr-manager', icon: IconLayoutDashboard }] },
    { title: 'Personel', items: [
      { label: 'Tüm Çalışanlar', to: '/hr-manager/employees', icon: IconUsers },
      { label: 'Doğum Günleri', to: '/hr-manager/birthdays', icon: IconCake },
      { label: 'Deneme Süresi', to: '/hr-manager/probation', icon: IconHourglass },
      { label: 'Puantaj Durumu', to: '/hr-manager/timesheets', icon: IconCalendarStats },
    ] },
    { title: 'Şirketler', items: [{ label: 'Şirket Profilleri', to: '/hr-manager/companies', icon: IconBuildings }] },
    { title: 'Sistem', items: [{ label: 'Giden E-postalar', to: '/hr-manager/mail-logs', icon: IconMail }] },
  ],
  accounting: [
    { title: 'Genel', items: [{ label: 'Dashboard', to: '/accounting', icon: IconLayoutDashboard }] },
    { title: 'Finans', items: [
      { label: 'Ödemeler', to: '/accounting/payments', icon: IconCash },
      { label: 'Banka Talimatı', to: '/accounting/payments/bank-file', icon: IconBuildingBank },
      { label: 'Şirketler', to: '/accounting/companies', icon: IconBuildings },
    ] },
    { title: 'Personel', items: [
      { label: 'Çalışanlar', to: '/accounting/employees', icon: IconUsers },
      { label: 'Puantaj', to: '/accounting/timesheets', icon: IconTable },
    ] },
  ],
  advisor: [
    { title: 'Genel', items: [{ label: 'Dashboard', to: '/advisor', icon: IconLayoutDashboard }] },
    { title: 'Puantaj', items: [
      { label: 'Gelen Puantajlar', to: '/advisor/timesheets', icon: IconInbox },
      { label: 'Bordro Raporları', to: '/advisor/reports', icon: IconFileInvoice },
    ] },
  ],
}
/** Yalnızca Sistem Sahibi; §4.2 uyarınca panel menülerinin parçası değildir */
export const SYSTEM_MENU: MenuGroup = {
  title: 'Sistem yönetimi',
  items: [
    { label: 'Şirketler', to: '/companies', icon: IconClipboardText },
    { label: 'Kullanıcılar', to: '/users', icon: IconUserCog },
    { label: 'Roller', to: '/global-roles', icon: IconShieldLock },
    { label: 'Denetim Kayıtları', to: '/audit-logs', icon: IconHistory },
  ],
}
