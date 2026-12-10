(function () {
  'use strict';

  function normalizeEditorText(value) {
    return String(value == null ? '' : value)
      .replace(/\r\n?/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/^\n+|\n+$/g, '');
  }

  window.InkText = { normalizeEditorText };
}());
