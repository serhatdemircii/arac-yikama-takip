# Yıkama Fotoğrafı Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Zorunlu yıkama fotoğrafı, yönetici görüntüleme, 90 günde silme.
**Spec:** docs/superpowers/specs/2026-12-20-yikama-fotografi-design.md

## Global Constraints
- Fotoğraf data URL `data:image/jpeg;base64,...`, < 250 000 karakter; `fotolar/{date}_{plateNorm}` alanları: data, date, dayKey, plateNorm, by, at.
- Visit'e yalnız `hasPhoto: true`. Varsayılan saklama 90 gün (`settings.photoRetentionDays`, 7–365).

## Review Focus
- Personel başkasının fotoğrafını okuyamaz; başkası adına / geçmiş güne yazamaz.
- Geri al: fotoğraf da silinir (kurala takılmadan).
- Çok büyük fotoğraf: küçültme yine sığdıramazsa anlaşılır hata, kayıt yapılmaz.
- Süresi dolmuş fotoğraf açılınca "Fotoğraf saklama süresi dolduğu için silindi." gösterilir.
- Yerel (tablet) sürüm etkilenmez.

### Task 1: Kurallar (`firestore.rules`, rules test) — RED → GREEN, commit.
### Task 2: Sunucu temizliği (`functions/src/photoCleanup.ts` `runPhotoCleanup(db, now): Promise<{ deleted: number }>`, gunSonu çağırır, test) — RED → GREEN, commit.
### Task 3: Web
- `web/src/lib/washPhoto.ts` `washPhoto(file: Blob): Promise<string>` (960/0.6, sonra 720/0.5; canvas yoksa FileReader); `store.ts` WashDetails `photo?: string`, Visit `hasPhoto?`, DataStore `loadPhoto?(date, plateNorm): Promise<string | null>`, Settings `photoRetentionDays?`.
- firebaseStore: writeVisit fotolar yazar/siler; loadPhoto. demoStore: bellek içi.
- WashCheckSheet adımı; DayView fotoğraf düğmesi + modal; Settings saklama süresi; test-utils completeWashCheck fotoğraf yükler.
- Testler: tamamla fotoğrafsız kapalı; fotoğrafla kaydedilir; yönetici görür; personel düğme görmez; ayar kaydedilir; store-test (gerçek kurallar). → GREEN, commit, push.
