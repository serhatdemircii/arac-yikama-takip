# Araç Yıkama Takip — Tasarım

Tarih: 2026-12-19 · Durum: kullanıcı onayladı

## Amaç ve neden
Bir araç filosu (örn. 100 araç) belirli günlerde yıkamaya gelmeli. Şu an hangi aracın gelmediği elle sayılıyor.
Uygulama; araçları ve sahiplerini kaydeder, yıkama günü gelenleri plakayla işaretletir, gün sonunda
gelmeyenleri yetkilinin telefonuna bildirim olarak gönderir ve raporlar.

Başarı: Yetkili, gün sonunda hiçbir şey saymadan "30 araç gelmedi" bildirimini alır, dokununca listeyi görür;
haftalık/aylık hangi aracın ve kişinin aksattığını raporlardan görür.

## Hedefler
1. **Araçlar:** plaka, sahibi/sorumlusu (ad, telefon), yıkama günü (haftanın günü, birden fazla olabilir), not, aktif/pasif.
   Excel (.xlsx/.csv) ile toplu yükleme; ekle/düzenle/sil.
2. **Bugün ekranı:** bugün yıkama günü olan araçlar. Plaka yazarak (otomatik tamamlamalı) veya listeden dokunarak "Geldi".
   Sayaç "70 / 100 geldi". Yanlış işaret geri alınabilir.
3. **Gün sonu bildirimi:** ayarlanabilir saatte (varsayılan 18:00, İstanbul saati) yetkili rolündeki herkese
   push bildirimi: "Bugün 30 araç yıkamaya gelmedi". Dokununca o günün gelmeyenler listesi açılır.
   Herkes geldiyse "Bugün tüm araçlar geldi" gönderilir.
4. **Raporlar:** günlük özet; tarih aralığı seçilebilir dönem raporu (araç başına beklenen / gelen / gelmeyen / gelme oranı);
   sık aksatanlar sıralaması; kişiye göre toplam. Excel indirme, yazdır/PDF.
5. **Kullanıcılar ve roller:** e-posta + şifre ile giriş.
   - *Personel:* Bugün ekranı, araç listesine bakma.
   - *Yetkili:* her şey + araç yönetimi + raporlar + kullanıcı ekleme + bildirim alma + ayarlar.
6. **Uygulama biçimi:** telefona ana ekrandan kurulan web uygulaması (PWA); Android ve iPhone (iOS 16.4+, ana ekrana eklenmiş) çalışır. Türkçe arayüz.

## Hedef olmayanlar
- Uygulama mağazası (Play Store / App Store) sürümü — ilk aşamada yok.
- Araç sahiplerine SMS/bildirim gönderme — ilk aşamada yok (sahibin telefonu kaydedilir, ileride eklenebilir).
- Birden fazla firma / şube (çok kiracılı yapı) — tek kuruluş.
- Ödeme, faturalama, yıkama ücreti takibi.
- Plaka okuma (kamera ile OCR).

## Kaçınılacaklar (çalışsa bile başarısızlık sayılır)
- Bildirimin gelmemesi veya yanlış güne ait olması (saat dilimi hatası).
- Aynı aracın aynı gün iki kez sayılması ya da "35 BC 123" / "35BC123" gibi yazımların farklı araç sayılması.
- Yıkama günü olmayan bir aracın "gelmedi" sayılması.
- Sahada yavaş/karışık bir giriş ekranı: plaka girişi birkaç dokunuşu geçmemeli.

## Kısıtlar
- Saat dilimi: Europe/Istanbul. "Gün" bu saat dilimine göre.
- Plaka normalizasyonu: büyük harf, boşluk/tire kaldırılır; benzersiz anahtar normalize plaka. Görüntülemede "34 ABC 123" biçimi.
- Kişisel veri (ad, telefon) tutuluyor: KVKK açısından yalnızca giriş yapmış kullanıcılar erişir; veriler AB/uygun bölgede tutulur.
- Maliyet düşük olmalı (aylık birkaç dolar veya ücretsiz kotada).

## Yaklaşımlar
1. **PWA + Firebase (seçildi).** Firebase Auth, Firestore, zamanlanmış Cloud Function (gün sonu), Firebase Cloud Messaging (push), Hosting.
   Artı: sunucu yönetimi yok, push ve zamanlama hazır, bu ölçekte neredeyse ücretsiz. Eksi: zamanlanmış fonksiyon için
   Blaze (kullandıkça öde) planı ve kredi kartı gerekir; Google'a bağımlılık.
2. **PWA + kendi sunucumuz (Node + SQLite + web-push, küçük VPS).** Artı: tam kontrol, veri kendi sunucumuzda.
   Eksi: sunucu bakımı, yedekleme, HTTPS kurulumu kullanıcıya yük.
3. **Yerel mobil uygulama (Flutter) + Firebase.** Artı: mağazada görünür, bildirim daha güvenilir.
   Eksi: mağaza hesapları, inceleme süreci, daha uzun geliştirme. İleride 1'in üstüne eklenebilir.

Seçim 1 — kullanıcı "nasıl"ı bize bıraktı; en hızlı ve en az bakım isteyen yol. (Bizim kararımız.)

## Kullanıcının karar verdikleri
- Oyundan ayrı, kendi deposunda yeni proje.
- Giriş ekranı, gün sonu bildirimi, raporlama, roller (yukarıdaki tasarım olduğu gibi onaylandı).
- Hem Android hem iPhone'da telefonda çalışacak.

## Bizim kararlarımız (kullanıcı düzeltebilir)
- Bildirim saati varsayılan 18:00, ayarlardan değişir.
- Bir araç haftada birden fazla yıkama günü alabilir.
- "Tatil / yıkama yok" günü işaretlenebilir; o gün kimse "gelmedi" sayılmaz ve bildirim gitmez.
- Geçmiş günler için yetkili sonradan "geldi" düzeltmesi yapabilir (kim, ne zaman değiştirdi kaydı tutulur).
- Pasife alınan araç sonraki günlerde beklenmez, geçmiş raporlarda kalır.
- Rapor hesabı: "beklenen" = aracın aktif olduğu ve yıkama günü olan, tatil olmayan günler.

## Veri modeli (öneri)
- `vehicles/{plateNorm}`: plate, plateNorm, ownerName, ownerPhone, washDays[0-6], note, active, createdAt
- `visits/{date}_{plateNorm}`: date (YYYY-MM-DD), plateNorm, arrivedAt, markedBy
- `days/{date}`: holiday?, summary {expected, arrived, missing[]} (gün sonu fonksiyonu yazar)
- `users/{uid}`: name, role (staff|admin), fcmTokens[]
- `settings/app`: notifyTime, timezone

## Geliştiriciye kalanlar
- Arayüz kütüphanesi ve görsel tasarım (sade, büyük dokunma alanları).
- Excel içe/dışa aktarma kütüphanesi (örn. SheetJS).
- Firestore güvenlik kuralları rollere göre.
- Test yaklaşımı: plaka normalizasyonu, beklenen araç hesabı, rapor hesapları birim testli; Firebase emülatörü ile fonksiyon testi.
- Kurulum kılavuzu (Türkçe): Firebase projesi açma, deploy, telefona ekleme, bildirime izin verme.
