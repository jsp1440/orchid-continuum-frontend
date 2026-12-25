import { describe, expect, it } from 'vitest';
import { decodeOwnerAuditPdf } from './ownerOperationsConsole';

describe('Mission Control PDF audit downloads', () => {
  const bytes = Uint8Array.from([37, 80, 68, 70, 45, 49, 46, 52, 10, 255]);
  const audit = {
    output_format: 'pdf',
    content_encoding: 'base64',
    content: btoa(String.fromCharCode(...bytes)),
  };

  it('preserves the backend PDF bytes and media type', async () => {
    const pdf = decodeOwnerAuditPdf(audit);

    expect(pdf.type).toBe('application/pdf');
    expect(new Uint8Array(await pdf.arrayBuffer())).toEqual(bytes);
  });

  it.each([
    { output_format: 'markdown' },
    { content_encoding: undefined },
    { content: {} },
    { content: '!!!' },
    { content: btoa('Audit text') },
  ])('rejects an invalid audit payload %o', (override) => {
    expect(() => decodeOwnerAuditPdf({ ...audit, ...override })).toThrow('valid PDF audit');
  });
});
