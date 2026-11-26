export interface SupportedLanguage {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
}

export type LanguageOption = SupportedLanguage;

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇺🇸' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', flag: '🇮🇳' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸' },
  { code: 'fr', name: 'French', nativeName: 'Français', flag: '🇫🇷' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', flag: '🇩🇪' },
  { code: 'zh', name: 'Chinese', nativeName: '中文 (简体)', flag: '🇨🇳' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', flag: '🇧🇷' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', flag: '🇮🇹' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', flag: '🇰🇷' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', flag: '🇳🇱' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', flag: '🇻🇳' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', flag: '🇮🇩' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', flag: '🇹🇷' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', flag: '🇵🇱' },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', flag: '🇹🇭' },
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська', flag: '🇺🇦' },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska', flag: '🇸🇪' },
];

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  detectedSourceLanguage: string;
  targetLanguage: string;
  success: boolean;
}

const PREF_LANG_KEY = 'teampulse_preferred_translation_language';
const AUTO_TRANSLATE_KEY = 'teampulse_auto_translate_incoming';

// In-memory cache to save network calls
const memoryCache = new Map<string, TranslationResult>();

export function getLanguageCode(codeOrName: string = 'English'): string {
  const norm = (codeOrName || '').trim().toLowerCase();
  const prefix = norm.split('-')[0];
  const found = SUPPORTED_LANGUAGES.find(
    (l) =>
      l.code.toLowerCase() === norm ||
      l.code.toLowerCase() === prefix ||
      l.name.toLowerCase() === norm ||
      l.nativeName.toLowerCase() === norm
  );
  return found ? found.code : 'en';
}

export function getLanguageName(codeOrName: string = 'en'): string {
  const norm = (codeOrName || '').trim().toLowerCase();
  const prefix = norm.split('-')[0];
  const found = SUPPORTED_LANGUAGES.find(
    (l) =>
      l.code.toLowerCase() === norm ||
      l.code.toLowerCase() === prefix ||
      l.name.toLowerCase() === norm ||
      l.nativeName.toLowerCase() === norm
  );
  return found ? found.name : codeOrName || 'English';
}

export function getLanguageObj(codeOrName: string = 'en'): SupportedLanguage {
  const norm = (codeOrName || '').trim().toLowerCase();
  const prefix = norm.split('-')[0];
  const found = SUPPORTED_LANGUAGES.find(
    (l) =>
      l.code.toLowerCase() === norm ||
      l.code.toLowerCase() === prefix ||
      l.name.toLowerCase() === norm ||
      l.nativeName.toLowerCase() === norm
  );
  return found || SUPPORTED_LANGUAGES[0];
}

export function getLanguageFlag(codeOrName: string): string {
  const norm = (codeOrName || '').trim().toLowerCase();
  const prefix = norm.split('-')[0];
  const found = SUPPORTED_LANGUAGES.find(
    (l) =>
      l.code.toLowerCase() === norm ||
      l.code.toLowerCase() === prefix ||
      l.name.toLowerCase() === norm ||
      l.nativeName.toLowerCase() === norm
  );
  return found ? found.flag : '🌐';
}

function buildCacheKey(text: string, targetLanguage: string): string {
  const normText = text.trim().toLowerCase().slice(0, 300);
  const code = getLanguageCode(targetLanguage);
  return `${code}:${normText}`;
}

export function getPreferredLanguage(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(PREF_LANG_KEY);
      if (
        stored &&
        SUPPORTED_LANGUAGES.some(
          (l) =>
            l.code.toLowerCase() === stored.toLowerCase() ||
            l.name.toLowerCase() === stored.toLowerCase() ||
            l.nativeName.toLowerCase() === stored.toLowerCase()
        )
      ) {
        return getLanguageName(stored);
      }
    }
  } catch {}
  return 'English';
}

export function setPreferredLanguage(langNameOrCode: string): void {
  const name = getLanguageName(langNameOrCode);
  const code = getLanguageCode(langNameOrCode);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PREF_LANG_KEY, name);
    }
    if (typeof window !== 'undefined') {
      // Dispatch both plain string (legacy) and structured object for universal compatibility
      window.dispatchEvent(
        new CustomEvent('teampulse_language_changed', {
          detail: Object.assign(String(name), {
            language: name,
            code,
            name,
          }),
        })
      );
    }
  } catch {}
}

export function isAutoTranslateEnabled(): boolean {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(AUTO_TRANSLATE_KEY) === 'true';
    }
  } catch {}
  return false;
}

export function setAutoTranslateEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUTO_TRANSLATE_KEY, enabled ? 'true' : 'false');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('teampulse_auto_translate_changed', {
          detail: Object.assign(Boolean(enabled), {
            enabled,
            autoTranslate: enabled,
          }),
        })
      );
    }
  } catch {}
}

