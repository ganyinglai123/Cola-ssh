// Conservative, local-only pass over user-selected text. Never read the scrollback automatically.
export function redact(text: string) {
  return text.replace(/-----BEGIN [\w ]*PRIVATE KEY-----[\s\S]*?(?:-----END [\w ]*PRIVATE KEY-----|$)/g, '[私钥已隐藏]')
    .replace(/((?:password|passwd|token|secret|api[-_]?key|access[-_]?key|authorization|cookie)\s*[:=]\s*)(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\r\n]+)/gi, '$1[已隐藏]')
    .replace(/\bBearer\s+[\w.+/=-]{8,}/gi, '[身份令牌已隐藏]')
    .replace(/\b(?:sk-|gh[pousr]_|github_pat_)[a-zA-Z0-9_-]{12,}/g, '[密钥已隐藏]')
    .replace(/(\w+:\/\/[^/\s:@]+:)[^/\s@]+@/g, '$1[已隐藏]@');
}
