# Telefon uygulaması (1 yönetici + 6 yıkayıcı, ortak veri) — tasarım

## Amaç
Herkes kendi Android telefonuna aynı uygulamayı kurar; veriler Firebase'de ortaktır. Giriş yapan kişinin rolüne göre ekranlar açılır; uygulama içinde kilit/PIN yoktur. Kredi kartı (Blaze) gerekmez.

## Roller
- **Yönetici (ilk kaydolan, sonra Ayarlar'dan atanabilir):** Bugün (işaretle, geri al, yıkayanı düzelt), Araçlar (ekle/düzenle/pasif/Excel), Raporlar, Ayarlar (personel hesapları, kontrol listesi, tatiller, bildirim saati). Gün sonu bildirimi yalnız yöneticilere.
- **Yıkayıcı:** yalnız Bugün: liste (plaka + sahip adı), 📷 plaka, kontrol listesi + km, "Yıkandı"; kendi işaretini aynı gün geri alabilir. Göremez: Araçlar, telefon numaraları, Raporlar, Ayarlar, geçmiş günler. Yıkayan otomatik kendisidir (seçim yok).

## Kartsız (Spark) çalışma
- Cloud Functions kullanılmaz.
- İlk yönetici: girişte "İlk kurulum: yönetici hesabı oluştur" (yalnız hiç yönetici yokken; `meta/setup` herkese okunur). Kurallar yalnız `meta/setup` yokken kendi hesabını yönetici yapmaya izin verir.
- Personel hesabı: yönetici uygulamada ad/e-posta/şifre girer; ikinci bir Firebase oturumu (yöneticinin oturumu kapanmaz) ile hesap açılır, yönetici `users` ve `washers` belgelerini yazar.
- Rol değiştirme: yönetici `users/{uid}.role` alanını yazar (kurallar izin verir).
- Plaka/km okuma telefonda (tesseract), sunucu yok.
- Gün sonu bildirimi: GitHub Actions zamanlanmış iş (İstanbul 15:00–23:30 arası her 30 dk), hizmet hesabıyla mevcut `runEndOfDay` mantığını çalıştırır; yönetici telefonlarına FCM ile gönderir. Gecikme ≤ ~30 dk + GitHub gecikmesi.
- Firestore kuralları: `firestore.rules` değişince GitHub iş akışı hizmet hesabıyla yalnız kuralları yayınlar.

## Uygulama (Android)
- Aynı Android projesi, `build:app` (Firebase modu, VITE_NATIVE=1, servis çalışanı yok). Paket adı değişmez (com.yikamatakip.tablet) — mevcut kurulumun üzerine güncellenir.
- Oturum telefonda kalıcı (indexedDB), Firestore çevrimdışı önbellek açık: internet kısa kesilse de işaretleme sürer.
- Bildirim: @capacitor/push-notifications; jeton `users/{uid}.fcmTokens`'a yazılır; dokununca ilgili gün açılır. `google-services.json` yoksa bildirim kaydı yapılmaz (uygulama yine çalışır).
- Geri tuşu: önceki sayfa / uygulamadan çık.

## Kullanıcının yapacakları (Firebase konsolu)
1. Authentication → E-posta/Şifre aç. 2. Firestore Database oluştur (eur3). 3. Android uygulaması ekle (com.yikamatakip.tablet) → App ID ekran görüntüsü. 4. Hizmet hesabı anahtarı → GitHub gizli `FIREBASE_SERVICE_ACCOUNT`.

## Kararlar (benim)
- Telefon numaraları yıkayıcıdan arayüzde gizlenir; Firestore kuralları alan gizleyemediği için teknik bilgisi olan biri veritabanından okuyabilir (kabul edilen risk; gerekirse ayrı koleksiyona taşınır).
- İlk yönetici kurulum penceresi: kuruluştan önce başkası uygulamayı bulup yönetici olabilir; kurulum hemen yapılınca risk düşük.
- Tablet (yerel) modu kodda kalır (VITE_LOCAL web derlemesi) ama APK artık telefon uygulamasıdır.
- GitHub zamanlanmış işler 60 gün depo hareketsizliğinde durur; README'de not.

## Hedef dışı
iPhone uygulaması, hesap silme/devre dışı bırakma (rol kaldırma ile erişim kesilir: Ayarlar'da "Erişimi kaldır").
