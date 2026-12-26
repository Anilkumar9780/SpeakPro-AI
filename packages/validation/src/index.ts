export function validateServerUrl(url: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return { valid: false, normalized: "", error: "Server URL is required." };
  }
  if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed)) {
    return { valid: false, normalized: trimmed, error: "URL must start with http:// or https://" };
  }
  return { valid: true, normalized: trimmed };
}

export function validatePairingCode(code: string): boolean {
  return /^[A-Z0-9]{6,8}$/i.test(code.trim());
}

export function validatePassword(password: string): { valid: boolean; error?: string } {
  if (password.length < 8) {
    return { valid: false, error: "Password must be at least 8 characters." };
  }
  return { valid: true };
}
