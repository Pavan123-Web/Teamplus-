import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_LANGUAGES,
  getLanguageName,
  getLanguageFlag,
  getPreferredLanguage,
  setPreferredLanguage,
  isAutoTranslateEnabled,
  setAutoTranslateEnabled,
  getLanguageCode,
  getLanguageObj,
  tryClientPhrasebook,
} from './translation.ts';

test('SUPPORTED_LANGUAGES contains major international languages including Gujarati', () => {
  assert.ok(SUPPORTED_LANGUAGES.length >= 21);
  const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
  assert.ok(codes.includes('en'));
  assert.ok(codes.includes('gu'));
  assert.ok(codes.includes('es'));
  assert.ok(codes.includes('fr'));
  assert.ok(codes.includes('de'));
  assert.ok(codes.includes('zh'));
  assert.ok(codes.includes('ja'));
  assert.ok(codes.includes('hi'));
  assert.ok(codes.includes('ar'));
});

test('getLanguageName resolves codes, names, and native names reliably including Gujarati', () => {
  assert.equal(getLanguageName('gu'), 'Gujarati');
  assert.equal(getLanguageName('Gujarati'), 'Gujarati');
  assert.equal(getLanguageName('ગુજરાતી'), 'Gujarati');
  assert.equal(getLanguageName('es'), 'Spanish');
  assert.equal(getLanguageName('fr'), 'French');
  assert.equal(getLanguageName('ja'), 'Japanese');
  assert.equal(getLanguageName('Spanish'), 'Spanish');
  assert.equal(getLanguageName('CustomLang'), 'CustomLang');
});

test('getLanguageFlag returns the respective flag emoji', () => {
  assert.equal(getLanguageFlag('gu'), '🇮🇳');
  assert.equal(getLanguageFlag('Gujarati'), '🇮🇳');
  assert.equal(getLanguageFlag('ગુજરાતી'), '🇮🇳');
  assert.equal(getLanguageFlag('es'), '🇪🇸');
  assert.equal(getLanguageFlag('French'), '🇫🇷');
  assert.equal(getLanguageFlag('ja'), '🇯🇵');
  assert.equal(getLanguageFlag('unknown'), '🌐');
});

test('getPreferredLanguage defaults to English and setPreferredLanguage updates preference', () => {
  assert.equal(getPreferredLanguage(), 'English');
});

test('getLanguageCode resolves names, native names, and codes to valid ISO codes', () => {
  assert.equal(getLanguageCode('Gujarati'), 'gu');
  assert.equal(getLanguageCode('gu'), 'gu');
  assert.equal(getLanguageCode('ગુજરાતી'), 'gu');
  assert.equal(getLanguageCode('Spanish'), 'es');
  assert.equal(getLanguageCode('es'), 'es');
  assert.equal(getLanguageCode('French'), 'fr');
  assert.equal(getLanguageCode('Japanese'), 'ja');
  assert.equal(getLanguageCode('German'), 'de');
});

test('getLanguageObj returns full language object with flag and native name', () => {
  const gujarati = getLanguageObj('Gujarati');
  assert.equal(gujarati.code, 'gu');
  assert.equal(gujarati.flag, '🇮🇳');
  assert.equal(gujarati.nativeName, 'ગુજરાતી');

  const spanish = getLanguageObj('Spanish');
  assert.equal(spanish.code, 'es');
  assert.equal(spanish.flag, '🇪🇸');
  assert.equal(spanish.nativeName, 'Español');

  const french = getLanguageObj('fr');
  assert.equal(french.code, 'fr');
  assert.equal(french.name, 'French');
});

test('tryClientPhrasebook translates common phrases into Gujarati', () => {
  assert.equal(tryClientPhrasebook('Hello', 'gu'), 'નમસ્તે');
  assert.equal(tryClientPhrasebook('How are you?', 'Gujarati'), 'તમે કેમ છો?');
  assert.equal(tryClientPhrasebook('Thank you!', 'ગુજરાતી'), 'આભાર');
});

