import test from 'node:test';
import assert from 'node:assert/strict';
import { googleRedirectUrl, readAccountConfig, readGoogleCallback } from '../src/account.js';

const publicKey = 'sb_publishable_test_value';

test('la cuenta opcional acepta un origen Supabase y solo una clave publicable', () => {
  assert.equal(readAccountConfig(null), null);
  assert.deepEqual(readAccountConfig({ url: 'https://example.supabase.co/', publishableKey: publicKey }), {
    url: 'https://example.supabase.co', publishableKey: publicKey,
  });
  assert.equal(readAccountConfig({ url: 'http://127.0.0.1:54321', publishableKey: publicKey }).url, 'http://127.0.0.1:54321');
  for (const url of ['http://example.supabase.co', 'https://example.supabase.co/api', 'https://example.supabase.co/?url=2',
    'https://example.supabase.co/#url', 'https://user@example.supabase.co', '//example.supabase.co']) {
    assert.equal(readAccountConfig({ url, publishableKey: publicKey }), null, url);
  }
  assert.equal(readAccountConfig({ url: 'https://example.supabase.co', publishableKey: 'sb_secret_do_not_share' }), null);
});

test('volver de Google conserva el subdirectorio de GitHub Pages y nunca reenvía parámetros del juego', () => {
  assert.equal(googleRedirectUrl('https://example.github.io/Moncloa/index.html?next=https://otra.example#pais'), 'https://example.github.io/Moncloa/');
  assert.equal(googleRedirectUrl('http://127.0.0.1:4173/#despacho'), 'http://127.0.0.1:4173/');
});

test('el retorno PKCE extrae el código pero lo retira de la dirección, sin borrar la ruta del juego', () => {
  assert.deepEqual(readGoogleCallback('https://example.github.io/Moncloa/?code=one-time%2Btest&vista=juego#balance'), {
    code: 'one-time+test', cleanUrl: 'https://example.github.io/Moncloa/?vista=juego#balance',
  });
  assert.equal(readGoogleCallback('https://example.github.io/Moncloa/?vista=juego#despacho'), null);
});

test('una cancelación o un retorno implícito no se convierte en una sesión ni deja datos OAuth en la URL', () => {
  for (const suffix of ['?error=access_denied&error_description=private', '#error=access_denied&error_code=cancelled',
    '#access_token=not-a-session&refresh_token=ignored', '?code=unused#error=access_denied']) {
    assert.deepEqual(readGoogleCallback(`https://example.github.io/Moncloa/${suffix}`), {
      code: null, cleanUrl: 'https://example.github.io/Moncloa/',
    });
  }
});
