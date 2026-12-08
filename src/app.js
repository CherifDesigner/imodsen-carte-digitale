/* IMODSEN — carte de visite numérique
   Bilingue FR/EN, aucune dépendance.
   Défaut strict : EN (sauf localStorage « imodsen-lang » ou ?lang=fr). */
(function () {
  'use strict';

  var STORAGE_KEY = 'imodsen-lang';
   var DEFAULT_LANG = 'en';
  var LANGS = ['fr', 'en'];

  function getDictionary() {
    var dict = window.CARD_I18N;
    return dict && typeof dict === 'object' ? dict : {};
  }

  function normalizeLang(value) {
    if (typeof value !== 'string') return null;
    var lang = value.toLowerCase().split('-')[0];
    return LANGS.indexOf(lang) !== -1 ? lang : null;
  }

  function readStoredLang() {
    try {
      return normalizeLang(window.localStorage.getItem(STORAGE_KEY));
    } catch (error) {
      return null;
    }
  }

  function storeLang(lang) {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch (error) {
      /* stockage indisponible (mode privé, file://) : on continue */
    }
  }

  function readQueryLang() {
    try {
      if (!window.URLSearchParams || !window.location.search) return null;
      return normalizeLang(
        new window.URLSearchParams(window.location.search).get('lang')
      );
    } catch (error) {
      return null;
    }
  }

  function getInitialLang() {
    return readQueryLang() || readStoredLang() || DEFAULT_LANG;
  }

  function translate(lang, key) {
    var dict = getDictionary();
    var primary = dict[lang];
    var fallback = dict[DEFAULT_LANG];
    var value = primary && primary[key];

    if (typeof value !== 'string') {
      value = fallback && fallback[key];
    }
    return typeof value === 'string' ? value : null;
  }

  function applyTranslations(lang) {
    var textNodes = document.querySelectorAll('[data-i18n]');
    Array.prototype.forEach.call(textNodes, function (node) {
      var value = translate(lang, node.getAttribute('data-i18n'));
      if (value !== null) node.textContent = value;
    });

    var ariaNodes = document.querySelectorAll('[data-i18n-aria]');
    Array.prototype.forEach.call(ariaNodes, function (node) {
      var value = translate(lang, node.getAttribute('data-i18n-aria'));
      if (value !== null) node.setAttribute('aria-label', value);
    });

    var altNodes = document.querySelectorAll('[data-i18n-alt]');
    Array.prototype.forEach.call(altNodes, function (node) {
      var value = translate(lang, node.getAttribute('data-i18n-alt'));
      if (value !== null) node.setAttribute('alt', value);
    });
  }

  function applyMeta(lang) {
    var title = translate(lang, 'htmlTitle');
    var description = translate(lang, 'metaDescription');
    var meta = document.querySelector('meta[name="description"]');

    if (title !== null) document.title = title;
    if (meta && description !== null) meta.setAttribute('content', description);

    document.documentElement.lang = lang;
  }

  function syncSelector(lang) {
    var buttons = document.querySelectorAll('[data-lang]');
    Array.prototype.forEach.call(buttons, function (button) {
      var active = button.getAttribute('data-lang') === lang;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function applyLanguage(lang, persist) {
    var safeLang = normalizeLang(lang) || DEFAULT_LANG;

    applyTranslations(safeLang);
    applyMeta(safeLang);
    syncSelector(safeLang);

    if (persist) storeLang(safeLang);
  }

  function init() {
    var buttons = document.querySelectorAll('[data-lang]');
    Array.prototype.forEach.call(buttons, function (button) {
      button.addEventListener('click', function () {
        applyLanguage(button.getAttribute('data-lang'), true);
      });
    });

    applyLanguage(getInitialLang(), false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
