import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { createDemoStore } from '../data/demoStore';
import { TEST_NOW } from '../test-utils';

async function open(as: 'yetkili' | 'personel') {
  localStorage.clear();
  const store = createDemoStore(() => TEST_NOW);
  await store.signIn(as, '');
  window.history.pushState({}, '', '/');
  render(<App store={store} />);
  return { store, user: userEvent.setup() };
}
beforeEach(() => { window.history.pushState({}, '', '/'); });

async function openAccount(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /hesabım$/ }));
  return screen.findByRole('dialog', { name: 'Hesabım' });
}

describe('Hesabım: şifre değiştirme', () => {
  it('personel de kendi şifresini değiştirir (mevcut şifre ve iki kez yeni şifre)', async () => {
    const { store, user } = await open('personel');
    const change = vi.fn(async () => {});
    store.changePassword = change;
    const dialog = await openAccount(user);
    await user.click(within(dialog).getByRole('button', { name: 'Şifremi değiştir' }));
    await user.type(within(dialog).getByLabelText('Mevcut şifre'), 'eski123');
    await user.type(within(dialog).getByLabelText('Yeni şifre'), 'yeni1234');
    await user.type(within(dialog).getByLabelText('Yeni şifre (tekrar)'), 'yeni1234');
    await user.click(within(dialog).getByRole('button', { name: 'Şifreyi kaydet' }));
    expect(change).toHaveBeenCalledWith('eski123', 'yeni1234');
    expect(await within(dialog).findByText('Şifreniz değiştirildi.')).toBeInTheDocument();
  });

  it('kısa ya da eşleşmeyen yeni şifreyi kabul etmez; mevcut şifre yanlışsa söyler', async () => {
    const { store, user } = await open('yetkili');
    store.changePassword = async () => { throw new Error('Mevcut şifre yanlış.'); };
    const dialog = await openAccount(user);
    await user.click(within(dialog).getByRole('button', { name: 'Şifremi değiştir' }));
    await user.type(within(dialog).getByLabelText('Mevcut şifre'), 'eski123');
    await user.type(within(dialog).getByLabelText('Yeni şifre'), '123');
    await user.type(within(dialog).getByLabelText('Yeni şifre (tekrar)'), '123');
    await user.click(within(dialog).getByRole('button', { name: 'Şifreyi kaydet' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('en az 6 karakter');
    await user.clear(within(dialog).getByLabelText('Yeni şifre'));
    await user.type(within(dialog).getByLabelText('Yeni şifre'), 'yeni1234');
    await user.clear(within(dialog).getByLabelText('Yeni şifre (tekrar)'));
    await user.type(within(dialog).getByLabelText('Yeni şifre (tekrar)'), 'yeni9999');
    await user.click(within(dialog).getByRole('button', { name: 'Şifreyi kaydet' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Yeni şifreler aynı değil');
    await user.clear(within(dialog).getByLabelText('Yeni şifre (tekrar)'));
    await user.type(within(dialog).getByLabelText('Yeni şifre (tekrar)'), 'yeni1234');
    await user.click(within(dialog).getByRole('button', { name: 'Şifreyi kaydet' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Mevcut şifre yanlış.');
  });

  it('çıkış yap hesabım penceresinden yapılır', async () => {
    const { user } = await open('personel');
    const dialog = await openAccount(user);
    await user.click(within(dialog).getByRole('button', { name: 'Çıkış yap' }));
    await user.click(await screen.findByRole('button', { name: 'Evet' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Hesabım' })).toBeNull());
    expect(await screen.findByRole('button', { name: 'Personel olarak gir' })).toBeInTheDocument();
  });
});
