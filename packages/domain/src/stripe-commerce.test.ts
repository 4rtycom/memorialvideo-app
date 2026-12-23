import { describe, expect, it } from 'vitest';

import {
  parseStripeCommerceEvent,
  planStripeCheckoutSession,
  stripeCheckoutConfigured,
  stripeConsumerPackCheckoutConfigured,
} from './stripe-commerce';

describe('stripe commerce mapping', () => {
  it('plans a Memorial Pack Checkout Session without PII', () => {
    const session = planStripeCheckoutSession({
      orderId: 'ord_abcdef12',
      packageKey: 'ceremony',
      projectPublicId: 'mv_opaque_project',
      consumerPackId: 'life-story',
      priceId: 'price_test_memorial',
      successUrl: 'https://example.test/success',
      cancelUrl: 'https://example.test/cancel',
      integrationSuffix: 'abcdefgh',
    });
    expect(session.mode).toBe('payment');
    expect(session.line_items).toEqual([{ price: 'price_test_memorial', quantity: 1 }]);
    expect(session.metadata).toEqual({
      order_id: 'ord_abcdef12',
      package_key: 'ceremony',
      project_public_id: 'mv_opaque_project',
      consumer_pack_id: 'life-story',
    });
    expect(JSON.stringify(session)).not.toMatch(/email|@|sk_live|whsec_/);
  });

  it('maps checkout.session.completed when payment_status is paid', () => {
    const parsed = parseStripeCommerceEvent({
      id: 'evt_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_1',
          client_reference_id: 'ord_abcdef12',
          payment_status: 'paid',
          metadata: {
            order_id: 'ord_abcdef12',
            package_key: 'ceremony',
            project_public_id: 'mv_opaque',
          },
        },
      },
    });
    expect(parsed).toMatchObject({
      ok: true,
      eventType: 'checkout.completed',
      orderId: 'ord_abcdef12',
      projectPublicId: 'mv_opaque',
    });
  });

  it('ignores unpaid completed sessions and unknown types', () => {
    expect(
      parseStripeCommerceEvent({
        id: 'evt_2',
        type: 'checkout.session.completed',
        data: { object: { metadata: { order_id: 'ord_x' }, payment_status: 'unpaid' } },
      }),
    ).toEqual({ ok: false, reason: 'ignored' });
    expect(parseStripeCommerceEvent({ id: 'evt_3', type: 'customer.created', data: { object: {} } })).toEqual({
      ok: false,
      reason: 'ignored',
    });
  });

  it('requires secret, webhook secret, and price_ id', () => {
    expect(
      stripeCheckoutConfigured({
        secretKey: 'sk_test_xxxxxxxxxx',
        webhookSecret: 'whsec_xxxxxxxxxx',
        priceId: 'price_abc',
      }),
    ).toBe(true);
    expect(
      stripeCheckoutConfigured({
        secretKey: 'sk_test_xxxxxxxxxx',
        webhookSecret: 'whsec_xxxxxxxxxx',
        priceId: undefined,
      }),
    ).toBe(false);
  });

  it('requires the single product Price ID before checkout is configured', () => {
    expect(
      stripeConsumerPackCheckoutConfigured({
        secretKey: 'sk_test_xxxxxxxxxx',
        webhookSecret: 'whsec_xxxxxxxxxx',
        priceId: 'price_single',
      }),
    ).toBe(true);
    expect(
      stripeConsumerPackCheckoutConfigured({
        secretKey: 'sk_test_xxxxxxxxxx',
        webhookSecret: 'whsec_xxxxxxxxxx',
        priceId: undefined,
      }),
    ).toBe(false);
  });

  it('maps legacy pack ids in webhook metadata onto the single product', () => {
    const parsed = parseStripeCommerceEvent({
      id: 'evt_legacy',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_legacy',
          payment_status: 'paid',
          client_reference_id: 'ord_legacy_0001',
          metadata: { consumer_pack_id: 'forever-legacy' },
        },
      },
    });
    expect(parsed.ok && parsed.consumerPackId).toBe('life-story');
  });
});
