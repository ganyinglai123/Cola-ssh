import { safeStorage } from 'electron';

// Keychain unlock dialogs and unavailable desktop services must not hold the editor indefinitely.
async function withDeadline<T>(operation: Promise<T>): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error('系统凭据存储响应超时')), 15000);
    })]);
  } finally { clearTimeout(timeout); }
}

export async function canProtect(): Promise<boolean> {
  try {
    if (!await withDeadline(safeStorage.isAsyncEncryptionAvailable())) return false;
    return process.platform !== 'linux' || !['basic_text', 'unknown'].includes(safeStorage.getSelectedStorageBackend());
  } catch {
    return false;
  }
}

export async function unseal(value: string): Promise<string> {
  try {
    if (!(await canProtect())) throw Error();
    return (await withDeadline(safeStorage.decryptStringAsync(Buffer.from(value, 'base64')))).result;
  } catch {
    throw new Error('无法解锁本机凭据，请解锁系统钥匙串或重新填写');
  }
}

// A legacy secret may only be retired after a verified round trip.
export async function seal(plain: string): Promise<string> {
  try {
    if (!(await canProtect())) throw Error();
    const encrypted = (await withDeadline(safeStorage.encryptStringAsync(plain))).toString('base64');
    if (!encrypted || await unseal(encrypted) !== plain) throw Error();
    return encrypted;
  } catch {
    throw new Error('系统凭据存储不可用。请解锁钥匙串，或改为仅本次使用。');
  }
}
