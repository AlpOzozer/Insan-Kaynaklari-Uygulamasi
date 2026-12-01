# İnsan Kaynakları ve Puantaj Uygulaması

Ürün kapsam dokümanına (depoda yer almaz) göre geliştirilmiş React 19 + TypeScript uygulaması.

```
npm install
npm run dev      # http://localhost:5173
npm test         # iş kuralları, API ve dosya ayrıştırma testleri
npm run build
```

Giriş ekranındaki demo hesaplarına tıklamak yeterlidir (hepsinin şifresi `demo1234`). Veriler kurgusaldır ve yalnızca tarayıcıda (IndexedDB) tutulur; giriş ekranından sıfırlanabilir.

## Mimari

| Klasör | İçerik |
| --- | --- |
| `src/server/rules` | Saf iş kuralları: maaş formülü §9.2, PDKS §9.3, izin md.53 §9.4, deneme süresi §9.5, tatiller |
| `src/server/modules` | API modülleri: yetki kontrolü, durum makinesi, izin ↔ puantaj senkronu, ödeme üretimi |
| `src/server/seed.ts` | Demo verisi ve varsayılan devam kodları / izin türleri |
| `src/features/<modül>` | Sayfalar ve `queries.ts` |
| `src/routes` | TanStack Router dosya tabanlı rotalar (`routeTree.gen.ts` otomatik üretilir) |
| `src/lib/auth` | Yetki matrisi, panel yönlendirme, rota korumaları |

Projede dokümandaki Elysia/Prisma backend'i bulunmadığı için `src/server` tarayıcı içinde çalışan bir API'dir. Ekranlar hesap yapmaz, yalnızca `api.*` çağırır; gerçek backend'e geçişte `src/server/index.ts` içindeki `api` nesnesinin yerini Eden istemcisi alır.

**Bu hâliyle üretime uygun değildir:** yetki kontrolü de veriler de tarayıcıdadır, kullanıcılar arasında paylaşılmaz ve güvenlik sağlamaz. Gerçek kişisel veri girmeyin.

## Dokümanda açık kalan konularda yapılan varsayımlar (§11.5)

1. `R` günlerinin tamamı kesintidir (formül §9.2).
2. Devamsız gün boş + bayraklı gelir; E / Ü / M kararını İnsan Kaynakları verir.
3. `Ç`, çıkış gününden sonraki günlere yazılır; çıkış günü çalışılmış sayılabilir.
4. BES önerisi net maaşın %3'ü, icra net maaşın 1/4'üdür.
5. Dini bayramlar `rules/holidays.ts` içinde 2026–2027 için sabittir. 2027 tarihleri resmî takvimle doğrulanmalıdır.
6. `P` ve `K` tam çalışma, `Y` yarım gün kesintidir. Yeni tanımlanan özel kodlar maaş formülünü değiştirmez.
7. Banka CSV sütunları örnektir (`features/payments/bank-file.ts`).
8. Şubat'ta formüldeki 30'un tamamı (günlük ücret dahil) ayın gün sayısıyla değişir.
9. İzin gününden Pazar ve resmî tatiller düşülür.
10. Perkotek sütun adları örnek dosya olmadığından başlık eşleştirmesiyle bulunur (`lib/excel.ts`).
11. "Bordro son günü", şirket maaş gününden bir önceki gün kabul edilir.
12. E-posta yalnızca `log` modundadır.
