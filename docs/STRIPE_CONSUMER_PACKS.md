# Stripe checkout: one product (Gate A / MV-AUD-001)

Owner decision: Memorialvideo.app sells **one product**.

| Product | Amount | Film included | Env Price ID |
| --- | --- | --- | --- |
| Memorialvideo | €49, one-off | up to 20 minutes | `STRIPE_PRICE_ID` |

This replaces the earlier three-pack line-up (€29 / €49 / €79). Internally the product keeps the id `life-story`; stored selections and Stripe metadata with the old ids (`memorial-tribute`, `forever-legacy`) are read and mapped onto it.

A film longer than 20 minutes cannot be bought until it is shortened (owner decision 2026-12-04). The buy button is hidden and the family is asked to leave out memories or a song; `POST /api/checkout` and the local fulfil route answer `409 film_too_long`. Nothing is trimmed automatically.

## Required environment

```bash
STRIPE_SECRET_KEY=sk_test_…          # or sk_live_…
STRIPE_WEBHOOK_SECRET=whsec_…
STRIPE_PRICE_ID=price_…
NEXT_PUBLIC_APP_URL=https://your-app.example
```

Fallback: `STRIPE_PRICE_LIFE_STORY` is used only when `STRIPE_PRICE_ID` is unset.

Without these secrets the app stays honest:

- `APP_ENV=local` → local fake fulfill only (not paid COMPLETE)
- preview / staging / production → `503 stripe_not_configured` with `requiredEnv` listed (XB-005)

## Stripe Dashboard setup

1. Create one **one-time** Product (EUR): Memorialvideo — €49.00
2. Copy its Price id (`price_…`) into `STRIPE_PRICE_ID`.
3. Add a webhook endpoint: `https://<host>/api/checkout/webhook`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `checkout.session.async_payment_failed`, `charge.refunded`, `charge.dispute.created`
4. Copy the webhook signing secret into `STRIPE_WEBHOOK_SECRET`.
5. Redeploy / restart so the process picks up env (do not invent secrets in code).

## Runtime flow

1. The family sees the product and the projected film length on `/share`.
2. `POST /api/checkout` creates a PENDING order and a Stripe Checkout Session for `STRIPE_PRICE_ID`. Metadata includes `consumer_pack_id=life-story`.
3. Entitlement (`ceremony` / Memorial Pack) is granted **only** by the signed webhook — never by the success redirect.

## Verification checklist (before calling paid launch ready)

- [ ] Test-mode Checkout completes for the €49 Price ID
- [ ] Webhook grants entitlement; replay is idempotent
- [ ] Cancel / expire leaves entitlement inactive
- [ ] Production host without secrets returns `stripe_not_configured` (no fake paid COMPLETE)
- [ ] Film over 20:00 shows the shorten notice, has no buy button, and `POST /api/checkout` returns `409 film_too_long`
