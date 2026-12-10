(function () {
  'use strict';

  function plainLines(markdown) {
    const lines = String(markdown == null ? '' : markdown).replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let inCode = false;
    for (const raw of lines) {
      if (/^```/.test(raw)) {
        inCode = !inCode;
        continue;
      }
      let line = raw;
      if (!inCode) {
        line = line
          .replace(/^#{1,6}\s*/, '')
          .replace(/^>\s?/, '')
          .replace(/^[-*+]\s+\[([ xX])\]\s+/, (_, mark) => (mark === ' ' ? '☐ ' : '☑ '))
          .replace(/^[-*+]\s+/, '• ')
          .replace(/^\d+\.\s+/, '')
          .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
          .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
          .replace(/(\*\*|__)(.*?)\1/g, '$2')
          .replace(/(\*|_)(.*?)\1/g, '$2')
          .replace(/`([^`]+)`/g, '$1')
          .replace(/~~([^~]+)~~/g, '$1');
      }
      out.push(line);
    }
    return out;
  }

  function buildJpegPdf(jpegBytes, width, height) {
    const bytes = jpegBytes instanceof Uint8Array ? jpegBytes : new Uint8Array(jpegBytes || []);
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const encoder = new TextEncoder();
    const chunks = [];
    let offset = 0;
    const push = (data) => {
      const part = typeof data === 'string' ? encoder.encode(data) : data;
      chunks.push(part);
      offset += part.length;
      return offset;
    };
    const offsets = [0];
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    offsets[1] = offset;
    push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    offsets[2] = offset;
    push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    offsets[3] = offset;
    push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
    offsets[4] = offset;
    push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`);
    push(bytes);
    push('\nendstream\nendobj\n');
    const content = `q\n${w} 0 0 ${h} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets[5] = offset;
    push(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);
    const xref = offset;
    push('xref\n0 6\n0000000000 65535 f \n');
    for (let i = 1; i <= 5; i += 1) push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(offset);
    let cursor = 0;
    for (const chunk of chunks) {
      out.set(chunk, cursor);
      cursor += chunk.length;
    }
    return out;
  }

  window.InkExport = { plainLines, buildJpegPdf };
}());
