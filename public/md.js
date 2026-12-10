/* Tiny, safe Markdown renderer for notes and text blocks. */
(function () {
  'use strict';

  const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  let taskCounter = 0;

  function inline(text) {
    let out = escapeHtml(text);
    out = out.replace(/\[([ xX])\]/g, (match, mark) => {
      const index = taskCounter++;
      const checked = mark !== ' ';
      return '<span class="box' + (checked ? ' on' : '')
        + '" data-task="' + index + '" role="checkbox" tabindex="0" title="Abhaken" aria-checked="'
        + (checked ? 'true' : 'false') + '"></span>';
    });
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    out = out.replace(
      /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
    );
    out = out.replace(
      /(^|[\s(])(https?:\/\/[^\s<)]+)/g,
      '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>',
    );
    return out;
  }

  function render(source) {
    const lines = String(source == null ? '' : source).replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let listType = null;
    taskCounter = 0;
    let i = 0;

    const closeList = () => {
      if (listType) {
        out.push('</' + listType + '>');
        listType = null;
      }
    };

    while (i < lines.length) {
      const line = lines[i];

      if (/^```/.test(line)) {
        closeList();
        const lang = line.slice(3).trim();
        i += 1;
        const code = [];
        while (i < lines.length && !/^```/.test(lines[i])) {
          code.push(lines[i]);
          i += 1;
        }
        i += 1;
        out.push(
          '<pre' + (lang ? ' data-lang="' + escapeHtml(lang) + '"' : '') + '><code>'
          + escapeHtml(code.join('\n'))
          + '</code></pre>',
        );
        continue;
      }

      if (!line.trim()) {
        closeList();
        i += 1;
        continue;
      }

      if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
        closeList();
        out.push('<hr>');
        i += 1;
        continue;
      }

      const heading = /^(#{1,6})\s+(.*)$/.exec(line);
      if (heading) {
        closeList();
        const level = heading[1].length;
        out.push('<h' + level + '>' + inline(heading[2]) + '</h' + level + '>');
        i += 1;
        continue;
      }

      if (/^>\s?/.test(line)) {
        closeList();
        const quote = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^>\s?/, ''));
          i += 1;
        }
        out.push('<blockquote>' + quote.map(inline).join('<br>') + '</blockquote>');
        continue;
      }

      const ordered = /^\d+\.\s+(.*)$/.exec(line);
      const bullet = /^[-*+]\s+(.*)$/.exec(line);
      if (ordered || bullet) {
        const wanted = ordered ? 'ol' : 'ul';
        if (listType !== wanted) {
          closeList();
          out.push('<' + wanted + '>');
          listType = wanted;
        }
        const body = ordered ? ordered[1] : bullet[1];
        const task = /^\[([ xX])\]\s+(.*)$/.exec(body);
        if (task) {
          const checked = task[1] !== ' ';
          out.push(
            '<li class="task"><span class="box' + (checked ? ' on' : '')
            + '" data-task="' + (taskCounter++)
            + '" role="checkbox" tabindex="0" title="Abhaken" aria-checked="'
            + (checked ? 'true' : 'false') + '"></span>'
            + inline(task[2]) + '</li>',
          );
        } else {
          out.push('<li>' + inline(body) + '</li>');
        }
        i += 1;
        continue;
      }

      closeList();
      const paragraph = [];
      while (
        i < lines.length
        && lines[i].trim()
        && !/^(#{1,6})\s|^```|^>\s?|^[-*+]\s|^\d+\.\s|^(-{3,}|\*{3,}|_{3,})$/.test(lines[i])
      ) {
        paragraph.push(lines[i]);
        i += 1;
      }
      out.push('<p>' + paragraph.map(inline).join('<br>') + '</p>');
    }

    closeList();
    return out.join('\n');
  }

  window.InkMD = { render, inline, escapeHtml };
}());
