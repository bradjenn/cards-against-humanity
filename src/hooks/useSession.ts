import { useEffect, useState } from "react";

const TOKEN_KEY = "cah_token";
const NAME_KEY = "cah_name";

function loadToken() {
  const stored = window.localStorage.getItem(TOKEN_KEY);
  if (stored) return stored;
  // Not randomUUID: it's missing on plain http, e.g. phones on the same wifi.
  const token = Array.from(
    window.crypto.getRandomValues(new Uint8Array(16)),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
  window.localStorage.setItem(TOKEN_KEY, token);
  return token;
}

export function saveName(name: string) {
  window.localStorage.setItem(NAME_KEY, name.trim());
}

/** This browser's private seat key and last used name. Null until mounted. */
export function useSession() {
  const [session, setSession] = useState<{
    token: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    setSession({
      token: loadToken(),
      name: window.localStorage.getItem(NAME_KEY) ?? "",
    });
  }, []);

  return session;
}
