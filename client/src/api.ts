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

  adminUsers: () =>
    request<{ ok: boolean; users: Array<{ id: number; username: string; displayName: string; role: string; createdAt: number }> }>("/api/admin/users"),

  adminUserGet: (id: number) =>
    request<{ ok: boolean; user: { id: number; username: string; displayName: string; role: string; createdAt: number }; village?: { gold: number; elixir: number; workers: number; buildings: Array<{ id: string; x: number; y: number; level: number }>; lastTick: number } }>(`/api/admin/users/${id}`),

  adminUserUpdate: (id: number, data: Record<string, unknown>) =>
    request<{ ok: boolean; error?: string }>(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  adminUserDelete: (id: number) =>
    request<{ ok: boolean; error?: string }>(`/api/admin/users/${id}`, { method: "DELETE" }),

  adminVillages: () =>
    request<{ ok: boolean; villages: Array<{ userId: number; username: string; displayName: string; gold: number; elixir: number; workers: number; buildingCount: number; lastTick: number }> }>("/api/admin/villages"),

  adminVillageGet: (userId: number) =>
    request<{ ok: boolean; village: { gold: number; elixir: number; workers: number; buildings: Array<{ id: string; x: number; y: number; level: number; bufGold: number; bufElixir: number; timeLeft: number; upgradeTimeLeft: number }>; lastTick: number } }>(`/api/admin/villages/${userId}`),

  adminVillageUpdate: (userId: number, data: Record<string, unknown>) =>
    request<{ ok: boolean; error?: string; village?: unknown }>(`/api/admin/villages/${userId}`, { method: "PATCH", body: JSON.stringify(data) }),

  adminVillageAddResources: (userId: number, gold: number, elixir: number) =>
    request<{ ok: boolean; error?: string }>(`/api/admin/villages/${userId}/add-resources`, { method: "POST", body: JSON.stringify({ gold, elixir }) }),

  adminVillageRemoveBuilding: (userId: number, index: number) =>
    request<{ ok: boolean; error?: string }>(`/api/admin/villages/${userId}/buildings/${index}`, { method: "DELETE" }),

  adminVillagePlaceBuilding: (userId: number, id: string, x: number, y: number) =>
    request<{ ok: boolean; error?: string }>(`/api/admin/villages/${userId}/buildings`, { method: "POST", body: JSON.stringify({ id, x, y }) }),
};