// Client-side quick phrasebook for common conversational words
const CLIENT_PHRASEBOOK: Record<string, Record<string, string>> = {
  'hello': { gu: 'નમસ્તે', es: 'Hola', fr: 'Bonjour', de: 'Hallo', ja: 'こんにちは', zh: '你好', hi: 'नमस्ते', it: 'Ciao', pt: 'Olá', ru: 'Привет', ko: '안녕하세요', ar: 'مرحباً', nl: 'Hallo' },
  'hello world': { gu: 'નમસ્તે દુનિયા', es: 'Hola mundo', fr: 'Bonjour le monde', de: 'Hallo Welt', ja: 'ハローワールド', zh: '你好世界', hi: 'नमस्ते दुनिया', it: 'Ciao mondo', pt: 'Olá mundo', ru: 'Привет мир', ko: '헬로 월드', ar: 'أهلاً بالعالم', nl: 'Hallo wereld' },
  'good morning': { gu: 'સુપ્રભાત', es: 'Buenos días', fr: 'Bonjour', de: 'Guten Morgen', ja: 'おはようございます', zh: '早上好', hi: 'शुभ प्रभात', it: 'Buongiorno', pt: 'Bom dia', ru: 'Доброе утро', ko: '좋은 아침입니다', ar: 'صباح الخير', nl: 'Goedemorgen' },
  'good evening': { gu: 'શુભ સાંજ', es: 'Buenas tardes', fr: 'Bonsoir', de: 'Guten Abend', ja: 'こんばんは', zh: '晚上好', hi: 'शुभ संध्या', it: 'Buonasera', pt: 'Boa noite', ru: 'Добрый вечер', ko: '좋은 저녁입니다', ar: 'مساء الخير', nl: 'Goedenavond' },
  'how are you': { gu: 'તમે કેમ છો?', es: '¿Cómo estás?', fr: 'Comment allez-vous ?', de: 'Wie geht es dir?', ja: 'お元気ですか？', zh: '你好吗？', hi: 'आप कैसे हैं?', it: 'Come stai?', pt: 'Como você está?', ru: 'Как дела?', ko: '어떻게 지내세요?', ar: 'كيف حالك؟', nl: 'Hoe gaat het?' },
  'how are you?': { gu: 'તમે કેમ છો?', es: '¿Cómo estás?', fr: 'Comment allez-vous ?', de: 'Wie geht es dir?', ja: 'お元気ですか？', zh: '你好吗？', hi: 'आप कैसे हैं?', it: 'Come stai?', pt: 'Como você está?', ru: 'Как дела?', ko: '어떻게 지내세요?', ar: 'كيف حالك؟', nl: 'Hoe gaat het?' },
  'hello, how are you': { gu: 'નમસ્તે, તમે કેમ છો?', es: 'Hola, ¿cómo estás?', fr: 'Bonjour, comment allez-vous ?', de: 'Hallo, wie geht es dir?', ja: 'こんにちは、お元気ですか？', zh: '你好，你好吗？', hi: 'नमस्ते, आप कैसे हैं?', it: 'Ciao, come stai?', pt: 'Olá, como você está?', ru: 'Привет, как дела?', ko: '안녕하세요, 어떻게 지내세요?', ar: 'مرحباً، كيف حالك؟', nl: 'Hallo, hoe gaat het?' },
  'thank you': { gu: 'આભાર', es: 'Gracias', fr: 'Merci', de: 'Danke', ja: 'ありがとうございます', zh: '谢谢', hi: 'धन्यवाद', it: 'Grazie', pt: 'Obrigado', ru: 'Спасибо', ko: '감사합니다', ar: 'شكراً', nl: 'Dank je wel' },
  'thanks': { gu: 'આભાર', es: 'Gracias', fr: 'Merci', de: 'Danke', ja: 'ありがとう', zh: '谢谢', hi: 'धन्यवाद', it: 'Grazie', pt: 'Obrigado', ru: 'Спасибо', ko: '고마워요', ar: 'شكراً', nl: 'Bedankt' },
  'yes': { gu: 'હા', es: 'Sí', fr: 'Oui', de: 'Ja', ja: 'はい', zh: '是的', hi: 'हाँ', it: 'Sì', pt: 'Sim', ru: 'Да', ko: '네', ar: 'نعم', nl: 'Ja' },
  'no': { gu: 'ના', es: 'No', fr: 'Non', de: 'Nein', ja: 'いいえ', zh: '不', hi: 'नहीं', it: 'No', pt: 'Não', ru: 'Нет', ko: '아니요', ar: 'لا', nl: 'Nee' },
  'please': { gu: 'કૃપા કરીને', es: 'Por favor', fr: 'S\'il vous plaît', de: 'Bitte', ja: 'お願いします', zh: '请', hi: 'कृपया', it: 'Per favore', pt: 'Por favor', ru: 'Пожалуйста', ko: '부탁드립니다', ar: 'من فضلك', nl: 'Alsjeblieft' },
  'i am ready': { gu: 'હું તૈયાર છું', es: 'Estoy listo', fr: 'Je suis prêt', de: 'Ich bin bereit', ja: '準備ができました', zh: '我准备好了', hi: 'मैं तैयार हूँ', it: 'Sono pronto', pt: 'Estou pronto', ru: 'Я готов', ko: '준비되었습니다', ar: 'أنا مستعد', nl: 'Ik ben klaar' },
  'see you later': { gu: 'પછી મળીશું', es: 'Hasta luego', fr: 'À plus tard', de: 'Bis später', ja: 'また後で', zh: '回头见', hi: 'बाद में मिलते हैं', it: 'A dopo', pt: 'Até logo', ru: 'До встречи', ko: '나중에 봐요', ar: 'أراك لاحقاً', nl: 'Tot later' },
};

