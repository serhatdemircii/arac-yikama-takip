# Yıkama Kontrol Listesi ve Km Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Yıkandı işaretlemesinden önce zorunlu kontrol maddeleri + km girişi; raporda km ve yapılanlar.
**Architecture:** `markArrived` isteğe bağlı `details {km, checks}` alır; tüm store'lar saklar. Yeni `WashCheckSheet` modalı DayView ve ScanSheet akışlarının ortak son adımı. Ayarlar'a kontrol listesi kartı.
**Tech Stack:** React 18, Vitest, Testing Library, tesseract.js (mevcut).
**Spec:** docs/superpowers/specs/2026-12-20-wash-checklist-design.md

## Global Constraints
- Arayüz Türkçe. Varsayılan maddeler: `['Silecek suyu', 'İçme suyu', 'İç yıkama', 'Dış yıkama']`.
- Km: tam sayı, 0 ≤ km ≤ 2_000_000. Fotoğraf saklanmaz.
- Mevcut testler yeşil kalmalı; firebase kuralları değişmez (ek alanlara zaten izin var).

## Review Focus
- Ayarlar'da bildirim saati kaydetmek kontrol listesini silmemeli (saveSettings birleştirir) → Task 1 testi.
- Eski yedek/veri (checklist ve km yok) sorunsuz açılmalı → Task 1 testi.
- Aynı araç iki kez işaretlenmeye çalışılırsa kontrol ekranı açılmamalı (zaten işaretli uyarısı) → Task 3 testi.
- Km "85.400" / "85 400" gibi binlik ayraçlı okunmalı → Task 2 testi.
- Önceki km'den düşük girişte onay reddedilirse kayıt yapılmamalı → Task 3 testi.

### Task 1: Veri modeli
**Files:** shared/src/types.ts, shared/src/index.ts (DEFAULT_CHECKLIST), web/src/data/{store,localStore,demoStore,firebaseStore}.ts, tests localStore.test.ts, demoStore.test.ts
**Interfaces (Produces):**
- `Visit` + `km?: number; checks?: string[]`
- `Settings { notifyTime: string; checklist: string[] }`; `saveSettings(s: Partial<Settings>)` birleştirir.
- `WashDetails { km: number; checks: string[] }`; `markArrived(date, plateNorm, uid, washer?, details?)`
- `lastKm?(plateNorm: string, beforeDate: string): number | null` (local, demo)
- `DEFAULT_CHECKLIST` from @ayt/shared
- [ ] Test: local markArrived details saklanır, yeniden açılınca durur; watchSettings eski veride DEFAULT_CHECKLIST verir; saveSettings({notifyTime}) checklist'i korur; lastKm en son önceki tarihi verir.
- [ ] RED → uygula → GREEN; demo aynı; firebase writeVisit km/checks yazar, toVisit okur, watchSettings checklist varsayılanı.
- [ ] Commit.

### Task 2: Km okuma
**Files:** shared/src/kmOcr.ts (+index), shared/test/kmOcr.test.ts
**Produces:** `extractKm(text: string): number | null`
- [ ] Test: `'ODO 85.400 km'`→85400, `'85 400'`→85400, `'TRIP 12.3\n123456'`→123456, `'abc'`→null, `'12345678'`→null.
- [ ] RED → uygula → GREEN → commit.

### Task 3: Kontrol ekranı ve akış
**Files:** web/src/pages/WashCheckSheet.tsx, DayView.tsx, ScanSheet.tsx, tests WashCheck.test.tsx (+ScanSheet/Tablet testleri güncelle)
**Consumes:** Task 1, 2. Modal başlığı "Yıkama kontrolü"; kutucuk etiketleri madde adları; km etiketi "Kilometre"; foto girdisi aria-label "Km fotoğrafı çek"; düğme "Yıkamayı tamamla".
- [ ] Test: plaka yazıp Enter → modal açılır; tüm kutular işaretlenmeden düğme disabled; km girince ve hepsi işaretliyse kaydeder, ziyaret km/checks içerir.
- [ ] Test: lastKm 90000 iken 85000 → onay sorusu; "Vazgeç" kayıt yapmaz.
- [ ] Test: zaten işaretli araç → modal açılmaz.
- [ ] Test: km fotoğrafı → readPlate metni → kutu dolar.
- [ ] ScanSheet "Yıkandı olarak işaretle" → "Kontrole geç", DayView kontrol ekranını açar.
- [ ] Commit.

### Task 4: Ayarlar, araç listesi, rapor
**Files:** web/src/pages/Settings.tsx (+test), Vehicles.tsx, web/src/lib/exportXlsx.ts (+test), Reports.tsx
**Produces:** `toVisitRows(visits: Visit[], vehicles: Vehicle[]): Sheet` başlık `['Tarih','Plaka','Sahibi','Yıkayan','Km','Yapılanlar']`
- [ ] Test: Ayarlar "Yıkama kontrol listesi" kartında madde ekle ("Yeni madde" / "Madde ekle") ve "Sil"; kaydedilir.
- [ ] Test: toVisitRows satırları; km yoksa boş.
- [ ] Araç listesinde lastKm varsa "Son km: 85.400".
- [ ] Commit; tablet derlemesi; push; CI.
