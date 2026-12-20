import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { UpdateBanner } from './UpdateBanner';

describe('Güncelleme şeridi', () => {
  it('yeni sürüm varsa gösterir; Güncelle dosyayı açar', async () => {
    const open = vi.fn();
    render(<UpdateBanner check={async () => ({ name: '2026.12.21-0900', url: 'https://x.web.app/apk/a.apk' })} open={open} />);
    expect(await screen.findByText('Yeni sürüm var (2026.12.21-0900)')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Güncelle' }));
    expect(open).toHaveBeenCalledWith('https://x.web.app/apk/a.apk');
    expect(await screen.findByText(/İnen dosyaya dokunup Yükle/)).toBeInTheDocument();
  });
  it('güncelleme yoksa hiçbir şey göstermez', async () => {
    const check = vi.fn(async () => null);
    const { container } = render(<UpdateBanner check={check} open={vi.fn()} />);
    await vi.waitFor(() => expect(check).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
  it('Sonra ile kapanır', async () => {
    render(<UpdateBanner check={async () => ({ name: 'v2', url: 'https://x/a.apk' })} open={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Sonra' }));
    expect(screen.queryByText(/Yeni sürüm var/)).not.toBeInTheDocument();
  });
});
