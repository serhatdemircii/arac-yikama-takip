# Bakım uyarısı (km'ye göre) — kısa tasarım

## Amaç
Yıkamada okunan km bir aracın bakım km'sine yaklaşınca / geçince yöneticinin telefonuna bildirim gitsin.
Kullanıcı: "Admine gitsin yeter." Bildirim yalnız yöneticilere (uygulaması kurulu, bildirim jetonu olan).

## Hedefler
- Ayarlar: ortak bakım aralığı (varsayılan 10.000 km) ve uyarı mesafesi (varsayılan 1.000 km).
- Araç formu: "Son bakım km'si" (zorunlu değil) ve isteğe bağlı araca özel bakım aralığı.
- Araçlar listesi: "Bakıma N km kaldı" / kırmızı "Bakım zamanı geçti"; yönetici "Bakım yapıldı" ile km girer.
- Bildirim: araç başına her eşik için bir kez — "yaklaştı" (kalan ≤ uyarı mesafesi) ve "geldi" (kalan ≤ 0).

## Hedef dışı
- Araç sahiplerine / personele bildirim. Tarihe göre bakım. Anında bildirim (Spark'ta sunucu yok).

## Yaklaşımlar
1. **Seçilen:** GitHub zamanlanmış işi (gün sonu ile aynı iş) yarım saatte bir son yıkamaların km'sini okur,
   `bakim/{plaka}` belgesine son km'yi ve gönderilen uyarıyı yazar, gerekiyorsa yöneticiye FCM gönderir.
   Gecikme ≤ ~30 dk, ücretsiz, mevcut bildirim yolu.
2. Personelin telefonundan doğrudan bildirim: FCM sunucu anahtarı istemciye konamaz — elendi.
3. Yalnız uygulama içi uyarı: telefon bildirimi istendiği için tek başına yetmez (liste yine eklenir).

## Kurallar
- Takip yalnız "Son bakım km'si" girilmiş araçlarda başlar (aksi hâlde bakım km'si bilinemez).
- Sonraki bakım = son bakım km + (araca özel aralık ya da ortak aralık).
- Durum: kalan = sonraki − son km; kalan ≤ 0 → "due", kalan ≤ uyarı → "soon", yoksa "ok".
- Aynı sonraki-bakım km'si için aynı ya da daha düşük seviye tekrar bildirilmez; bakım yapılınca (sonraki km değişince) sıfırlanır.
- Son km: `bakim/{plaka}.km` (iş tarafından dün ve bugünün yıkamalarından güncellenir, yalnız artarsa). Firebase'de
  Araçlar'daki "Son km" de buradan gelir. `bakim` belgelerini üyeler okur, yalnız sunucu yazar.
- Zamanlama: gün sonu işi `*/30 4-20 * * *` (İstanbul 07:00–23:30); gün sonu bildirimi saat kontrolüyle değişmez.

## Kurucuya kalan
Ekran yerleşimi ve metinler mevcut stile uygun.
