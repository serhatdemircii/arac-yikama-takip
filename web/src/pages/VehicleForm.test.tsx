import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VehicleForm } from './VehicleForm';
import type { Vehicle } from '@ayt/shared';

const existing: Vehicle = {
  plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'Ali', ownerPhone: '', note: '',
  washDays: [2], active: true, createdDate: '2026-12-01', deactivatedDate: null,
};

function setup() {
  const onSave = vi.fn(async () => {});
  render(<VehicleForm vehicles={[existing]} today="2026-12-19" onSave={onSave} onClose={() => {}} />);
  return { onSave, user: userEvent.setup() };
}

describe('VehicleForm', () => {
  it('geçersiz plakada uyarır ve kaydetmez', async () => {
    const { onSave, user } = setup();
    await user.type(screen.getByLabelText('Plaka'), '99 X 1');
    await user.click(screen.getByRole('button', { name: 'Sal' }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(screen.getByText('Geçersiz plaka')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('gün seçilmezse uyarır', async () => {
    const { onSave, user } = setup();
    await user.type(screen.getByLabelText('Plaka'), '06 A 1234');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(screen.getByText('En az bir yıkama günü seçin')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('kayıtlı plakayı tekrar eklemez', async () => {
    const { onSave, user } = setup();
    await user.type(screen.getByLabelText('Plaka'), '34-abc-123');
    await user.click(screen.getByRole('button', { name: 'Sal' }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(screen.getByText('Bu plaka zaten kayıtlı')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('geçerli aracı normalize ederek kaydeder', async () => {
    const { onSave, user } = setup();
    await user.type(screen.getByLabelText('Plaka'), '06 a 1234');
    await user.type(screen.getByLabelText('Sahibi / sorumlusu'), 'Ayşe');
    await user.click(screen.getByRole('button', { name: 'Pzt' }));
    await user.click(screen.getByRole('button', { name: 'Cum' }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      plateNorm: '06A1234', plate: '06 A 1234', ownerName: 'Ayşe', washDays: [1, 5], active: true, createdDate: '2026-12-19',
    }));
  });
});

it('düzenlemede pasif dönem geçmişi korunur', async () => {
  const onSave = vi.fn(async () => {});
  const v = { ...existing, inactivePeriods: [{ from: '2026-12-08', to: '2026-12-14' }] };
  render(<VehicleForm vehicle={v} vehicles={[v]} today="2026-12-19" onSave={onSave} onClose={() => {}} />);
  await userEvent.setup().click(screen.getByRole('button', { name: 'Kaydet' }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ inactivePeriods: [{ from: '2026-12-08', to: '2026-12-14' }] }));
});
