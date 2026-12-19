# Tablet sürümü (APK) Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Mevcut web uygulamasını internetsiz, tek cihazda çalışan bir Android APK'ya dönüştürmek.
**Architecture:** `local` DataStore (cihazda kalıcı), PIN ile yönetici kilidi, yıkayan seçimi, Capacitor ile Android paketi; yerel bildirim/paylaşım ince bir `native.ts` katmanında.
**Tech Stack:** Capacitor (core, android, local-notifications, filesystem, share, app), React, Vitest, GitHub Actions.
**Spec:** docs/superpowers/specs/2026-12-19-tablet-apk-design.md

## Global Constraints
- Tüm metinler Türkçe; "Yıkandı/yıkanmadı" dili. Bildirim başlığı `NOTIFY_TITLE`, gövdesi `notificationBody`.
- Web/Firebase sürümünün davranışı ve testleri değişmez.
- İmza anahtarı ve parolaları depoya girmez.

## Review Focus
1. PIN unutuldu / yanlış PIN → kilit açılmaz, veri kaybı yok; yedekten dönüş yolu var.
2. Yedek dosyası bozuk/başka dosya → içe aktarma reddedilir, mevcut veri bozulmaz. Test: Task 2.
3. Yıkayan seçilmeden işaretleme → engellenir ve ne yapılacağı söylenir. Test: Task 3.
4. Tatil günü / hiç beklenen araç olmayan gün → bildirim planlanmaz. Test: Task 1.
5. Uygulama güncellemesi → veri korunur (sabit imza, aynı appId). Task 5'te CI ile doğrulanır.

---

### Task 1: Gün sonu bildirim planı (shared)
**Files:** Create `shared/src/localNotify.ts`; Test `shared/test/localNotify.test.ts`
**Produces:** `planEndOfDay(input: { vehicles: Vehicle[]; visits: Visit[]; holidays: string[]; notifyTime: string; now: Date; days?: number }): { id: number; at: Date; date: string; body: string }[]` — bugünden başlayarak `days` (varsayılan 7) gün; saati geçmiş gün, tatil ve beklenen aracı olmayan gün atlanır; `id = dayKey`; saat İstanbul (UTC+3).
- [ ] Testler: bugünün metni gerçek ziyaretlerle; yarın tümü yıkanmadı; saati geçmiş bugün atlanır; tatil atlanır; beklenen araç yoksa atlanır.

### Task 2: Yerel veri katmanı
**Files:** Create `web/src/data/localStore.ts`, `web/src/data/backup.ts`; Modify `web/src/data/store.ts`, `createStore.ts`; Test `web/src/data/localStore.test.ts`
**Produces:** `createLocalStore(opts: { persist: Persist; clock?: () => Date; ocr?: ... }): Promise<DataStore>` (`kind: 'local'`), `Persist { load(): Promise<string | null>; save(data: string): Promise<void> }`.
DataStore'a isteğe bağlı: `hasPin?()`, `setPin?(pin)`, `unlock?(pin): Promise<boolean>`, `lock?()`, `saveWasher?(w: Washer)`, `exportBackup?(): string`, `importBackup?(json: string): Promise<void>`, `watchLocal?(cb: (s: { currentWasher: string | null; lastBackupAt: string | null }) => void)`, `setCurrentWasher?(uid)`, `markBackedUp?()`.
- Kullanıcı her zaman `{ uid: 'tablet', name: 'Tablet', role: kilit açıksa 'admin' değilse 'staff' }`.
- [ ] Testler: boş başlar; kalıcılık (yeniden oluşturunca veri durur); PIN belirle/yanlış/doğru/kilitle; personel ekle/pasif; yedek al→yükle aynı veri, PIN yedekte yok; bozuk yedek reddedilir ve veri değişmez.

### Task 3: Tablet ekranları
**Files:** Create `web/src/pages/Setup.tsx`, `web/src/pages/PinSheet.tsx`, `web/src/pages/WasherPicker.tsx`; Modify `App.tsx`, `DayView.tsx`, `ScanSheet.tsx`, `Settings.tsx`, `Today.tsx`; Tests.
- İlk açılış (PIN yok): Kurulum ekranı (PIN iki kez + en az bir personel adı).
- Üst çubukta kilit düğmesi: PIN ile yönetici aç / kilitle. Uygulama gizlenince kilitlenir.
- Bugün: "Yıkayan: …" seçici; seçili değilken işaretleme düğmeleri "Önce yıkayanı seçin" der.
- Ayarlar (yerel): Personel bölümü (ekle, ad düzelt, pasif), Yedek al / Yedekten yükle, PIN değiştir; kullanıcı yönetimi ve push bölümü gizli.
- Bugün: son yedek 7+ gün önceyse hatırlatma.
- [ ] Testler: kurulum akışı; PIN'siz Raporlar sekmesi yok, PIN ile var; yıkayan seçilmeden işaretleme engelli, seçince kayıt o kişiye; personel ekle; yedek hatırlatması.

### Task 4: Cihaz köprüsü
**Files:** Create `web/src/lib/native.ts`, `web/src/lib/saveFile.ts`; Modify `exportXlsx.ts`, `Reports.tsx`, `main.tsx`, `App.tsx`; Test `web/src/lib/saveFile.test.ts`
- `saveFile(name, blob)`: cihazda Filesystem(Cache)+Share, web'de indirme. Excel ve yedek bunu kullanır. Cihazda "Yazdır" gizli.
- `filePersist()`: Filesystem `veri.json` (Directory.Data); web'de localStorage.
- Bildirim planı her değişimde `LocalNotifications` ile yeniden kurulur; dokununca `/gun/<tarih>`.
- Android geri tuşu: geri, kök sayfada uygulamadan çık.
- [ ] Test: web'de `saveFile` indirme bağlantısı oluşturur.

### Task 5: Android paketi ve APK düğmesi
**Files:** `capacitor.config.ts`, `android/` (üretilmiş), `web/vite.config.ts` (yerel derlemede PWA kapalı), `package.json` (`build:tablet`), `.github/workflows/apk.yml`, `README.md`
- appId `com.yikamatakip.tablet`, ad "Yıkama Takip"; CAMERA ve POST_NOTIFICATIONS, SCHEDULE_EXACT_ALARM izinleri.
- İmza: bu oturumda `keytool` ile anahtar; `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD` depo gizlisi.
- İş akışı: test → `build:tablet` → `cap sync` → `assembleRelease` → "tablet-son" sürüm sayfasına `YikamaTakip.apk`.
- [ ] Doğrulama: iş akışı GitHub'da başarıyla biter, APK indirilir ve `apksigner verify`/`aapt` ile paket adı ve imza kontrol edilir; yerel derleme tarayıcıda (Playwright) açılır, kurulum → işaretleme akışı çalışır.
