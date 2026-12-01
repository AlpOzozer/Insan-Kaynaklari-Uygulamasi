/** ISO ülke kodu + arama kodu. Aynı kodu paylaşan ülkeler listede tek seçenek olur. */
const COUNTRIES =
  'TR90 US1 CA1 RU7 KZ7 EG20 ZA27 GR30 NL31 BE32 FR33 ES34 HU36 IT39 RO40 CH41 AT43 GB44 DK45 SE46 NO47 PL48 DE49 PE51 MX52 CU53 AR54 BR55 CL56 CO57 VE58 MY60 AU61 ID62 PH63 NZ64 SG65 TH66 JP81 KR82 VN84 CN86 IN91 PK92 AF93 LK94 MM95 IR98 SS211 MA212 DZ213 TN216 LY218 SN221 NG234 GH233 CM237 SD249 ET251 SO252 KE254 TZ255 UG256 PT351 LU352 IE353 IS354 AL355 MT356 CY357 FI358 BG359 LT370 LV371 EE372 MD373 AM374 BY375 UA380 RS381 ME382 XK383 HR385 SI386 BA387 MK389 CZ420 SK421 LB961 JO962 SY963 IQ964 KW965 SA966 YE967 OM968 PS970 AE971 IL972 BH973 QA974 MN976 NP977 TJ992 TM993 AZ994 GE995 KG996 UZ998 BD880 HK852 TW886'

export const DEFAULT_CODE = '+90'
const names = new Intl.DisplayNames(['tr'], { type: 'region' })
const byCode = new Map<string, string[]>()
for (const c of COUNTRIES.split(' ')) {
  const code = `+${c.slice(2)}`
  byCode.set(code, [...(byCode.get(code) ?? []), names.of(c.slice(0, 2)) ?? c.slice(0, 2)])
}
/** Türkiye ilk sırada, diğerleri ada göre */
export const COUNTRY_CODES = [...byCode]
  .map(([value, n]) => ({ value, label: `${n.join(' / ')} (${value})` }))
  .sort((a, b) => Number(b.value === DEFAULT_CODE) - Number(a.value === DEFAULT_CODE) || a.label.localeCompare(b.label, 'tr'))

/** E.164: ülke kodu dahil en fazla 15 hane */
const maxLength = (code: string) => (code === DEFAULT_CODE ? 10 : 15 - (code.length - 1))

/** Yalnızca rakam; yapıştırılan ülke kodu ve baştaki 0 atılır */
export function phoneDigits(s: string, code: string) {
  let d = s.replace(/\D/g, '')
  if (code === DEFAULT_CODE) {
    if (d.length >= 12) d = d.replace(/^(00)?90/, '')
    d = d.replace(/^0+/, '')
  } else if (/^\s*(\+|00)/.test(s)) d = d.replace(/^00/, '').replace(new RegExp(`^${code.slice(1)}`), '')
  return d.slice(0, maxLength(code))
}
export function phoneError(code: string, number: string): string | null {
  if (!number) return null
  if (!byCode.has(code)) return 'Ülke kodu seçin'
  if (!/^\d+$/.test(number)) return 'Yalnızca rakam girin'
  if (code === DEFAULT_CODE) return /^[1-9]\d{9}$/.test(number) ? null : '10 haneli olmalı (ör. 5XX XXX XX XX)'
  return number.length >= 4 && number.length <= maxLength(code) ? null : `4–${maxLength(code)} haneli olmalı`
}
export const joinPhone = (code: string, number: string) => (number ? `${code} ${number}` : '')
/** Kayıtlı metni ayırır; kodsuz eski kayıtlar Türkiye sayılır */
export function splitPhone(phone: string) {
  const [first, ...rest] = phone.trim().split(/\s+/)
  if (byCode.has(first) && rest.length) return { countryCode: first, phoneNumber: phoneDigits(rest.join(''), first) }
  return { countryCode: DEFAULT_CODE, phoneNumber: phoneDigits(phone, DEFAULT_CODE) }
}
