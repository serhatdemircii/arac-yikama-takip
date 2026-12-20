# Yıkama fotoğrafı (zorunlu, 3 ay) — kısa tasarım

## Amaç
Her yıkamanın kanıtı olsun: yıkanmış aracın fotoğrafı kayda eklensin, yönetici görsün. Kullanıcı: "Zorunlu olsun, 3 ay saklansın".
Ücret çıkmamalı (Spark): video yok; küçültülmüş JPEG (~60–100 KB) Firestore'da.

## Kurallar
- Yıkama kontrol ekranında "Yıkanmış aracın fotoğrafı" adımı; fotoğraf olmadan "Yıkamayı tamamla" açılmaz.
  Yalnız fotoğraf saklayabilen veri katmanında (Firebase, demo); tek cihaz (yerel) sürümde adım yok.
- Fotoğraf `fotolar/{tarih}_{plaka}` belgesinde (data URL, ≤ 250 000 karakter, yalnız JPEG); ziyaret belgesine
  yalnız `hasPhoto: true` yazılır — listeler/raporlar fotoğraf indirmez.
- Okuma yalnız yönetici. Yazma: ziyareti yazan kişi, kendi adıyla; personel yalnız bugün. Geri alınca fotoğraf da silinir.
- Yönetici gün ekranında "Yıkananlar" satırında fotoğraf düğmesi → fotoğraf açılır.
- Saklama: varsayılan 90 gün; Ayarlar'dan 7–365 gün. Zamanlanmış iş (gün sonu işi) süresi dolanları siler.

## Yaklaşımlar
1. Seçilen: Firestore'da ayrı koleksiyon, küçük JPEG. Ücretsiz; 100 araç/hafta × 90 gün ≈ 100 MB (1 GB sınırının %10'u).
2. Video / Storage: Blaze (kart) ister — kullanıcı istemedi.
3. Yalnız telefonda kalsın: yönetici göremez — amaç dışı.
