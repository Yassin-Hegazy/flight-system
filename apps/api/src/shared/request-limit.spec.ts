import { describe, expect, it } from 'vitest';
import { visitorOf } from './request-limit';

const request = (forwarded?: string | string[], ip = '10.0.0.9') => ({
  headers: { 'x-forwarded-for': forwarded },
  ip,
});

describe('NFR-SEC-05 who a request counts for', () => {
  it('NFR-SEC-05-T03 the first forwarded address is the visitor; the hosts in between are not', () => {
    expect(visitorOf(request('203.0.113.7, 76.76.21.9, 10.1.2.3'))).toBe('203.0.113.7');
    expect(visitorOf(request(['203.0.113.7', '10.1.2.3']))).toBe('203.0.113.7');
  });

  it('NFR-SEC-05-T04 without a usable forwarded address it is whoever connected', () => {
    expect(visitorOf(request())).toBe('10.0.0.9');
    expect(visitorOf(request(' , 10.1.2.3'))).toBe('10.0.0.9');
    expect(visitorOf(request('x'.repeat(5000)))).toBe('10.0.0.9');
  });
});
