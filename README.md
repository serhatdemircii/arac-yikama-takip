# Araç Yıkama Takip

Araçlarınızı plakasıyla kaydedin, yıkama günü yıkanan araçları işaretleyin; gün sonunda **yıkanmayan araçlar** yetkilinin telefonuna bildirim olarak gitsin, haftalık/aylık raporları görün.

- **Kamerayla kayıt** — Personel **Çek** düğmesine basıp plakanın fotoğrafını çeker; uygulama plakayı okur, kartta araç sahibini gösterir, **Yıkandı olarak işaretle** ile kaydeder. Okuma hatalıysa en yakın plakayı önerir ya da elle düzeltilir. **Fotoğraf hiçbir yerde saklanmaz**; yalnızca okunan plaka yazısı kullanılır.
- **Yıkayan personel** — Her kayıtta aracı kimin yıkadığı tutulur (varsayılan: giriş yapan personel, kartta değiştirilebilir; yetkili gün detayında düzeltebilir).
- **Bugün** — plakayı yazın (ör. `34abc`), öneriden seçin ya da Enter'a basın → "Yıkandı". Üstte `70 / 100 yıkandı` sayacı, altta yıkanmayanlar listesi (telefonla arama düğmesiyle).
- **Araçlar** — plaka, sahibi, telefon, yıkama günü (haftada birden fazla olabilir). Excel'den toplu yükleme (şablon uygulamada indirilebilir).
- **Raporlar** (yetkili) — günlük özet, araç bazında yıkanma oranı, kişiye göre toplam, sık aksatanlar, **personel** (kim kaç araç yıkadı, günlük ortalama, en yoğun gün). Excel indir, yazdır/PDF.
- **Ayarlar** (yetkili) — gün sonu bildirim saati (varsayılan 18:00), tatil günleri, kullanıcılar ve roller, bu cihazda bildirimleri açma.
- **Roller** — *Personel* giriş yapar ve araç işaretler (yalnızca bugünü). *Yetkili* her şeyi yapar, geçmiş günleri düzeltebilir, bildirim alır.

