# Kamerayla plaka okuma ve yeni tasarım — Tasarım

Tarih: 2026-12-19 · Durum: kullanıcı onayladı · Önceki tasarım: `2026-12-19-arac-yikama-takip-design.md`

## Amaç ve neden
Yıkama personeli yoğun saatte plaka yazmakla uğraşmasın: plakayı telefonla çeker, uygulama okur, tek dokunuşla "geldi" işaretlenir.
Ayrıca uygulama daha modern görünsün. (Önceki tasarımda "kamera ile OCR" hedef dışıydı; kullanıcı şimdi istedi.)

Başarı: Personel çekip onaylayarak bir aracı birkaç saniyede işaretler; okuma hatalıysa en yakın plakalar önerilir ya da elle düzeltilir.

## Hedefler
1. **Kamera düğmesi:** Bugün ekranında (ve geçmiş gün düzenlenebiliyorsa gün detayında) altta büyük yuvarlak "Çek" düğmesi.
   Telefonun kamerasını açar (`<input type="file" accept="image/*" capture="environment">`); bilgisayarda dosya seçtirir.
2. **Okuma:** Fotoğraf telefonda küçültülür (en uzun kenar 1600 px, JPEG) ve yazıya çevrilir.
   - Gerçek uygulama: Cloud Function `readPlate` → Google Cloud Vision metin tanıma. Görüntü saklanmaz, kaydedilmez, yalnızca istek süresince bellekte.
   - Demo: tarayıcıda Tesseract.js (internet ve hesap gerektirmez; isabeti daha düşük).
3. **Plaka çıkarma ve eşleştirme (ortak kural, testli):** Okunan metinden Türk plakası adayları çıkarılır ("TR" öneki, boşluk/tire, satır kırılmaları tolere edilir).
   Bugün beklenen araçlarla eşleştirilir: tam eşleşme; yoksa sık OCR karışıklıkları (O↔0, I↔1, B↔8, S↔5, Z↔2, G↔6) ve 1 karakter farkla en yakın 3 araç.
4. **Onay kartı (alttan açılan pencere):** Fotoğrafın küçük önizlemesi, okunan plaka, eşleşen araç ve sahibi →
   "Geldi olarak işaretle". Eşleşme yoksa: yakın öneriler + elle düzeltme kutusu. Araç bugün beklenmiyorsa / zaten işaretliyse bunu söyler.
   Okuma başarısızsa: "Plaka okunamadı, tekrar çekin ya da yazın."
5. **Yeni görünüm:** beyaz/ferah ekran, Inter yazı tipi (uygulamayla birlikte paketlenir), yuvarlak ilerleme halkası, yumuşak kartlar,
   alttan açılan pencereler, cihaz koyu temadaysa koyu tema. Tüm ekranlar (giriş, bugün, araçlar, raporlar, ayarlar) yeni görünüme geçer.

## Hedef olmayanlar
- Fotoğrafı saklamak (kullanıcı kararı: saklanmasın).
- Kamerayı sürekli açık tutup canlı/otomatik plaka yakalama (sonra eklenebilir).
- Ücretli özel plaka tanıma servisleri.

## Kaçınılacaklar
- Yanlış okunan plakanın onaysız işaretlenmesi — her zaman onay kartı.
- Fotoğrafın herhangi bir yere yazılması (Storage, Firestore, log).
- Okuma sırasında ekranın donması; uzun sürerse ilerleme gösterilmeli.

## Kısıtlar
- `readPlate` yalnız üye kullanıcılar (users belgesi olan) çağırabilir; görüntü en fazla ~1,5 MB.
- Cloud Vision API projede açılmalı (kurulum kılavuzuna eklenir). Bu hacimde (ayda ~450 görüntü) aylık ücretsiz kotada kalır.
- Demo sayfası (claude.ai) dış adreslere istek atamaz: Tesseract'ın çalışan, wasm ve dil dosyaları demoyla birlikte yayınlanır.

## Yaklaşımlar
1. **Bulut metin tanıma (Cloud Vision) + demoda Tesseract (seçildi).** Artı: gerçek kullanımda yüksek isabet, Firebase'e uyar, ücretsiz kota yeter. Eksi: internet gerekir, kurulumda bir API açmak gerekir.
2. **Yalnız telefonda Tesseract.** Artı: ücretsiz, çevrimdışı. Eksi: plaka fotoğraflarında isabet düşük, ~5 MB indirme.
3. **Özel plaka tanıma servisi (ücretli).** Artı: en yüksek isabet. Eksi: abonelik, üçüncü tarafa veri.

## Kullanıcının kararları
- Kamerayla çekip okuma + onaylayarak kayıt; fotoğraf saklanmaz.
- Önerilen yeni görünüm.

## Bizim kararlarımız
- Plaka okuyucu yalnızca aday üretir; işaretleme her zaman kullanıcının onayıyla olur.
- Elle yazma kutusu yedek olarak kalır.
- Koyu tema cihaz ayarını izler (ayrı düğme yok).
