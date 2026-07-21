import { ActionResult, BuildingDef, MeResponse, VillageView } from "./types";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    ...options,
  });
  const data = (await res.json()) as T;
  return data;
}

export const api = {
  me: () => request<MeResponse>("/api/me"),

  register: (username: string, password: string) =>
    request<{ ok: boolean; error?: string }>("/api/register", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  login: (username: string, password: string) =>
    request<{ ok: boolean; error?: string; username?: string; displayName?: string; isAdmin?: boolean }>(
      "/api/login",
      { method: "POST", body: JSON.stringify({ username, password }) },
    ),

  logout: () => request<{ ok: boolean }>("/api/logout", { method: "POST" }),

  village: () => request<{ ok: boolean; village: VillageView }>("/api/village"),

  place: (id: string, x: number, y: number) =>
    request<ActionResult>("/api/village/place", { method: "POST", body: JSON.stringify({ id, x, y }) }),

  collect: (index: number) =>
    request<ActionResult>("/api/village/collect", { method: "POST", body: JSON.stringify({ index }) }),

  collectAll: () => request<ActionResult>("/api/village/collect-all", { method: "POST" }),

  upgrade: (index: number) =>
    request<ActionResult>("/api/village/upgrade", { method: "POST", body: JSON.stringify({ index }) }),

  buyWorker: () => request<ActionResult>("/api/village/buy-worker", { method: "POST" }),

  catalog: () =>
    request<{ ok: boolean; defs: Record<string, BuildingDef>; buildableByCategory: Record<string, string[]> }>(
      "/api/catalog",
    ),

  adminList: () =>
    request<{ ok: boolean; buildings: Array<{ id: string; def: BuildingDef; isBuiltin: boolean }> }>(
      "/api/admin/buildings",
    ),

  adminSave: (id: string, def: Record<string, unknown>) =>
    request<{ ok: boolean; error?: string; id?: string; def?: BuildingDef }>("/api/admin/buildings", {
      method: "POST",
      body: JSON.stringify({ id, ...def }),
    }),

  adminDelete: (id: string) =>
    request<{ ok: boolean; error?: string }>(`/api/admin/buildings/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  adminUploadAsset: async (id: string, file: File): Promise<{ ok: boolean; url?: string; error?: string }> => {
    const form = new FormData();
    form.append("image", file);
    const res = await fetch(`/api/admin/buildings/${encodeURIComponent(id)}/asset`, {
      method: "POST",
      credentials: "include",
      body: form,
    });
    return res.json();
  },
};
