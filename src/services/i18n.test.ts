import test from 'node:test';
import assert from 'node:assert/strict';
import { translateUI, UI_TRANSLATIONS, type TranslationKey } from './i18n.ts';

test('translateUI returns English translation by default', () => {
  const result = translateUI('channels', 'en');
  assert.equal(result, 'Channels');

  const voiceCall = translateUI('voiceCall', 'en');
  assert.equal(voiceCall, 'Voice Call');
});

test('translateUI translates keys into Gujarati, Spanish, French, German, Chinese, Japanese, Hindi, and others', () => {
  assert.equal(translateUI('channels', 'gu'), 'ચેનલો');
  assert.equal(translateUI('channels', 'Gujarati'), 'ચેનલો');
  assert.equal(translateUI('channels', 'ગુજરાતી'), 'ચેનલો');
  assert.equal(translateUI('callAnalytics', 'gu'), 'કૉલ વિશ્લેષણ');
  assert.equal(translateUI('typeMessage', 'gu-IN'), 'એન્ક્રિપ્ટેડ સંદેશ લખો...');
  assert.equal(translateUI('channels', 'es'), 'Canales');
  assert.equal(translateUI('channels', 'fr'), 'Canaux');
  assert.equal(translateUI('channels', 'de'), 'Kanäle');
  assert.equal(translateUI('channels', 'zh'), '频道');
  assert.equal(translateUI('channels', 'ja'), 'チャンネル');
  assert.equal(translateUI('channels', 'hi'), 'चैनल');
  assert.equal(translateUI('channels', 'ar'), 'القنوات');
});

test('translateUI falls back gracefully when key is unknown or language code has prefix', () => {
  // Prefix matching: 'es-ES' -> 'es'
  assert.equal(translateUI('typeMessage', 'es-ES'), 'Escribe un mensaje cifrado...');

  // Fallback to English when key not in language
  const fallback = translateUI('appTitle' as TranslationKey, 'unknown_lang', 'TeamPulse');
  assert.equal(fallback, 'TeamPulse');
});

test('UI_TRANSLATIONS contains valid dictionaries for all 21 supported languages including Gujarati', () => {
  const expectedLangs = ['en', 'gu', 'es', 'fr', 'de', 'zh', 'ja', 'hi', 'ar', 'pt', 'ru', 'it', 'ko', 'nl', 'vi', 'id', 'tr', 'pl', 'th', 'uk', 'sv'];
  for (const lang of expectedLangs) {
    assert.ok(UI_TRANSLATIONS[lang], `Expected language ${lang} to exist in UI_TRANSLATIONS`);
    assert.ok(UI_TRANSLATIONS[lang].channels, `Expected ${lang} to have 'channels' translation`);
    assert.ok(UI_TRANSLATIONS[lang].searchPlaceholder, `Expected ${lang} to have 'searchPlaceholder' translation`);
    assert.ok(UI_TRANSLATIONS[lang].typeMessage, `Expected ${lang} to have 'typeMessage' translation`);
  }
});
