# Araç Yıkama Takip

Araçlarınızı plakasıyla kaydedin, yıkama günü yıkanan araçları işaretleyin; gün sonunda **yıkanmayan araçlar** yetkilinin telefonuna bildirim olarak gitsin, haftalık/aylık raporları görün.

- **Kamerayla kayıt** — Personel **Çek** düğmesine basıp plakanın fotoğrafını çeker; uygulama plakayı okur, kartta araç sahibini gösterir, **Yıkandı olarak işaretle** ile kaydeder. Okuma hatalıysa en yakın plakayı önerir ya da elle düzeltilir. **Fotoğraf hiçbir yerde saklanmaz**; yalnızca okunan plaka yazısı kullanılır.
- **Yıkayan personel** — Her kayıtta aracı kimin yıkadığı tutulur (personel kendi adına işaretler; yönetici başkası adına işaretleyebilir ve gün detayında düzeltebilir). Yıkamayı tamamlamadan önce kontrol maddeleri (silecek suyu, içme suyu, iç/dış yıkama) işaretlenir ve km girilir.
- **Bugün** — plakayı yazın (ör. `34abc`), öneriden seçin ya da Enter'a basın → "Yıkandı". Üstte `70 / 100 yıkandı` sayacı, altta yıkanmayanlar listesi (telefonla arama düğmesiyle).
- **Araçlar** — plaka, sahibi, telefon, yıkama günü (haftada birden fazla olabilir). Excel'den toplu yükleme (şablon uygulamada indirilebilir).
- **Raporlar** (yetkili) — günlük özet, araç bazında yıkanma oranı, kişiye göre toplam, sık aksatanlar, **personel** (kim kaç araç yıkadı, günlük ortalama, en yoğun gün). Excel indir, yazdır/PDF.
- **Ayarlar** (yetkili) — gün sonu bildirim saati (varsayılan 18:00), tatil günleri, kullanıcılar ve roller, bu cihazda bildirimleri açma.
- **Roller** — *Personel* giriş yapar ve araç işaretler (yalnızca bugünü). *Yetkili* her şeyi yapar, geçmiş günleri düzeltebilir, bildirim alır.

## Telefon uygulaması (Android, 1 yönetici + personel)

Her çalışan uygulamayı kendi Android telefonuna kurar ve **telefon numarası + şifresiyle** girer (SMS yok, ücretsiz); veriler Firebase'de (kartsız, ücretsiz plan) ortak tutulur.

- **Yönetici** her şeyi görür: Bugün (yıkanan/yıkanmayan, telefonla arama), geçmiş günler, Araçlar, Raporlar, Ayarlar; personel hesaplarını açar ve kapatır; gün sonu bildirimini alır.
- **Personel** yalnız **Bugün**'ü görür: plakayı çeker ya da yazar, kontrol maddelerini işaretler, km'yi girer → **Yıkamayı tamamla**. Yalnız kendi bugünkü işaretini geri alabilir; araç sahibi telefonlarını görmez.
- **İlk kurulum**: uygulama ilk açılışta **İlk kurulum: yönetici hesabı oluştur** düğmesini gösterir; yönetici hesabı açılınca bu düğme bir daha çıkmaz. Personeli **Ayarlar → Kullanıcı ekle** ile ad, telefon numarası ve geçici şifreyle açarsınız (şifreyi kişiye siz verirsiniz).
- **Şifre unutulursa** (yönetici dahil): GitHub'da **Settings → Secrets and variables → Actions** → `YENI_SIFRE` gizlisine yeni şifreyi yazın, sonra **Actions → Şifre sıfırla → Run workflow** → kişinin telefon numarasını girin. Depo herkese açık olduğu için şifre hiçbir sayfada gösterilmez.
- **Günü belirsiz araç**: Yıkama günü seçmeden de araç kaydedilir (Excel'de gün sütunu boş da olabilir). Bu araç günlük "yıkanmayan" listesine girmez; yönetici o gün atarsa personelin listesine düşer, plakası çekilince her gün yıkanabilir.
- **Araç silme**: Araçlar'da **Seç** → araçları işaretle (ya da **Tümünü seç**) → **Seçilenleri sil**; tek araç için Düzenle → **Aracı sil**. Geçmiş yıkama kayıtları raporlarda kalır. Yalnız yönetici.
- **Günlük araç atama**: Yönetici gün ekranında **Araç ata** ile personeli seçip o günün yıkanmamış araçlarını atar (her gün yeniden; kalıcı değil). Personel Bugün'de "Bana atanan araçlar" ve "Atanmamış" listelerini görür, başkasına atananları görmez; yıkadıkça listeden düşer. Atama yapılmamış günde herkes bütün araçları görür.
- **Yıkama fotoğrafı**: Yıkama kontrolünde yıkanmış aracın fotoğrafı zorunludur (küçültülmüş JPEG, ~60–100 KB; ücretsiz pakette). Yalnız yönetici, gün ekranında Yıkananlar'daki kamera düğmesiyle görür. Varsayılan 90 gün saklanır (Ayarlar'dan 7–365), sonra zamanlanmış iş siler. Tek cihaz sürümünde fotoğraf adımı yoktur.
- **Kayıtsız araç**: Fotoğrafı çekilen ya da yazılan plaka kayıtlı değilse okuma ekranında belirgin uyarı ve **Bu aracı kaydet** çıkar; araç (plaka, sahibi, yıkama günü) kaydedilip doğrudan yıkama kontrolüne geçilir. Personel yalnız yeni araç ekleyebilir; Araçlar'da "Personel ekledi" etiketi görünür ve yöneticiye bildirim gider (yönetici aracı düzenleyince etiket kalkar).
- **Bakım uyarısı**: Araç formuna "Son bakım km'si" girilen araçlarda, yıkamada okunan km bakım km'sine (son bakım + Ayarlar'daki aralık, varsayılan 10.000 km) yaklaşınca (varsayılan 1.000 km kala) ve gelince yöneticinin telefonuna bildirim gider; Araçlar listesinde kalan km görünür, "Bakım yapıldı" ile sıfırlanır. Kontrol, gün sonu iş akışıyla yarım saatte bir yapılır.
- **Gün sonu bildirimi**: GitHub, İstanbul saatiyle 07:00–23:30 arası yarım saatte bir **Gün sonu bildirimi** iş akışını çalıştırır; Ayarlar'daki saat geçmişse yöneticinin telefonuna bir kez bildirim gider. GitHub zamanlanmış işleri birkaç dakika geç başlatabilir; depoda 60 gün hiç değişiklik olmazsa durdurur (Actions sekmesinden yeniden açılır).

