import { expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import type { Vehicle } from '@ayt/shared';
import { Vehicles } from './Vehicles';
import { renderWithStore } from '../test-utils';

it('araç listesinde son km görünür', async () => {
  const store = await renderWithStore(<Vehicles />, 'yetkili');
  let vs: Vehicle[] = [];
  store.watchVehicles((x) => { vs = x; })();
  const car = vs.filter((v) => v.active).sort((a, b) => a.plateNorm.localeCompare(b.plateNorm))[0];
  await store.markArrived('2027-01-05', car.plateNorm, 'u', { uid: 'u', name: 'Ali' }, { km: 85400, checks: [] });
  expect(await screen.findByText(/Son km: 85\.400/)).toBeInTheDocument();
});
