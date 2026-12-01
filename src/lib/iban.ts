const mod97 = (s: string) => {
  let r = 0
  for (const ch of s) r = Number(`${r}${Number.parseInt(ch, 36)}`) % 97
  return r
}
export const cleanIban = (s: string) => s.replace(/\s/g, '').toUpperCase()
export const isValidIban = (s: string) => {
  const i = cleanIban(s)
  return /^TR\d{24}$/.test(i) && mod97(i.slice(4) + i.slice(0, 4)) === 1
}
export const formatIban = (s: string) => cleanIban(s).replace(/(.{4})/g, '$1 ').trim()
/** Yalnızca demo verisi için: verilen 22 hanelik BBAN'a kontrol hanesi ekler */
export const makeIban = (bban: string) => `TR${String(98 - mod97(`${bban}TR00`)).padStart(2, '0')}${bban}`
