# Tablet sürümü (APK, internetsiz) — tasarım

## Amaç
İşletme Firebase kurmadan, yıkama noktasındaki **tek bir Android tablet/telefon** üzerinde uygulamayı kullanmak istiyor (1 yönetici, 6 personel aynı cihazı kullanır). Kullanıcı A seçeneğini seçti: veriler yalnız cihazda, sunucu yok.

## Hedefler
- Android APK; GitHub Actions ile derlenir, kullanıcı indirip kurar. Güncellemeler verinin üzerine kurulur (sabit imza anahtarı).
- Açılınca doğrudan **Bugün**; giriş/şifre yok.
- **Yönetici PIN'i** (4 hane): araç ekleme/düzenleme, Raporlar, Ayarlar yalnız PIN ile açılır. İlk açılışta PIN belirlenir. Uygulama arka plana gidince ya da "Kilitle" ile kilitlenir.
- **Personel listesi** Ayarlar'da (ekle / adını düzelt / pasif yap). Bugün ekranında **"Yıkayan"** seçimi: seçilen kişi hatırlanır, kamera ve yazarak işaretlemede kullanılır; onay kartında değiştirilebilir. Yıkayan seçilmeden işaretlenemez.
- Plaka okuma cihazda, internetsiz (mevcut Tesseract dosyaları uygulamayla gelir). Fotoğraf saklanmaz.
- **Gün sonu bildirimi** cihazda yerel bildirim olarak, ayarlanan saatte: aynı metin ("Bugün N araç yıkanmadı (a/e yıkandı)."). Dokununca o günün listesi açılır. Tatilde bildirim yok.
- **Yedek**: Ayarlar → "Yedek al" (tek JSON dosyası, Android paylaş menüsüyle WhatsApp/e-posta/Drive) ve "Yedekten yükle". Son yedek 7 günden eskiyse Bugün ekranında hatırlatma. Excel raporları da paylaş menüsüyle.

## Hedef dışı
- Cihazlar arası eşitleme, uzaktan bildirim, iPhone/iPad.

## Yaklaşımlar
1. **Capacitor ile mevcut web uygulamasını sarmak + yerel veri katmanı (seçilen).** Tüm ekranlar ve testler korunur; yeni `local` veri katmanı mevcut `DataStore` arayüzünü uygular. Yerel bildirim, dosya paylaşma, geri tuşu için Capacitor eklentileri.
2. Yerel (Kotlin) uygulama yazmak — her şeyi baştan yazmak; reddedildi.
3. PWA'yı tablete "ana ekrana ekle" ile kurmak — kullanıcı APK istedi; ayrıca gün sonu bildirimi sunucusuz zamanlanamaz.

## Kararlar (benim kararım olarak işaretli olanlar kullanıcıya bildirildi)
- Veri, cihazın uygulama klasöründe tek dosya (`veri.json`); tarayıcıda (test/önizleme) localStorage.
- Bildirimler her veri değişiminde ve açılışta önümüzdeki 7 gün için yeniden planlanır: bugünün metni gerçek sayılarla, sonraki günler "hiç işaretlenmemiş" varsayımıyla (uygulama hiç açılmazsa doğru sayı budur).
- PIN düz metin tutulmaz (SHA-256 + tuz). Unutulursa: uygulama verisi silinmeden PIN sıfırlanamaz; yedekten dönüş mümkün (yedekte PIN yok).
- Yedek dosyası PIN içermez; içe aktarma mevcut veriyi değiştirir (onay sorulur).
- İmza anahtarı bu oturumda üretilip GitHub depo gizlilerine eklenir; depoya yazılmaz.
- Web/Firebase sürümü aynen kalır (`VITE_LOCAL=1` yalnız tablet derlemesinde).
