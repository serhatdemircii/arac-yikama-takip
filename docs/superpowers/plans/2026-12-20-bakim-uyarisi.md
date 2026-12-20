# Bakım Uyarısı Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Km'ye göre bakım yaklaşınca/geçince yöneticiye telefon bildirimi ve uygulamada bakım durumu.

**Architecture:** Saf hesap `shared/src/service.ts`; sunucu tarafı `functions/src/serviceCheck.ts` gün sonu işiyle aynı GitHub zamanlanmış işinde çalışır, `bakim/{plaka}` belgesine son km ve gönderilen uyarıyı yazar; web Ayarlar/Araç formu/Araçlar listesi.

**Tech Stack:** TypeScript, React, Firebase JS 11, firebase-admin 13, vitest + emulator.

**Spec:** docs/superpowers/specs/2026-12-20-bakim-uyarisi-design.md

## Global Constraints
- Varsayılanlar: aralık 10000 km, uyarı 1000 km.
- Bildirim yalnız `role == 'admin'` kullanıcıların `fcmTokens`'ına.
- `bakim` koleksiyonu: üyeler okur, istemci yazamaz.
- Tüm kullanıcı metinleri Türkçe. Depo herkese açık: iş kaydına plaka dışında kişisel veri yazılmaz.

## Review Focus
- Son bakım km'si girilmemiş araç: hiç bildirim yok, listede durum yazmaz.
- Bakım yapıldı girilince (sonraki km değişir) aynı araç yeniden uyarılabilir; aynı eşik iki kez bildirilmez.
- Okunan km eskisinden küçükse (yanlış okuma) son km geri gitmez.
- Pasif araç bildirim almaz.
- Yönetici jetonu yoksa iş hata vermez, durum yine yazılır.

---

### Task 1: Saf bakım hesabı
**Files:** Create `shared/src/service.ts`, `shared/test/service.test.ts`; Modify `shared/src/types.ts` (Vehicle'a `lastServiceKm?: number; serviceIntervalKm?: number`), `shared/src/index.ts`.
**Produces:**
- `DEFAULT_SERVICE_INTERVAL_KM = 10000`, `DEFAULT_SERVICE_WARN_KM = 1000`
- `type ServiceState = 'none' | 'ok' | 'soon' | 'due'`
- `serviceStatus(v: Pick<Vehicle,'lastServiceKm'|'serviceIntervalKm'>, km: number | null, cfg: { intervalKm: number; warnKm: number }): { state: ServiceState; nextKm?: number; remaining?: number }` — lastServiceKm yoksa 'none'; km yoksa remaining = nextKm − lastServiceKm.
- `shouldNotify(prev: { nextKm: number; level: 'soon'|'due' } | undefined, cur: { state: ServiceState; nextKm?: number }): boolean` — cur soon/due iken; prev yok, prev.nextKm farklı, ya da prev 'soon' ve cur 'due' ise true.
- `serviceMessage(plate: string, s: { state; remaining? }): string` — soon: `"{plate}: bakıma {n} km kaldı"`, due: `"{plate}: bakım zamanı geldi"`; n tr-TR biçimli.
- [ ] Testler (RED): none/ok/soon(=warn sınırı dahil)/due(=0 dahil), araca özel aralık, shouldNotify dört durumu, mesajlar. → `npx vitest run shared/test/service.test.ts` FAIL
- [ ] Uygula, GREEN, commit.

### Task 2: Sunucu kontrolü + iş
**Files:** Create `functions/src/serviceCheck.ts`, `functions/test/serviceCheck.test.ts`; Modify `functions/src/gunSonu.ts` (main ikisini de çalıştırır, sonuçları yazar), `functions/test/helpers.ts` (clearAll'a 'bakim'), `.github/workflows/gun-sonu.yml` (cron `*/30 4-20 * * *`, açıklama).
**Produces:** `runServiceCheck(db, messaging: Messenger, now: Date): Promise<{ notified: number }>`
- settings/app'ten `serviceIntervalKm`/`serviceWarnKm` (yoksa varsayılan); aktif araçlar; dayKey ≥ dün (Ruling: 7 gün yerine 1 gün — Spark günlük okuma kotası; iş yarım saatte bir çalıştığı için yeterli) yıkamalar; her plaka için `bakim/{plaka}.km` = max(eski, yeni km'ler); durum hesapla; `shouldNotify` ise yöneticilere tek multicast (body = mesajlar `\n` ile; title `Bakım uyarısı`; data url `/araclar`) ve `notified: { nextKm, level }` yaz. Geçersiz jetonları siler (endOfDay ile aynı).
- [ ] Testler (RED, emulator): yaklaşınca bir kez gönderir, ikinci çalıştırmada göndermez; due'ya geçince tekrar gönderir; lastServiceKm yoksa göndermez ama km yazar; küçük km son km'yi düşürmez; pasif araç gönderilmez; personel jetonu kullanılmaz. → `npm run test:functions` FAIL
- [ ] Uygula, GREEN, commit.

### Task 3: Kurallar
**Files:** Modify `firestore.rules` (`match /bakim/{plate} { allow read: if member(); }`), `rules-test/firestore.rules.test.ts`.
- [ ] Test: üye okur, giriş yapmamış okuyamaz, yönetici dahil kimse yazamaz → FAIL → kural → `npm run test:rules` PASS, commit.

### Task 4: Web
**Files:** Modify `web/src/data/store.ts` (Settings'e `serviceIntervalKm: number; serviceWarnKm: number`), `firebaseStore.ts` (watchSettings varsayılanları; `watchLastKms` = `bakim` koleksiyonundan km), `demoStore.ts`/`localStore.ts` varsayılanları; Create `web/src/pages/ServiceCard.tsx` (Ayarlar: "Bakım uyarısı", iki sayı alanı "Bakım aralığı (km)", "Kaç km kala uyarılsın", Kaydet); `VehicleForm.tsx` ("Son bakım km'si", "Bu araca özel bakım aralığı (km)" boş bırakılabilir); `Vehicles.tsx` (durum satırı: soon "Bakıma N km kaldı", due kırmızı "Bakım zamanı geçti"; yönetici için "Bakım yapıldı" düğmesi → km sorusu modal, varsayılan son km → saveVehicle lastServiceKm); test dosyaları `VehicleForm.test.tsx`, `Vehicles.test.tsx`, `Settings.test.tsx`.
- [ ] Testler (RED): form alanları kaydedilir; listede soon/due metinleri; "Bakım yapıldı" lastServiceKm'yi günceller; ayar kartı kaydeder. → `npm test` FAIL
- [ ] Uygula, `npm test` + `tsc` GREEN, commit, push.
