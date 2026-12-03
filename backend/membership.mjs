const accessCookie = '__Host-bia-access';
const refreshCookie = '__Host-bia-refresh';
const hintCookie = '__Host-bia-account';
const plan = 'no_ads_one_time_v1';
const sessionDays = 30;
const secondsInDay = 86400;
const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

class UpstreamError extends Error {
  constructor(service, status) {
    super(service);
    this.status = status;
  }
}

function settings(env) {
  if (env.PUBLIC_MEMBERSHIP_ENABLED !== '1' || env.SITE_PREVIEW === '1' ||
      ['preview', 'development'].includes(env.VERCEL_ENV)) return null;
  const origin = new URL(env.PUBLIC_SITE_URL).origin;
  const supabase = new URL(env.SUPABASE_URL);
  if (!origin.startsWith('https://') || supabase.protocol !== 'https:' ||
      !env.SUPABASE_PUBLISHABLE_KEY || !env.SUPABASE_SERVICE_ROLE_KEY ||
      !/^sk_(?:test|live)_/.test(env.STRIPE_SECRET_KEY || '') ||
      !/^price_[a-zA-Z0-9]+$/.test(env.STRIPE_NO_ADS_PRICE_ID || '')) return null;
  return {origin, supabase: supabase.origin, publicKey: env.SUPABASE_PUBLISHABLE_KEY,
    backendKey: env.SUPABASE_SERVICE_ROLE_KEY, stripeKey: env.STRIPE_SECRET_KEY,
    priceId: env.STRIPE_NO_ADS_PRICE_ID};
}

function cookie(name, value, age, httpOnly = true) {
  return name + '=' + encodeURIComponent(value) + '; Max-Age=' + age +
    '; Path=/; Secure; SameSite=Lax' + (httpOnly ? '; HttpOnly' : '');
}

function saveSession(headers, session) {
  const sessionAge = sessionDays * secondsInDay;
  headers.append('Set-Cookie', cookie(accessCookie, session.access_token, Math.max(1, Number(session.expires_in) || 3600)));
  headers.append('Set-Cookie', cookie(refreshCookie, session.refresh_token, sessionAge));
  headers.append('Set-Cookie', cookie(hintCookie, '1', sessionAge, false));
}

function clearSession(headers) {
  headers.append('Set-Cookie', cookie(accessCookie, '', 0));
  headers.append('Set-Cookie', cookie(refreshCookie, '', 0));
  headers.append('Set-Cookie', cookie(hintCookie, '', 0, false));
}

function findCookie(request, name) {
  const value = (request.headers.get('Cookie') || '').split(';')
    .map(part => part.trim()).find(part => part.startsWith(name + '='));
  if (!value) return '';
  try {
    return decodeURIComponent(value.slice(name.length + 1));
  } catch {
    return '';
  }
}

async function call(service, url, options = {}) {
  const response = await fetch(url, {...options, signal: AbortSignal.timeout(7000)});
  if (!response.ok) throw new UpstreamError(service, response.status);
  const payload = await response.text();
  return payload ? JSON.parse(payload) : null;
}

function auth(config, route, {method = 'GET', data, token} = {}) {
  const headers = {apikey: config.publicKey, 'Content-Type': 'application/json'};
  if (token) headers.Authorization = 'Bearer ' + token;
  return call('Supabase Auth', config.supabase + '/auth/v1/' + route,
    {method, headers, body: data ? JSON.stringify(data) : undefined});
}

async function account(config, request, headers) {
  const access = findCookie(request, accessCookie);
  const refresh = findCookie(request, refreshCookie);
  if (access) {
    try {
      const user = await auth(config, 'user', {token: access});
      return uuidPattern.test(user?.id) ? user : null;
    } catch (error) {
      if (!(error instanceof UpstreamError) || ![401, 403].includes(error.status)) throw error;
    }
  }
  if (!refresh) return null;
  try {
    const session = await auth(config, 'token?grant_type=refresh_token', {
      method: 'POST', data: {refresh_token: refresh},
    });
    if (!session.access_token || !session.refresh_token || !uuidPattern.test(session.user?.id)) return null;
    saveSession(headers, session);
    return session.user;
  } catch (error) {
    if (error instanceof UpstreamError && [400, 401, 403].includes(error.status)) return null;
    throw error;
  }
}

