"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { sessionDeadline, sessionKeys, SESSION_EXPIRED_MESSAGE, SESSION_WARNING_MS } from "@/lib/session-policy";

const unauthorized = expired => Object.assign(new Error(expired ? SESSION_EXPIRED_MESSAGE : "Please sign in again to continue."), { status: 401 });

function clearDashboardTokens() {
  for (const key of Object.values(sessionKeys)) sessionStorage.removeItem(key);
}

export function useDashboardSession(role, networkMessage) {
  const router = useRouter();
  const key = sessionKeys[role];
  const [deadline, setDeadline] = useState(0);
  const [warning, setWarning] = useState(false);
  const ended = useRef(false);
  const restoring = useRef(null);
  const channel = useRef(null);

  const endSession = useCallback((expired = false) => {
    if (ended.current) return;
    ended.current = true;
    clearDashboardTokens();
    router.replace(expired ? "/login?expired=1" : "/login");
    router.refresh();
  }, [router]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const connection = new BroadcastChannel("daily-brief-session");
    channel.current = connection;
    connection.onmessage = event => { if (event.data === "logout") endSession(); };
    return () => { channel.current = null; connection.close(); };
  }, [endSession]);

  const getToken = useCallback(async () => {
    if (ended.current) throw unauthorized(false);
    let token = sessionStorage.getItem(key);
    if (!token) {
      restoring.current ??= (async () => {
        const response = await fetch("/api/auth/session", {
          method: "POST", cache: "no-store", headers: { "X-Daily-Brief-Session": "restore" },
        });
        if ([401, 403].includes(response.status)) {
          endSession();
          throw unauthorized(false);
        }
        if (!response.ok) throw new Error(networkMessage);
        const restored = await response.json();
        if (ended.current) throw unauthorized(false);
        if (restored.role !== role || typeof restored.token !== "string" || !sessionDeadline(restored.token)) {
          endSession();
          throw unauthorized(false);
        }
        sessionStorage.setItem(key, restored.token);
        return restored.token;
      })().finally(() => { restoring.current = null; });
      token = await restoring.current;
    }
    const expiration = sessionDeadline(token);
    if (expiration && expiration <= Date.now()) {
      endSession(true);
      throw unauthorized(true);
    }
    if (!ended.current) setDeadline(expiration);
    return token;
  }, [endSession, key, networkMessage, role]);

  useEffect(() => { void getToken().catch(() => {}); }, [getToken]);

  useEffect(() => {
    if (!deadline) return;
    function check() {
      const remaining = deadline - Date.now();
      if (remaining <= 0) endSession(true);
      else setWarning(remaining <= SESSION_WARNING_MS);
    }
    const warningTimer = setTimeout(check, Math.max(0, deadline - Date.now() - SESSION_WARNING_MS));
    const expiryTimer = setTimeout(check, Math.max(0, deadline - Date.now()));
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(warningTimer);
      clearTimeout(expiryTimer);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [deadline, endSession]);

  const request = useCallback(async (path, { method = "GET", body, signal, headers } = {}) => {
    let token;
    let response;
    try {
      token = await getToken();
      signal?.throwIfAborted();
      if (ended.current) throw unauthorized(false);
      response = await fetch(path, {
        method, signal, cache: "no-store",
        headers: { ...headers, Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body),
      });
    } catch (error) {
      if (error.name === "AbortError" || error.status === 401) throw error;
      throw new Error(networkMessage);
    }
    if (response.status === 401) {
      const deadline = sessionDeadline(token);
      const expired = Boolean(deadline && deadline <= Date.now());
      endSession(expired);
      throw unauthorized(expired);
    }
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) {
      throw Object.assign(new Error(payload?.message || "Could not complete the article request."), { status: response.status, code: payload?.code });
    }
    return payload;
  }, [endSession, getToken, networkMessage]);

  const logout = useCallback(async () => {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) throw new Error("Unable to log out. Please try again.");
    channel.current?.postMessage("logout");
    endSession();
  }, [endSession]);

  return { request, logout, warning };
}
