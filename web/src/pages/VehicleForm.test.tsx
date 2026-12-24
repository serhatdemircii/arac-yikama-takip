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
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(screen.getByText('Geçersiz plaka')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('yıkama günü sorulmaz', () => {
    setup();
    expect(screen.queryByText('Yıkama günü')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pzt' })).toBeNull();
  });

  it('kayıtlı plakayı tekrar eklemez', async () => {
    const { onSave, user } = setup();
    await user.type(screen.getByLabelText('Plaka'), '34-abc-123');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(screen.getByText('Bu plaka zaten kayıtlı')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('geçerli aracı normalize ederek kaydeder', async () => {
    const { onSave, user } = setup();
    await user.type(screen.getByLabelText('Plaka'), '06 a 1234');
    await user.type(screen.getByLabelText('Sahibi / sorumlusu'), 'Ayşe');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      plateNorm: '06A1234', plate: '06 A 1234', ownerName: 'Ayşe', washDays: [], active: true, createdDate: '2026-12-19',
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

it('son bakım km ve araca özel aralık kaydedilir; boş aralık ortak ayarı kullanır', async () => {
  const onSave = vi.fn(async () => {});
  render(<VehicleForm vehicle={existing} vehicles={[existing]} today="2026-12-19" onSave={onSave} onClose={() => {}} />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Son bakım km'si"), '40000');
  await user.click(screen.getByRole('button', { name: 'Kaydet' }));
  expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ lastServiceKm: 40000 }));
  expect((onSave.mock.calls[0] as unknown as [Vehicle])[0].serviceIntervalKm).toBeUndefined();
  await user.type(screen.getByLabelText('Bu araca özel bakım aralığı (km)'), '15000');
  await user.click(screen.getByRole('button', { name: 'Kaydet' }));
  expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({ lastServiceKm: 40000, serviceIntervalKm: 15000 }));
});

it('yönetici düzenleyip kaydedince "personel ekledi" işareti kalkar', async () => {
  const onSave = vi.fn(async () => {});
  const v = { ...existing, addedBy: 'st1', addedByName: 'Ali', addedNotified: true };
  render(<VehicleForm vehicle={v} vehicles={[v]} today="2026-12-19" onSave={onSave} onClose={() => {}} />);
  await userEvent.setup().click(screen.getByRole('button', { name: 'Kaydet' }));
  const saved = (onSave.mock.calls[0] as unknown as [Vehicle])[0];
  expect(saved).not.toHaveProperty('addedBy');
  expect(saved).not.toHaveProperty('addedByName');
  expect(saved).not.toHaveProperty('addedNotified');
});

describe('plaka düzeltme', () => {
  it('düzenlemede plaka değiştirilebilir; yeni plakayla taşınır', async () => {
    const onSave = vi.fn(async () => {});
    const onRename = vi.fn(async () => {});
    render(<VehicleForm vehicle={existing} vehicles={[existing]} today="2026-12-19" onSave={onSave} onRename={onRename} onClose={() => {}} />);
    const user = userEvent.setup();
    const plate = screen.getByLabelText('Plaka');
    expect(plate).toBeEnabled();
    await user.clear(plate);
    await user.type(plate, '34 abc 128');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(onRename).toHaveBeenCalledWith('34ABC123', expect.objectContaining({ plateNorm: '34ABC128', plate: '34 ABC 128', ownerName: 'Ali' }));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('başka araca ait plakaya ya da geçersiz plakaya değiştirilemez', async () => {
    const other = { ...existing, plateNorm: '34ABC128', plate: '34 ABC 128' };
    const onRename = vi.fn(async () => {});
    render(<VehicleForm vehicle={existing} vehicles={[existing, other]} today="2026-12-19" onSave={vi.fn()} onRename={onRename} onClose={() => {}} />);
    const user = userEvent.setup();
    const plate = screen.getByLabelText('Plaka');
    await user.clear(plate); await user.type(plate, '34ABC128');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(screen.getByText('Bu plaka zaten kayıtlı')).toBeInTheDocument();
    await user.clear(plate); await user.type(plate, '99 X 1');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(screen.getByText('Geçersiz plaka')).toBeInTheDocument();
    expect(onRename).not.toHaveBeenCalled();
  });

  it('plaka başka araçta kayıtlıysa iki aracı birleştirmeyi önerir', async () => {
    const other = { ...existing, plateNorm: '34ABC128', plate: '34 ABC 128', active: false };
    const onRename = vi.fn(async () => {});
    const onMerge = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<VehicleForm vehicle={existing} vehicles={[existing, other]} today="2026-12-19" onSave={vi.fn()} onRename={onRename} onMerge={onMerge} onClose={onClose} />);
    const user = userEvent.setup();
    const plate = screen.getByLabelText('Plaka');
    await user.clear(plate); await user.type(plate, '34 abc 128');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(screen.getByText(/34 ABC 128 plakası başka bir araçta kayıtlı \(pasif\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'İki aracı birleştir' }));
    expect(onMerge).toHaveBeenCalledWith('34ABC123', '34ABC128');
    expect(onRename).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});
