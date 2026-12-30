import type { PaymentProvider } from '@prisma/client';
import { env } from '../../../config/env';
import { badRequest } from '../../../lib/errors';
import { sandboxPaymentProvider } from './sandbox.provider';
import type { PaymentProviderAdapter } from './types';

/**
 * Provider registry. Only the sandbox adapter ships in this repository because
 * no production payment credentials were available. To integrate a real PSP,
 * implement PaymentProviderAdapter and register it here (see
 * docs/payment-integration.md).
 */
const registry: PaymentProviderAdapter[] = [sandboxPaymentProvider];

export function getPaymentProviderByName(name: string): PaymentProviderAdapter {
  const provider = registry.find((p) => p.name === name);
  if (!provider) throw badRequest(`Unsupported payment provider "${name}"`, undefined, 'UNSUPPORTED_PAYMENT_PROVIDER');
  return provider;
}

export function getPaymentProvider(provider: PaymentProvider): PaymentProviderAdapter {
  const found = registry.find((p) => p.prismaProvider === provider);
  if (!found) throw badRequest(`Payment provider ${provider} does not support online operations`, undefined, 'UNSUPPORTED_PAYMENT_PROVIDER');
  return found;
}

export function getConfiguredOnlineProvider(): PaymentProviderAdapter {
  return getPaymentProviderByName(env.PAYMENT_PROVIDER);
}

export function listRegisteredProviders(): Array<{ name: string; prismaProvider: PaymentProvider; isSandbox: boolean; configured: boolean }> {
  return registry.map((p) => ({ name: p.name, prismaProvider: p.prismaProvider, isSandbox: p.isSandbox, configured: p.name === env.PAYMENT_PROVIDER }));
}

export type { PaymentProviderAdapter } from './types';