function database(config, route, {method = 'GET', data, prefer} = {}) {
  const headers = {apikey: config.backendKey, 'Content-Type': 'application/json'};
  if (!config.backendKey.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + config.backendKey;
  if (prefer) headers.Prefer = prefer;
  return call('Supabase Data API', config.supabase + '/rest/v1/' + route,
    {method, headers, body: data ? JSON.stringify(data) : undefined});
}

function stripe(config, path, {data, key} = {}) {
  const headers = {Authorization: 'Bearer ' + config.stripeKey, 'Stripe-Version': '2025-02-24.acacia'};
  if (key) headers['Idempotency-Key'] = key;
  const body = data ? new URLSearchParams(data) : undefined;
  return call('Stripe', 'https://api.stripe.com/v1/' + path,
    {method: body ? 'POST' : 'GET', headers, body});
}

async function customerOf(config, userId) {
  const rows = await database(config, 'biblioteca_customers?select=stripe_customer&user_id=eq.' + userId);
  return rows[0]?.stripe_customer || null;
}

async function createCustomer(config, userId) {
  const customer = await stripe(config, 'customers', {
    data: {'metadata[biblioteca_account]': userId}, key: 'bia-customer-' + userId,
  });
  await database(config, 'biblioteca_customers?on_conflict=user_id', {
    method: 'POST', data: {user_id: userId, stripe_customer: customer.id},
    prefer: 'resolution=ignore-duplicates,return=minimal',
  });
  const saved = await customerOf(config, userId);
  if (!saved) throw new Error('No se pudo guardar el cliente');
  return saved;
}

async function hasAccess(config, customer, userId) {
  if (!customer) return false;
  let after;
  do {
    const query = new URLSearchParams({customer, limit: '50', 'expand[]': 'data.latest_charge'});
    if (after) query.set('starting_after', after);
    const page = await stripe(config, 'payment_intents?' + query);
    if (page.data.some(intent => {
      const charge = intent.latest_charge;
      return intent.status === 'succeeded' && intent.amount_received > 0 &&
        intent.metadata?.biblioteca_plan === plan && intent.metadata?.biblioteca_account === userId &&
        charge?.paid === true && charge.refunded === false && charge.disputed === false &&
        charge.amount_refunded === 0;
    })) return true;
    const next = page.has_more ? page.data.at(-1)?.id : null;
    if (page.has_more && (!next || next === after)) throw new Error('Paginación de Stripe inválida');
    after = next;
  } while (after);
  return false;
}

async function checkout(config, customer, userId) {
  const [reservation] = await database(config, 'rpc/biblioteca_reserve_checkout',
    {method: 'POST', data: {account_id: userId}});
  const data = {
    mode: 'payment',
    customer,
    client_reference_id: userId,
    'line_items[0][price]': config.priceId,
    'line_items[0][quantity]': '1',
    'payment_method_types[0]': 'card',
    'payment_intent_data[metadata][biblioteca_plan]': plan,
    'payment_intent_data[metadata][biblioteca_account]': userId,
    expires_at: String(reservation.expires_epoch),
    success_url: config.origin + '/sin-anuncios.html?pago=de-vuelta',
    cancel_url: config.origin + '/sin-anuncios.html?pago=cancelado',
  };
  const session = await stripe(config, 'checkout/sessions', {
    data, key: 'bia-checkout-' + reservation.attempt_id,
  });
  const checkoutUrl = new URL(session.url);
  if (checkoutUrl.origin !== 'https://checkout.stripe.com') throw new Error('URL de pago no válida');
  return checkoutUrl.href;
}

export async function membership(request, env) {
  const headers = new Headers({'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex',
    'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff'});
  const reply = (status, data) => new Response(JSON.stringify(data), {status, headers});
  try {
    const config = settings(env);
    if (!config) return reply(503, {error: 'La cuenta sin anuncios todavía no está habilitada.'});
    if (new URL(request.url).origin !== config.origin) return reply(403, {error: 'Dominio no autorizado.'});

    let action = 'status';
    let body = {};
    if (request.method === 'POST') {
      if (request.headers.get('Origin') !== config.origin ||
          !request.headers.get('Content-Type')?.startsWith('application/json')) {
        return reply(403, {error: 'Origen no autorizado.'});
      }
      if (Number(request.headers.get('Content-Length')) > 1024) return reply(413, {error: 'Petición demasiado larga.'});
      const payload = await request.text();
      if (payload.length > 1024) return reply(413, {error: 'Petición demasiado larga.'});
      try {
        body = JSON.parse(payload);
      } catch {
        return reply(400, {error: 'Petición inválida.'});
      }
      action = body?.action;
      if (!['send', 'verify', 'checkout', 'logout'].includes(action)) return reply(400, {error: 'Acción inválida.'});
    } else if (request.method !== 'GET') {
      headers.set('Allow', 'GET, POST');
      return reply(405, {error: 'Método inválido.'});
    }

    if (action === 'logout') {
      const access = findCookie(request, accessCookie);
      if (access) {
        try {
          await auth(config, 'logout?scope=local', {method: 'POST', token: access});
        } catch {
          // Even an expired or unreachable session is cleared on this device.
        }
      }
      clearSession(headers);
      return reply(200, {ok: true});
    }

    if (action === 'send' || action === 'verify') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (email.length > 254 || !emailPattern.test(email)) return reply(400, {error: 'Introduce un correo válido.'});
      if (action === 'send') {
        await auth(config, 'otp', {method: 'POST', data: {email, create_user: true}});
        return reply(200, {ok: true});
      }
      if (typeof body.code !== 'string' || !/^\d{6,10}$/.test(body.code)) return reply(400, {error: 'Introduce el código del correo.'});
      const session = await auth(config, 'verify', {method: 'POST', data: {email, token: body.code, type: 'email'}});
      if (!session.access_token || !session.refresh_token) throw new Error('Supabase no devolvió una sesión');
      saveSession(headers, session);
      return reply(200, {ok: true});
    }

    const user = await account(config, request, headers);
    if (!user) return reply(401, {error: 'Inicia sesión para continuar.'});
    const customer = await customerOf(config, user.id);
    const paid = await hasAccess(config, customer, user.id);
    if (action === 'status') return reply(200, {paid});
    if (paid) return reply(200, {paid: true});
    const buyer = customer || await createCustomer(config, user.id);
    return reply(200, {url: await checkout(config, buyer, user.id)});
  } catch (error) {
    if (error instanceof UpstreamError && error.message === 'Supabase Auth') {
      if (error.status === 429) return reply(429, {error: 'Hay demasiadas solicitudes. Espera un minuto y vuelve a intentarlo.'});
      if ([400, 401, 403, 422].includes(error.status)) {
        return reply(400, {error: 'El código o la solicitud no son válidos. Solicita un código nuevo.'});
      }
    }
    return reply(503, {error: 'No se pudo comprobar la cuenta o preparar el pago. Prueba en unos minutos.'});
  }
}
