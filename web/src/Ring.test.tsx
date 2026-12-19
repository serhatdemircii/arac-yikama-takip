import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Ring } from './Ring';

it('Ring yüzdeyi erişilebilir etiketle gösterir', () => {
  render(<Ring value={0.7} />);
  expect(screen.getByRole('img', { name: '%70' })).toBeInTheDocument();
});
it('Ring 0–1 dışını sınırlar', () => {
  render(<Ring value={1.4} />);
  expect(screen.getByRole('img', { name: '%100' })).toBeInTheDocument();
});
