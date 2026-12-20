# Kayıtsız Araç Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Okuma ekranında kayıtsız aracı belirgin göstermek ve oradan kaydetmek (personel dahil), yöneticiye bildirmek.
**Spec:** docs/superpowers/specs/2026-12-20-kayitsiz-arac-design.md

## Global Constraints
- Personel yalnız yeni araç oluşturur; alanlar: Vehicle alanları + addedBy (= kendi uid), addedByName, addedNotified == false; active true, deactivatedDate null; bakım alanları yok.
- Bildirim yalnız yöneticilere; title "Yeni araç eklendi", body "{plaka} ({ad})" satırları, data url "/araclar".

## Review Focus
- Personel var olan plakanın üstüne yazamaz (setDoc var olan belgede update sayılır → reddedilmeli).
- Personel başkası adına addedBy yazamaz.
- Yönetici düzenleyince addedBy/addedByName/addedNotified silinir (Firebase setDoc tam yazım).
- Kaydet sonrası kontrol ekranı yeni araçla açılır (vehicles listesi henüz güncellenmemiş olsa da).
- Geçersiz plaka / gün seçilmemiş → kaydetmez, uyarır.

### Task 1: Kurallar — `firestore.rules`, `rules-test/firestore.rules.test.ts`
- [ ] RED: personel yeni aracı geçerli alanlarla oluşturur; var olanı değiştiremez; başkası adına / addedNotified true / lastServiceKm ile oluşturamaz; personel silemez. → GREEN, commit.

### Task 2: Sunucu — `functions/src/newVehicles.ts` `runNewVehicleCheck(db, messaging): Promise<{ notified: number }>`, `gunSonu.ts` çağırır; test `functions/test/newVehicles.test.ts`.
- [ ] RED: bir kez bildirir ve addedNotified true yazar; ikinci çalıştırmada göndermez; addedBy olmayan araç bildirilmez. → GREEN, commit.

### Task 3: Web — `shared/src/types.ts` (addedBy?, addedByName?, addedNotified?), `web/src/pages/NewVehicleForm.tsx` (QuickAdd), `ScanSheet.tsx`, `VehicleForm.tsx` (eklenme alanlarını siler), `Vehicles.tsx` (etiket); testler `ScanSheet.test.tsx`, `VehicleForm.test.tsx`, `Vehicles.test.tsx`.
- [ ] RED: kayıtsız plakada uyarı + "Bu aracı kaydet"; personel kaydı addedBy ile yazılır ve kontrol açılır (onMark yeni araçla); yönetici kaydında addedBy yok; düzenleme etiketi siler; listede etiket. → GREEN, `npm test`, tsc, commit, push.
