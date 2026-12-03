import assert from 'node:assert/strict';
import {test} from 'node:test';
import {membership} from '../backend/membership.mjs';

const env = {
  PUBLIC_MEMBERSHIP_ENABLED: '1',
  PUBLIC_SITE_URL: 'https://bib.example',
  SUPABASE_URL: 'https://auth.example',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
  STRIPE_SECRET_KEY: 'sk_test_mock',
  STRIPE_NO_ADS_PRICE_ID: 'price_testMock',
};
const userId = '72268a9e-6264-4a52-9345-8ef84d130024';
const attempt = '2357646d-66ae-4dd3-83e0-62a086c99830';
const activeSession = '__Host-bia-access=mock-access; __Host-bia-account=1';
const purchaseUrl = 'https://checkout.stripe.com/c/pay/cs_test_mock';

function request(body, {cookie, origin = env.PUBLIC_SITE_URL, query = ''} = {}) {
  const headers = cookie ? {Cookie: cookie} : {};
  return new Request(env.PUBLIC_SITE_URL + '/api/membership' + query,
    body ? {method: 'POST', headers: {...headers, 'Content-Type': 'application/json', Origin: origin},
      body: JSON.stringify(body)} : {headers});
}

function session() {
  return {user: {id: userId}, access_token: 'mock-access', refresh_token: 'mock-refresh', expires_in: 3600};
}

function mockServices(t) {
  const state = {customer: null, intents: [], checkouts: [], emails: [], calls: 0, reservations: 0,
    checkoutIds: new Set(), failStripe: false};
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    state.calls++;
    const url = new URL(input);
    const method = options.method;
    const dbPayload = () => JSON.parse(options.body || '{}');
    if (url.pathname === '/auth/v1/otp') {
      state.emails.push(dbPayload().email);
      return Response.json({});
    }
    if (url.pathname === '/auth/v1/verify') {
      const data = dbPayload();
      assert.equal(data.type, 'email');
      if (data.token !== '123456') return Response.json({}, {status: 403});
      return Response.json(session());
    }
    if (url.pathname === '/auth/v1/user') {
      assert.equal(options.headers.Authorization, 'Bearer mock-access');
      return Response.json({id: userId});
    }
    if (url.pathname === '/auth/v1/token') {
      assert.equal(url.searchParams.get('grant_type'), 'refresh_token');
      assert.equal(dbPayload().refresh_token, 'mock-refresh');
      return Response.json(session());
    }
    if (url.pathname === '/auth/v1/logout') return new Response(null, {status: 204});
    if (url.pathname === '/rest/v1/biblioteca_customers') {
      assert.equal(options.headers.apikey, env.SUPABASE_SERVICE_ROLE_KEY);
      if (method === 'POST') {
        assert.equal(dbPayload().user_id, userId);
        state.customer = dbPayload().stripe_customer;
        return new Response(null, {status: 201});
      }
      assert.equal(url.searchParams.get('user_id'), 'eq.' + userId);
      return Response.json(state.customer ? [{stripe_customer: state.customer}] : []);
    }
    if (url.pathname.endsWith('/rpc/biblioteca_reserve_checkout')) {
      state.reservations++;
      return Response.json([{attempt_id: attempt, expires_epoch: 1900000000}]);
    }
    if (url.pathname === '/v1/customers') {
      assert.equal(options.headers['Idempotency-Key'], 'bia-customer-' + userId);
      return Response.json({id: 'cus_mock'});
    }
    if (url.pathname === '/v1/payment_intents') {
      assert.equal(url.searchParams.get('customer'), state.customer);
      assert.equal(url.searchParams.get('expand[]'), 'data.latest_charge');
      return state.failStripe ? Response.json({}, {status: 500}) :
        Response.json({data: state.intents, has_more: false});
    }
    if (url.pathname === '/v1/checkout/sessions') {
      assert.equal(options.body.get('mode'), 'payment');
      assert.equal(options.body.get('line_items[0][price]'), env.STRIPE_NO_ADS_PRICE_ID);
      assert.equal(options.body.get('payment_intent_data[metadata][biblioteca_account]'), userId);
      assert.equal(options.body.get('expires_at'), '1900000000');
      assert.equal(options.body.get('success_url'), env.PUBLIC_SITE_URL + '/sin-anuncios.html?pago=de-vuelta');
      state.checkouts.push(options.headers['Idempotency-Key']);
      state.checkoutIds.add(options.headers['Idempotency-Key']);
      return Response.json({url: purchaseUrl});
    }
    throw new Error('Solicitud inesperada: ' + url.href);
  });
  return state;
}