export function tryClientPhrasebook(text: string, targetLanguage: string): string | null {
  const norm = text.trim().toLowerCase().replace(/[!.?]+$/, '');
  const code = getLanguageCode(targetLanguage);
  const prefix = code.split('-')[0].toLowerCase();
  if (CLIENT_PHRASEBOOK[norm] && CLIENT_PHRASEBOOK[norm][prefix]) {
    return CLIENT_PHRASEBOOK[norm][prefix];
  }
  return null;
}

/**
 * Translates a single message string into the specified target language
 */
export async function translateTextMessage(
  text: string,
  targetLanguage: string = getPreferredLanguage(),
  sourceLanguage: string = 'auto'
): Promise<TranslationResult> {
  const clean = text ? text.trim() : '';
  if (!clean) {
    return {
      originalText: '',
      translatedText: '',
      detectedSourceLanguage: 'None',
      targetLanguage: getLanguageName(targetLanguage),
      success: true,
    };
  }

  const resolvedTarget = getLanguageName(targetLanguage);
  const targetCode = getLanguageCode(targetLanguage);
  const cacheKey = buildCacheKey(clean, resolvedTarget);

  if (memoryCache.has(cacheKey)) {
    return memoryCache.get(cacheKey)!;
  }

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 6500) : null;

    const response = await fetch('/api/translate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: clean,
        targetLanguage: resolvedTarget,
        sourceLanguage,
      }),
      signal: controller?.signal,
    });

    if (timeoutId) clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      const translated = data.translatedText || clean;
      const result: TranslationResult = {
        originalText: clean,
        translatedText: translated,
        detectedSourceLanguage: data.detectedSourceLanguage || 'Detected',
        targetLanguage: resolvedTarget,
        success: data.success !== false,
      };

      memoryCache.set(cacheKey, result);
      return result;
    }
  } catch (err: any) {
    console.warn('Translation request warning:', err);
  }

  // Client-side phrasebook fallback
  const fallbackPhrase = tryClientPhrasebook(clean, targetCode);
  const fallbackResult: TranslationResult = {
    originalText: clean,
    translatedText: fallbackPhrase || clean,
    detectedSourceLanguage: 'English',
    targetLanguage: resolvedTarget,
    success: Boolean(fallbackPhrase),
  };

  if (fallbackPhrase) {
    memoryCache.set(cacheKey, fallbackResult);
  }

  return fallbackResult;
}

/**
 * Translates multiple messages in batch
 */
export async function translateBatchMessages(
  items: Array<{ id: string; text: string }>,
  targetLanguage: string = getPreferredLanguage()
): Promise<Record<string, TranslationResult>> {
  const resolvedTarget = getLanguageName(targetLanguage);
  const targetCode = getLanguageCode(targetLanguage);
  const results: Record<string, TranslationResult> = {};
  const neededOnServer: Array<{ id: string; text: string }> = [];

  for (const it of items) {
    const clean = it.text.trim();
    if (!clean) continue;
    const cacheKey = buildCacheKey(clean, resolvedTarget);
    if (memoryCache.has(cacheKey)) {
      results[it.id] = memoryCache.get(cacheKey)!;
    } else {
      neededOnServer.push({ id: it.id, text: clean });
    }
  }

  if (neededOnServer.length === 0) {
    return results;
  }

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 8000) : null;

    const response = await fetch('/api/translate/batch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        items: neededOnServer,
        targetLanguage: resolvedTarget,
      }),
      signal: controller?.signal,
    });

    if (timeoutId) clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data.translations)) {
        for (const t of data.translations) {
          const original = neededOnServer.find((it) => it.id === t.id)?.text || '';
          const res: TranslationResult = {
            originalText: original,
            translatedText: t.translatedText || original,
            detectedSourceLanguage: t.detectedSourceLanguage || 'Detected',
            targetLanguage: resolvedTarget,
            success: true,
          };
          results[t.id] = res;
          if (original) {
            memoryCache.set(buildCacheKey(original, resolvedTarget), res);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Batch translation warning:', err);
  }

  // Fallback for any missing items using client phrasebook
  for (const it of neededOnServer) {
    if (!results[it.id]) {
      const phrase = tryClientPhrasebook(it.text, targetCode);
      results[it.id] = {
        originalText: it.text,
        translatedText: phrase || it.text,
        detectedSourceLanguage: 'Original',
        targetLanguage: resolvedTarget,
        success: Boolean(phrase),
      };
    }
  }

  return results;
}

/**
 * Reads aloud text in a designated language using browser SpeechSynthesis with proper BCP-47 tag
 */
export function speakTranslatedText(text: string, languageNameOrCode: string = 'en'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const code = getLanguageCode(languageNameOrCode);
    utterance.lang = code;
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch (err) {
    console.warn('Speech synthesis error:', err);
  }
}

