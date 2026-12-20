# Kayıtsız araç: belirgin uyarı ve "Bu aracı kaydet" — kısa tasarım

## Amaç
Fotoğrafla okunan (ya da yazılan) plaka kayıtlı değilse açıkça söylensin ve araç oradan kaydedilebilsin;
iş durmasın, kontrol yönetici de kalsın. Kullanıcı (b) seçeneğini onayladı: personel de kaydedebilir.

## Kurallar
- Okuma ekranında kayıtsız plaka: turuncu kutu "{plaka} kayıtlı değil." + "Plaka yanlış okunduysa düzeltin ya da yeni aracı kaydedin."
  Benzer plakalar ("Bunu mu demek istediniz?") yine gösterilir. Elle yazılan geçerli ama kayıtsız plakada da aynı.
- "Bu aracı kaydet": plaka (dolu), Sahibi / sorumlusu, yıkama günü (bugün seçili). Kaydedince doğrudan kontrol ekranı açılır.
- Personel yalnız **yeni** araç oluşturabilir (var olanı değiştiremez/silemez); belgeye `addedBy`, `addedByName`,
  `addedNotified: false` yazılır. Yönetici eklerse bu alanlar yazılmaz.
- Araçlar listesinde personelin eklediği araçta "Personel ekledi: {ad}" etiketi; yönetici aracı düzenleyip kaydedince kalkar.
- Zamanlanmış iş (gün sonu işi, ≤30 dk) `addedNotified == false` araçlar için yöneticiye
  "Yeni araç eklendi" / "{plaka} ({ad})" bildirimi gönderir ve `addedNotified: true` yazar.

## Yaklaşımlar
1. Seçilen: personelin doğrudan oluşturması (kuralla sınırlı) + sunucu bildirimi.
2. Onay kuyruğu (personel ister, yönetici onaylar): iş durur — kullanıcı istemedi.
3. Yalnız yönetici: kullanıcı (b)'yi seçti.

## Hedef dışı
Personelin araç düzenlemesi/silmesi; DayView'deki üst yazma kutusu (okuma ekranındaki kutu yeterli).
