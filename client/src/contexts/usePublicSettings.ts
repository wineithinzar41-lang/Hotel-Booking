import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { PublicSettings } from '../lib/types';

const FALLBACK: PublicSettings = {
  id: 'fallback',
  name: 'LuxeStay Grand Yangon',
  tagline: 'A refined retreat on the Yangon riverside',
  descriptionEn: '',
  descriptionMm: null,
  starRating: 5,
  email: 'reservations@luxestay.com',
  phone: '+95 1 234 5678',
  address: '18 Strand Road, Kyauktada Township',
  city: 'Yangon',
  country: 'Myanmar',
  logoUrl: null,
  coverImageUrl: null,
  currency: 'USD',
  checkInTime: '14:00',
  checkOutTime: '12:00',
  taxRatePercent: 10,
  serviceChargePercent: 5,
  freeCancellationHours: 48,
  cancellationFeePercent: 50,
  cancellationPolicyEn: '',
  cancellationPolicyMm: null,
  latitude: null,
  longitude: null,
  updatedAt: '',
};

function cookieCsrf(): string | null {
  const match = document.cookie.match(/(?:^|; )lx_csrf=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function usePublicSettings() {
  const query = useQuery({
    queryKey: ['settings', 'public'],
    queryFn: async () => (await api.get<PublicSettings>('/settings/public')).data,
    staleTime: 5 * 60 * 1000,
  });
  return { settings: query.data ?? FALLBACK, isLoading: query.isLoading, query };
}

export { cookieCsrf };
