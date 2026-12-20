# Günlük araç atama — kısa tasarım

## Amaç
Yönetici her gün personel seçip araç atar; personel yalnız kendine atananları (ve atanmamışları) görür, yıkadıkça düşer.
Kullanıcı: "Kalıcı olarak değil her zaman yönetici karar verecek."

## Kurallar
- Atama güne özeldir: `atama/{tarih}` belgesi, alan = plaka → { uid, name }. Yalnız yönetici yazar, üyeler okur.
- Yönetici gün ekranında "Araç ata": personel seçer, o günün yıkanmamış araçlarını işaretler → "Ata" ya da "Atamayı kaldır".
  Ekranda kişi başına kalan araç sayısı ve atanmamış sayısı görünür; listede her aracın kime atandığı yazar.
- Personelin Bugün ekranı (Yıkanmayanlar): "Bana atanan araçlar (n)" ve altında "Atanmamış (m)"; başkasına atananlar görünmez.
  Yıkanınca listeden düşer. Plaka çekerek/yazarak başkasının aracını yine yıkayabilir (kayıt yıkayan adına).
- Hiç atama yapılmamışsa ekran bugünkü gibi davranır (hepsi atanmamış).
- Tek cihaz (tablet) sürümünde atama yok.

## Yaklaşımlar
1. Seçilen: güne özel tek belge (100 araç ≈ birkaç KB; tek okuma/yazma).
2. Ziyaret belgesine atama alanı: ziyaret yıkanınca oluşuyor, atama öncesi yok — uymuyor.
3. Kalıcı atama (araçta): kullanıcı istemedi.

## Hedef dışı
Personele bildirim (personel telefonlarında bildirim yok), gün sonu mesajında kişi kırılımı.