Telefona uygulama mağazası olmadan kurulur: Android'de Chrome → ⋮ → **Ana ekrana ekle**; iPhone'da Safari → Paylaş → **Ana Ekrana Ekle** (iPhone'da bildirimler yalnızca bu şekilde kurulunca çalışır, iOS 16.4+).

## Tablet sürümü (Android APK, internetsiz)

Tek bir Android tablet ya da telefonda, sunucusuz çalışır. Veriler yalnız o cihazda durur.

- Açılınca doğrudan **Bugün**. Personel **Yıkayan** listesinden kendini seçer (seçim hatırlanır), plakayı kamerayla çeker ya da yazar → **Yıkandı**.
- Araç ekleme, **Raporlar** ve **Ayarlar** **yönetici PIN'i** ile açılır (sağ üstte **Yönetici**). Uygulama arka plana geçince kendiliğinden kilitlenir. PIN ilk açılışta belirlenir.
- Gün sonu bildirimi belirlenen saatte **tablette** çıkar; dokununca o günün listesi açılır.
- **Ayarlar → Yedek al**: tüm veriler tek dosya olarak WhatsApp/e-posta/Drive ile gönderilir. **Yedekten yükle** ile yeni cihaza taşınır. Yedek 7 günden eskiyse Bugün ekranında hatırlatılır. PIN yedekte yoktur.

**APK'yı almak**
1. GitHub'da depo → **Settings → Secrets and variables → Actions → New repository secret**: adı `ANDROID_SIGNING_SEED`, değeri sizin belirleyeceğiniz en az 12 karakterlik bir parola. **Bu parolayı hiç değiştirmeyin**: uygulamanın imzası bundan üretilir; değişirse yeni sürüm eskisinin üzerine kurulamaz.
2. **Actions → APK oluştur → Run workflow** (kod her güncellendiğinde kendiliğinden de çalışır).
3. Depo ana sayfasında **Releases → Tablet uygulaması (APK)** → `YikamaTakip.apk` dosyasını tablette indirin, açın; Android "bilinmeyen kaynaklardan yükleme" izni isterse verin. Kamera ve bildirim izinlerine **İzin ver** deyin.
4. Güncelleme: aynı şekilde yeni APK'yı indirip kurun; veriler korunur.

Geliştirme: `npm run build:tablet` (Node 24 gerekir) web uygulamasını yerel modda derleyip `web/android` projesine kopyalar.

## Demo

Firebase ayarı olmadan çalıştırıldığında uygulama **demo modunda** açılır (demo'da plaka okuma tarayıcının içinde yapılır): 100 örnek araç ve 9 haftalık geçmiş kayıt tarayıcıda oluşturulur, "Yetkili olarak gir" / "Personel olarak gir" düğmeleriyle girilir. Ayarlar'daki **Gün sonu bildirimini şimdi dene** düğmesi bildirimi hemen gösterir.

```
npm install
npm run build:demo        # web/dist içinde demo sürümü
npx -w web vite preview   # http://localhost:4173
```

## Gerçek kurulum (Firebase)

1. **Firebase projesi** — <https://console.firebase.google.com> → Proje ekle. Proje ayarlarında konum olarak Avrupa'yı (ör. `eur3`) seçin.
2. **Blaze planı** — Gün sonu bildirimi zamanlanmış bir fonksiyonla çalışır; bunun için "Kullandıkça öde" planı gerekir. 100 araçlık kullanım ücretsiz kotanın içinde kalır; bütçe uyarısı (ör. 1 $) koymanız önerilir.
3. **Hizmetleri açın** — Authentication → E-posta/Şifre; Firestore Database (üretim modu, `eur3`); Cloud Messaging.
   Kamerayla plaka okuma için Google Cloud konsolunda aynı projede **Cloud Vision API**'yi etkinleştirin (APIs & Services → Library → "Cloud Vision API" → Enable). Ayda ilk 1000 okuma ücretsizdir, sonrası her 1000 okuma için ~1,5 $; günde ~100 okuma ayda ~3000 eder, yani ayda yaklaşık 3 $.
4. **Web uygulaması ekleyin** — Proje ayarları → Uygulama ekle → Web. Verilen değerleri `web/.env.example`'ı `web/.env` olarak kopyalayıp doldurun. Cloud Messaging → Web Push sertifikaları → **Anahtar çifti oluştur** → `VITE_FIREBASE_VAPID_KEY`.
5. **Proje kimliği** — `.firebaserc` içindeki `arac-yikama-takip` değerini kendi proje kimliğinizle değiştirin.
6. **Yayınlayın**
   ```
   npm install
   npx firebase login
   npm run deploy
   ```
   Uygulama `https://<proje-kimliği>.web.app` adresinde açılır.
7. **İlk yetkili** — Firebase konsolu → Proje ayarları → Hizmet hesapları → Yeni özel anahtar oluştur (JSON dosyasını kimseyle paylaşmayın, depoya koymayın):
   ```
   GOOGLE_APPLICATION_CREDENTIALS=./servis-hesabi.json GCLOUD_PROJECT=<proje-kimliği> \
     npm run create-admin -- yetkili@firma.com GüçlüBirŞifre "Ad Soyad"
   ```
   Diğer kullanıcıları uygulamada **Ayarlar → Kullanıcı ekle** ile oluşturun.
8. **Bildirim** — Yetkili telefonda uygulamayı ana ekrana ekleyip açar, **Ayarlar → Bu cihazda bildirimleri aç** der ve izin verir.

## Geliştirme

| Komut | Ne yapar |
|---|---|
| `npm test` | İş kuralları ve ekran testleri |
| `npm run test:rules` | Firestore güvenlik kuralları (emülatör, Java gerekir) |
| `npm run test:functions` | Gün sonu bildirimi ve kullanıcı yönetimi (emülatör) |
| `npm run test:e2e` | Tarayıcıda uçtan uca deneme (emülatör + Playwright) |
| `npm run test:all` | Hepsi |

Yapı: `shared/` iş kuralları (plaka, takvim, raporlar, Excel ayrıştırma) · `functions/` gün sonu bildirimi ve kullanıcı oluşturma · `web/` uygulama (React, PWA) · `firestore.rules` yetkiler. Tasarım: `docs/superpowers/specs/`.

Kişisel veriler (ad, telefon) yalnızca giriş yapmış kullanıcılara açıktır; KVKK kapsamında aydınlatma metninizi araç sahiplerine iletmeyi unutmayın.
