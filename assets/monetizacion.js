(() => {
  const config = window.BIBLIOTECA_CONFIG;
  const endpoint = '/api/membership';
  const accountCookie = '__Host-bia-account=1';
  const paymentChange = 'biblioteca:estado-pago';

  async function request(action, details = {}) {
    const options = action ? {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action, ...details}),
    } : {};
    const response = await fetch(endpoint, {...options, cache: 'no-store', signal: AbortSignal.timeout(25000)});
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || 'No se pudo comprobar la cuenta.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function accountPresent() {
    return document.cookie.split(';').some(cookie => cookie.trim() === accountCookie);
  }

  async function addAd(slot) {
    if (!config.ads) return;
    if (config.membership && accountPresent()) {
      try {
        // Check on the server before creating a Google tag. Ambiguous states suppress ads.
        const {paid} = await request();
        if (paid !== false) return;
      } catch {
        return;
      }
    }

    const caption = document.createElement('span');
    caption.textContent = 'Publicidad';
    const ad = document.createElement('ins');
    ad.className = 'adsbygoogle';
    ad.style.display = 'block';
    ad.dataset.adClient = config.ads.publisher;
    ad.dataset.adSlot = config.ads.slot;
    ad.dataset.adFormat = 'auto';
    ad.dataset.fullWidthResponsive = 'true';
    slot.append(caption, ad);
    slot.hidden = false;

    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(config.ads.publisher);
    script.addEventListener('error', () => { slot.hidden = true; });
    document.head.append(script);
    (window.adsbygoogle = window.adsbygoogle || []).push({});
    if (config.membership) {
      window.addEventListener('storage', event => {
        if (event.key === paymentChange) location.reload();
      });
      window.addEventListener('pageshow', event => {
        if (event.persisted && accountPresent()) location.reload();
      });
    }
  }

  function setUpAccount() {
    const get = id => document.getElementById(id);
    const status = get('account-status');
    const emailForm = get('email-form');
    const otpForm = get('otp-form');
    const email = get('account-email');
    const code = get('account-code');
    const purchase = get('purchase');
    const logout = get('logout');
    const refresh = get('refresh-payment');
    const returned = new URLSearchParams(location.search).get('pago');
    let sentTo = '';

    function show(message, {login = false, verify = false, buy = false, signedIn = false, retry = false} = {}) {
      status.textContent = message;
      emailForm.hidden = !login;
      otpForm.hidden = !verify;
      purchase.hidden = !buy;
      logout.hidden = !signedIn;
      refresh.hidden = !retry;
    }

    function notifyOtherPages() {
      try {
        localStorage.setItem(paymentChange, String(Date.now()));
      } catch {
        // Membership still works when local storage is unavailable.
      }
    }

    function showPaid() {
      show('Tu acceso sin anuncios está activo.', {signedIn: true});
      notifyOtherPages();
    }

    async function updateAccount() {
      try {
        const {paid} = await request();
        if (paid) showPaid();
        else if (returned === 'de-vuelta') {
          show('Todavía no aparece un pago confirmado para esta cuenta. Si acabas de pagar, actualiza el estado.', {signedIn: true, retry: true});
        } else {
          show(returned === 'cancelado' ? 'Has vuelto de Stripe sin completar el pago.' : 'Has iniciado sesión. Puedes consultar el precio en Stripe.', {buy: true, signedIn: true});
        }
      } catch (error) {
        if (error.status === 401) show('Introduce tu correo para recuperar o activar el acceso sin anuncios.', {login: true});
        else show(error.status ? error.message : 'La cuenta no responde. Vuelve a intentarlo.', {retry: true, signedIn: accountPresent()});
      }
    }

    function run(control, pending, action) {
      if (control.disabled) return;
      control.disabled = true;
      status.textContent = pending;
      Promise.resolve().then(action).catch(error => {
        status.textContent = error.status ? error.message : 'La solicitud no se completó. Vuelve a intentarlo.';
      }).finally(() => { control.disabled = false; });
    }

    emailForm.addEventListener('submit', event => {
      event.preventDefault();
      const destination = email.value.trim();
      run(event.submitter, 'Enviando un código…', async () => {
        await request('send', {email: destination});
        sentTo = destination;
        code.value = '';
        show('Introduce el código que enviamos a ' + sentTo + '.', {verify: true});
        code.focus();
      });
    });

    otpForm.addEventListener('submit', event => {
      event.preventDefault();
      run(event.submitter, 'Comprobando el código…', async () => {
        await request('verify', {email: sentTo, code: code.value});
        await updateAccount();
      });
    });

    get('change-email').addEventListener('click', () => {
      show('Introduce el correo para recibir un nuevo código.', {login: true});
      email.focus();
    });

    purchase.addEventListener('click', () => run(purchase, 'Preparando el pago…', async () => {
      const result = await request('checkout');
      if (result.paid) showPaid();
      else if (new URL(result.url).origin === 'https://checkout.stripe.com') location.assign(result.url);
    }));

    logout.addEventListener('click', () => run(logout, 'Cerrando sesión…', async () => {
      await request('logout');
      notifyOtherPages();
      location.replace('/sin-anuncios.html');
    }));

    refresh.addEventListener('click', () => run(refresh, 'Comprobando el estado…', updateAccount));
    updateAccount();

    window.addEventListener('pageshow', event => {
      if (event.persisted) updateAccount();
    });
  }

  const slot = document.getElementById('ad-slot');
  if (slot) addAd(slot);
  if (config.membership && document.getElementById('account-status')) setUpAccount();
})();
