import React, { useState } from 'react';
import {
  X,
  Languages,
  Check,
  Search,
  Sparkles,
  ArrowRight,
  Volume2,
  Copy,
  Zap,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  getPreferredLanguage,
  setPreferredLanguage,
  isAutoTranslateEnabled,
  setAutoTranslateEnabled,
  translateTextMessage,
  speakTranslatedText,
} from '../services/translation';
import { useLanguage } from '../context/LanguageContext';

interface LanguageSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLanguageChanged?: (lang: string) => void;
}

export const LanguageSettingsModal: React.FC<LanguageSettingsModalProps> = ({
  isOpen,
  onClose,
  onLanguageChanged,
}) => {
  const {
    currentLanguage,
    currentLanguage: currentLang,
    setLanguage,
    autoTranslate,
    setAutoTranslate,
    t,
  } = useLanguage();
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Quick Test Sandbox
  const [testInput, setTestInput] = useState<string>('');
  const [testOutput, setTestOutput] = useState<string>('');
  const [isTranslatingTest, setIsTranslatingTest] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  if (!isOpen) return null;

  const filteredLanguages = SUPPORTED_LANGUAGES.filter(
    (l) =>
      l.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.nativeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSelectLanguage = (langName: string) => {
    setLanguage(langName);
    if (onLanguageChanged) {
      onLanguageChanged(langName);
    }
  };

  const handleToggleAutoTranslate = (checked: boolean) => {
    setAutoTranslate(checked);
  };

  const handleTestTranslate = async () => {
    if (!testInput.trim()) return;
    setIsTranslatingTest(true);
    try {
      const res = await translateTextMessage(testInput.trim(), currentLang);
      setTestOutput(res.translatedText);
    } catch {
      setTestOutput(testInput);
    } finally {
      setIsTranslatingTest(false);
    }
  };

  const handleCopy = () => {
    if (!testOutput) return;
    navigator.clipboard.writeText(testOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden text-slate-900 flex flex-col max-h-[92dvh] animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Languages className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                <span>AI Language Translation</span>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-indigo-100 text-indigo-800 border border-indigo-200">
                  Gemini AI
                </span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Translate chat messages, voice notes, and call summaries into 20+ languages
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Auto-Translate Toggle Card */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-indigo-50/80 via-white to-sky-50/70 border border-indigo-200/90 shadow-2xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Zap className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                  Auto-Translate Incoming Messages
                </p>
                <p className="text-[11px] text-slate-600 truncate">
                  Automatically show translations in {currentLang} as messages arrive
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={autoTranslate}
                onChange={(e) => handleToggleAutoTranslate(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
            </label>
          </div>

          {/* Language Selection Section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Select Your Target Language
              </label>
              <span className="text-[11px] font-semibold text-indigo-600">
                Current: {currentLang}
              </span>
            </div>

            {/* Language Search */}
            <div className="relative mb-2.5">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search languages by name or native script..."
                className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-hidden focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {/* Language Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto pr-1">
              {filteredLanguages.map((lang) => {
                const isSelected =
                  currentLang.toLowerCase() === lang.name.toLowerCase() ||
                  currentLang.toLowerCase() === lang.code.toLowerCase();
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handleSelectLanguage(lang.name)}
                    className={`p-2 rounded-xl text-left border flex items-center justify-between gap-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs font-semibold'
                        : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base select-none shrink-0">{lang.flag}</span>
                      <div className="min-w-0">
                        <p className="text-xs truncate font-medium">{lang.name}</p>
                        <p
                          className={`text-[10px] truncate ${
                            isSelected ? 'text-white/80' : 'text-slate-400'
                          }`}
                        >
                          {lang.nativeName}
                        </p>
                      </div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Translation Sandbox Test Tool */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                Live Translation Test
              </span>
              <span className="text-[10px] text-slate-500">Into {currentLang}</span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={testInput}
                onChange={(e) => setTestInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleTestTranslate();
                  }
                }}
                placeholder="Type any message to test instant translation..."
                className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-white border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleTestTranslate}
                disabled={isTranslatingTest || !testInput.trim()}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
              >
                {isTranslatingTest ? (
                  <span>Translating...</span>
                ) : (
                  <>
                    <span>Translate</span>
                    <ArrowRight className="w-3 h-3" />
                  </>
                )}
              </button>
            </div>

            {testOutput && (
              <div className="p-2.5 rounded-xl bg-white border border-indigo-200 text-xs text-slate-900 flex items-center justify-between gap-2 shadow-2xs animate-in fade-in">
                <p className="font-medium min-w-0 break-words">{testOutput}</p>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => speakTranslatedText(testOutput, currentLang)}
                    className="p-1 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                    title="Read aloud"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="p-1 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                    title="Copy translation"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {copied && (
                    <span className="text-[10px] text-emerald-600 font-bold">Copied!</span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <span className="text-slate-500 text-[11px]">
            Messages remain end-to-end encrypted before and after translation
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-colors cursor-pointer shadow-2xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
