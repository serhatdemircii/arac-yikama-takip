# Yıkama kontrol listesi ve kilometre — tasarım

## Amaç
Personel bir aracı "yıkandı" diye kapatmadan önce yapılan işleri tek tek işaretlesin ve aracın kilometresini girsin. Yönetici her yıkamada nelerin yapıldığını ve km'yi raporda görsün; yanlış yazılmış km'ler yakalansın.

## Hedefler
- İşaretleme akışına "Yıkama kontrolü" adımı: plaka + yıkayan, kontrol maddeleri (kutucuk), Kilometre kutusu.
- Varsayılan maddeler: Silecek suyu, İçme suyu, İç yıkama, Dış yıkama. Yönetici Ayarlar'dan ekler/çıkarır/sıralamayı korur.
- "Yıkamayı tamamla" tüm maddeler işaretlenip geçerli km girilmeden açılmaz (km zorunlu, 0–2.000.000 tam sayı).
- Km 📷 ile çekilip okunabilir (internetsiz OCR, fotoğraf saklanmaz); okunan sayı kutuya yazılır, düzeltilebilir.
- Girilen km aracın önceki kaydından düşükse "Önceki kayıt N km, emin misiniz?" onayı.
- Raporlar/Excel: yeni "Yıkamalar" sayfası (Tarih, Plaka, Sahibi, Yıkayan, Km, Yapılanlar). Araç listesinde son km.

## Hedef dışı
- Maddeye göre farklı araç tipleri; madde başına not/fotoğraf.
- Km'den bakım hatırlatması.

## Kapsam kararları (benim)
- Asıl hedef tablet sürümü. Web/Firebase sürümü de km ve maddeleri kaydeder ve raporlar; ancak "önceki km" uyarısı ve araç listesinde son km yalnız tablet/demo sürümünde (Firebase'de ek sorgu/indeks gerektirir).
- Kayıtta maddeler o anki adlarıyla saklanır (madde sonradan silinse de rapor doğru kalır).
- Kontrol listesi boşaltılırsa yalnız km istenir.
- Eski kayıtlar (km'siz) raporda boş görünür.
- Km okuma: metindeki rakam gruplarından nokta/boşlukla ayrılmış binlikleri birleştirip en uzun 1–7 haneli sayıyı alır; bulamazsa "Okunamadı, yazın".

## Yaklaşımlar
1. **Ayrı kontrol ekranı (seçilen):** plaka bulunduktan sonra modal açılır. Mevcut akışa bir adım ekler, tek yerden yönetilir.
2. Kutucukları araç satırına gömmek: 100 araçlık listede kalabalık ve yanlış dokunma riski.
3. Yıkama sonrası ayrı "kontrol" turu: yıkama bitmeden kapatılamaz şartını sağlamaz.
