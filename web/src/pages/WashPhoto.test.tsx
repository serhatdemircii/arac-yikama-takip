import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Visit } from '@ayt/shared';
import { Today } from './Today';
import { Settings } from './Settings';
import { renderWithStore } from '../test-utils';

const car = { plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'X', ownerPhone: '', note: '',
  washDays: [2 as const], active: true, createdDate: '2026-12-01', deactivatedDate: null }; // 22.12.2026 Salı

async function wash(as: 'yetkili' | 'personel') {
  const store = await renderWithStore(<Today />, as);
  await store.saveVehicle(car);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Plaka yazın'), '06ZZ999{Enter}');
  const dialog = await screen.findByRole('dialog', { name: 'Yıkama kontrolü' });
  for (const box of within(dialog).queryAllByRole('checkbox')) await user.click(box);
  await user.type(within(dialog).getByLabelText('Kilometre'), '1000');
  return { store, user, dialog };
}

describe('Yıkama fotoğrafı', () => {
  it('fotoğraf çekilmeden yıkama tamamlanamaz; çekilince kaydedilir', async () => {
    const { store, user, dialog } = await wash('personel');
    expect(within(dialog).getByRole('button', { name: 'Yıkamayı tamamla' })).toBeDisabled();
    expect(within(dialog).getByText('Yıkanmış aracın fotoğrafını çekin.')).toBeInTheDocument();
    await user.upload(within(dialog).getByLabelText('Yıkanmış aracın fotoğrafını çek'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    expect(await within(dialog).findByAltText('Yıkanmış araç')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Yıkamayı tamamla' }));
    let vs: Visit[] = [];
    store.watchVisits('2026-12-22', (x) => { vs = x; })();
    expect(vs.find((v) => v.plateNorm === '06ZZ999')?.hasPhoto).toBe(true);
    expect(await store.loadPhoto!('2026-12-22', '06ZZ999')).toMatch(/^data:image\/jpeg;base64,/);
  });

  it('yönetici yıkananlarda fotoğrafı açar; personel düğmeyi görmez', async () => {
    const { user, dialog } = await wash('yetkili');
    await user.upload(within(dialog).getByLabelText('Yıkanmış aracın fotoğrafını çek'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    await user.click(await within(dialog).findByRole('button', { name: 'Yıkamayı tamamla' }));
    await user.click(screen.getByRole('button', { name: /^Yıkananlar/ }));
    await user.click(await screen.findByRole('button', { name: '06 ZZ 999 fotoğrafı' }));
    const view = await screen.findByRole('dialog', { name: '06 ZZ 999 yıkama fotoğrafı' });
    expect(await within(view).findByAltText('06 ZZ 999 yıkama fotoğrafı')).toBeInTheDocument();
  });

  it('personel yıkananlarda fotoğraf düğmesi görmez', async () => {
    await renderWithStore(<Today />, 'personel');
    await userEvent.setup().click(await screen.findByRole('button', { name: /^Yıkananlar/ }));
    expect(screen.queryByRole('button', { name: / fotoğrafı$/ })).toBeNull();
  });

  it('yönetici saklama süresini ayarlar', async () => {
    const store = await renderWithStore(<Settings />, 'yetkili');
    const user = userEvent.setup();
    const input = await screen.findByLabelText('Fotoğraflar kaç gün saklansın');
    expect(input).toHaveValue('90');
    await user.clear(input); await user.type(input, '120');
    await user.click(screen.getByRole('button', { name: 'Saklama süresini kaydet' }));
    let s: { photoRetentionDays?: number } = {};
    store.watchSettings((x) => { s = x; })();
    expect(s.photoRetentionDays).toBe(120);
  });
});
