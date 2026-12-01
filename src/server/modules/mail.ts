import { base, live, nowISO, store } from '../db'
import { ApiError, mutation, query } from '../http'

/** Tarayıcı içi sunucu SMTP bağlantısı kuramaz; mod her zaman `log`dur (§5.12 varsayılanı). */
export const mailConfig = { mode: 'log' as const, smtpHost: '', smtpPort: 587, from: 'ik@ornek.test', redirectTo: '' }

export function sendMail(i: { to: string[]; cc?: string[]; subject: string; body: string; createdByName: string; relatedType?: string; relatedUuid?: string }) {
  store.db.mailLogs.push({
    ...base(), toAddresses: i.to, ccAddresses: i.cc ?? [], subject: i.subject, bodyText: i.body, status: 'LOGGED', mode: 'log',
    relatedType: i.relatedType, relatedUuid: i.relatedUuid, createdByName: i.createdByName, sentAt: nowISO(),
  })
}

export const mailLogs = {
  list: query((c) => {
    c.require('mail-logs:list')
    return live(store.db.mailLogs).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }),
  config: query((c) => {
    c.require('mail-logs:list')
    return mailConfig
  }),
  test: mutation('Test e-postası', (c, to: string) => {
    c.require('mail-logs:test')
    if (!/^\S+@\S+\.\S+$/.test(to)) throw new ApiError('Geçerli bir e-posta adresi girin.')
    sendMail({ to: [to], subject: 'Test e-postası', body: 'Bu bir test e-postasıdır. Log modunda gerçek gönderim yapılmaz.', createdByName: c.s.name, relatedType: 'Test' })
  }),
}