test('valida origen, bloquea el cobro como invitado y mantiene la vista previa desactivada', async t => {
  const state = mockServices(t);
  assert.equal((await membership(request({action: 'checkout'}, {origin: 'https://otro.example'}), env)).status, 403);
  assert.equal((await membership(request({action: 'checkout'}), env)).status, 401);
  assert.equal((await membership(request(null, {cookie: activeSession}), {...env, SITE_PREVIEW: '1'})).status, 503);
  assert.equal(state.calls, 0);
});

test('envía OTP, valida el código, renueva y cierra la sesión sin exponer tokens al frontend', async t => {
  const state = mockServices(t);
  const email = 'lector@example.com';
  const sent = await membership(request({action: 'send', email}), env);
  assert.equal(sent.status, 200);
  assert.deepEqual(state.emails, [email]);
  assert.equal((await membership(request({action: 'verify', email, code: '123459'}), env)).status, 400);
  const login = await membership(request({action: 'verify', email, code: '123456'}), env);
  assert.equal(login.status, 200);
  assert.deepEqual(await login.json(), {ok: true});
  const cookies = login.headers.getSetCookie();
  assert.equal(cookies.length, 3);
  assert.match(cookies[0], /Secure; SameSite=Lax; HttpOnly/);
  assert.match(cookies[1], /Secure; SameSite=Lax; HttpOnly/);
  assert.match(cookies[2], /^__Host-bia-account=1;/);
  const refreshed = await membership(request(null, {cookie: '__Host-bia-refresh=mock-refresh'}), env);
  assert.deepEqual(await refreshed.json(), {paid: false});
  assert.equal(refreshed.headers.getSetCookie().length, 3);
  const logout = await membership(request({action: 'logout'}, {cookie: activeSession}), env);
  assert.ok(logout.headers.getSetCookie().every(line => line.includes('Max-Age=0')));
});

test('vuelve a la misma sesión de pago y solo quita anuncios por un cargo válido de esa cuenta', async t => {
  const state = mockServices(t);
  const get = async query => membership(request(null, {cookie: activeSession, query}), env);
  const buy = async () => membership(request({action: 'checkout', paid: true}, {cookie: activeSession}), env);
  assert.deepEqual(await (await get('?pago=de-vuelta')).json(), {paid: false});
  for (const response of await Promise.all([buy(), buy()])) {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {url: purchaseUrl});
  }
  assert.equal(state.reservations, 2);
  assert.deepEqual([...state.checkoutIds], ['bia-checkout-' + attempt]);

  const intent = {status: 'succeeded', amount_received: 499,
    latest_charge: {paid: true, refunded: false, disputed: false, amount_refunded: 0},
    metadata: {biblioteca_plan: 'no_ads_one_time_v1', biblioteca_account: 'other-account'}};
  state.intents = [intent];
  assert.deepEqual(await (await get()).json(), {paid: false});
  intent.metadata.biblioteca_account = userId;
  const confirmed = await get();
  assert.equal(confirmed.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await confirmed.json(), {paid: true});
  assert.deepEqual(await (await buy()).json(), {paid: true});
  assert.equal(state.checkouts.length, 2);
  intent.latest_charge.disputed = true;
  assert.deepEqual(await (await get()).json(), {paid: false});
  intent.latest_charge.disputed = false;
  intent.latest_charge.refunded = true;
  assert.deepEqual(await (await get()).json(), {paid: false});
  state.failStripe = true;
  assert.equal((await get()).status, 503);
});