**Kurulum (bir kez)**
1. Firebase konsolu → **Authentication → E-posta/Şifre**'yi açın; **Firestore Database** oluşturun (üretim modu, `eur3`).
2. Firebase → Proje ayarları → **Android uygulaması ekle**, paket adı `com.yikamatakip.tablet`. İndirilen `google-services.json` dosyası `web/android/app/` içine konur (bildirimler bununla açılır).
3. Firebase → Proje ayarları → **Hizmet hesapları → Yeni özel anahtar oluştur**. İnen JSON dosyasının tamamını GitHub'da depo → **Settings → Secrets and variables → Actions** → `FIREBASE_SERVICE_ACCOUNT` adıyla ekleyin. Dosyayı kimseyle paylaşmayın, depoya koymayın.
4. **Actions → Kuralları yayınla → Run workflow**: güvenlik kuralları Firebase'e yüklenir (`firestore.rules` her değiştiğinde kendiliğinden de çalışır).
5. APK'yı aşağıdaki gibi alıp telefonlara kurun; yöneticinin telefonunda **İlk kurulum**'u yapın.

**APK'yı almak**
1. GitHub'da depo → **Settings → Secrets and variables → Actions → New repository secret**: adı `ANDROID_SIGNING_SEED`, değeri sizin belirleyeceğiniz en az 12 karakterlik bir parola. **Bu parolayı hiç değiştirmeyin**: uygulamanın imzası bundan üretilir; değişirse yeni sürüm eskisinin üzerine kurulamaz.
2. **Actions → APK oluştur → Run workflow** (kod her güncellendiğinde kendiliğinden de çalışır).
3. Depo ana sayfasında **Releases → Yıkama Takip uygulaması (APK)** → `YikamaTakip.apk` dosyasını telefonda indirin, açın; Android "bilinmeyen kaynaklardan yükleme" izni isterse verin. Kamera ve bildirim izinlerine **İzin ver** deyin.
4. Güncelleme: depo herkese açıksa uygulama açılınca üstte **Yeni sürüm var — Güncelle** çıkar; dokununca yeni APK iner, **Yükle** denir. (Depo gizliyse yeni APK'yı elle indirip kurun.)

Geliştirme: `npm run build:app` (Node 24 gerekir) telefon uygulamasını derleyip `web/android` projesine kopyalar. Eski tek cihazlık internetsiz sürüm `npm run build:tablet` ile hâlâ derlenebilir (PIN'li yönetici, veriler cihazda).

## Demo

Firebase ayarı olmadan çalıştırıldığında uygulama **demo modunda** açılır (demo'da plaka okuma tarayıcının içinde yapılır): 100 örnek araç ve 9 haftalık geçmiş kayıt tarayıcıda oluşturulur, "Yetkili olarak gir" / "Personel olarak gir" düğmeleriyle girilir. Ayarlar'daki **Gün sonu bildirimini şimdi dene** düğmesi bildirimi hemen gösterir.

```
npm install
npm run build:demo        # web/dist içinde demo sürümü
npx -w web vite preview   # http://localhost:4173
```

## Geliştirme

| Komut | Ne yapar |
|---|---|
| `npm test` | İş kuralları ve ekran testleri |
| `npm run test:rules` | Firestore güvenlik kuralları (emülatör, Java gerekir) |
| `npm run test:store` | Firebase veri katmanı: ilk kurulum, personel hesabı, roller (emülatör) |
| `npm run test:functions` | Gün sonu bildirimi (emülatör) |
| `npm run test:e2e` | Tarayıcıda uçtan uca deneme (emülatör + Playwright) |
| `npm run test:all` | Hepsi |

Yapı: `shared/` iş kuralları (plaka, takvim, raporlar, Excel ayrıştırma) · `functions/` gün sonu bildirimi (GitHub'dan çalışır) · `web/` uygulama (React, PWA) · `firestore.rules` yetkiler. Tasarım: `docs/superpowers/specs/`.

Kişisel veriler (ad, telefon) yalnızca giriş yapmış kullanıcılara açıktır; KVKK kapsamında aydınlatma metninizi araç sahiplerine iletmeyi unutmayın.
