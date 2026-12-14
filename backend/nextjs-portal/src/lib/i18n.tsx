'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import appTexts from '@/i18n/ur-app.json';
import webTexts from '@/i18n/ur-web.json';

/**
 * English and Urdu. As in the mobile app, the English text is the key and a text without a translation stays in
 * English. Components can call t() themselves; on top of that, every text on the page that is exactly a known English
 * text (and placeholder, title, aria-label and alt attributes) is shown in Urdu, so older pages need no changes.
 * Elements marked translate="no" (chat messages, names, numbers) are left alone.
 */
export type Language = 'en' | 'ur';
export const LANGUAGE_KEY = 'autoassist_language';
const URDU: Record<string, string> = { ...appTexts, ...webTexts };

export function translate(language: Language, english: string, values: Record<string, unknown> = {}): string {
  let text = language === 'ur' ? URDU[english] ?? english : english;
  for (const [key, value] of Object.entries(values)) text = text.split(`{${key}}`).join(String(value));
  return text;
}

const LanguageContext = createContext<{ language: Language; setLanguage: (l: Language) => void }>({
  language: 'en',
  setLanguage: () => {},
});

export function useLanguage() {
  return useContext(LanguageContext);
}

export function useT() {
  const { language } = useLanguage();
  return useCallback((english: string, values?: Record<string, unknown>) => translate(language, english, values), [language]);
}

// ---------- Page translator ----------
const ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);
/** The English a text node or attribute had, so switching back to English restores it. */
const originalText = new WeakMap<Node, string>();
const originalAttributes = new WeakMap<Element, Record<string, string>>();

function skipped(element: Element | null): boolean {
  for (let e = element; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.getAttribute('translate') === 'no' || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

/** Texts with values in them, such as "{n} offers": the English becomes a pattern and the values are carried over. */
const PATTERNS = Object.entries(URDU)
  .filter(([english]) => /\{\w+\}/.test(english))
  .map(([english, urdu]) => {
    const names: string[] = [];
    const source = english
      .split(/(\{\w+\})/)
      .map((part) => {
        const name = /^\{(\w+)\}$/.exec(part)?.[1];
        if (!name) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        names.push(name);
        return '(.+?)';
      })
      .join('');
    return { pattern: new RegExp(`^${source}$`), names, urdu };
  });

function lookup(text: string): string | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  if (URDU[trimmed] !== undefined) return URDU[trimmed];
  if (!/\d/.test(trimmed)) return undefined;
  for (const { pattern, names, urdu } of PATTERNS) {
    const match = pattern.exec(trimmed);
    if (match) return names.reduce((out, name, i) => out.split(`{${name}}`).join(match[i + 1]), urdu);
  }
  return undefined;
}

function translateText(node: Text, language: Language) {
  const current = node.nodeValue || '';
  if (language === 'en') {
    const english = originalText.get(node);
    if (english !== undefined && current !== english) node.nodeValue = english;
    originalText.delete(node);
    return;
  }
  const urdu = lookup(current);
  if (urdu === undefined || skipped(node.parentElement)) return;
  originalText.set(node, current);
  node.nodeValue = current.replace(current.trim(), urdu);
}

function translateAttributes(element: Element, language: Language) {
  const saved = originalAttributes.get(element) || {};
  for (const name of ATTRIBUTES) {
    const value = element.getAttribute(name);
    if (value === null) continue;
    if (language === 'en') {
      if (saved[name] !== undefined && value !== saved[name]) element.setAttribute(name, saved[name]);
      continue;
    }
    const urdu = lookup(value);
    if (urdu !== undefined && !skipped(element)) {
      saved[name] = value;
      element.setAttribute(name, urdu);
    }
  }
  if (language === 'en') originalAttributes.delete(element);
  else originalAttributes.set(element, saved);
}

function translateTree(root: Node, language: Language) {
  if (root.nodeType === Node.TEXT_NODE) return translateText(root as Text, language);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  translateAttributes(root as Element, language);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) translateText(node as Text, language);
    else translateAttributes(node as Element, language);
  }
}

function applyDirection(language: Language) {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');

  useEffect(() => {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (saved === 'ur' || saved === 'en') setLanguageState(saved);
    const onStorage = (e: StorageEvent) => {
      if (e.key === LANGUAGE_KEY && (e.newValue === 'ur' || e.newValue === 'en')) setLanguageState(e.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    applyDirection(language);
    translateTree(document.body, language);
    if (language === 'en') return;
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') m.addedNodes.forEach((n) => translateTree(n, language));
        else if (m.type === 'characterData') translateText(m.target as Text, language);
        else if (m.type === 'attributes') translateAttributes(m.target as Element, language);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    return () => observer.disconnect();
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    localStorage.setItem(LANGUAGE_KEY, next);
    setLanguageState(next);
    // Notifications from the server follow the account's language; failures here do not matter
    const token = localStorage.getItem('autoassist_token');
    if (token) {
      const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
      fetch(`${base}/auth/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ language: next }),
      }).catch(() => {});
    }
  }, []);

  return <LanguageContext.Provider value={{ language, setLanguage }}>{children}</LanguageContext.Provider>;
}

/** Sets the direction before the first paint, so an Urdu page does not jump from left to right. */
export const LANGUAGE_BOOT_SCRIPT = `try{var l=localStorage.getItem('${LANGUAGE_KEY}');if(l==='ur'){document.documentElement.lang='ur';document.documentElement.dir='rtl';}}catch(e){}`;

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { language, setLanguage } = useLanguage();
  return (
    <div role="group" aria-label="Language" translate="no" className={`inline-flex rounded-full border border-slate-300 bg-white p-0.5 text-xs font-bold ${className}`}>
      {(['en', 'ur'] as const).map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={language === code}
          onClick={() => setLanguage(code)}
          className={`px-2.5 py-1 rounded-full ${language === code ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-slate-900'}`}
        >
          {code === 'en' ? 'EN' : 'اردو'}
        </button>
      ))}
    </div>
  );
}
