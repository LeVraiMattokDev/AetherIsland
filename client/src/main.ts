import { api } from "./api";
import { mountAuthScreen } from "./auth/AuthScreen";
import { mountVillageApp } from "./village/VillageApp";

const root = document.getElementById("app")!;
let stopVillageApp: (() => void) | null = null;

function showAuth(): void {
  if (stopVillageApp) {
    stopVillageApp();
    stopVillageApp = null;
  }
  mountAuthScreen(root, () => void showVillage());
}

async function showVillage(): Promise<void> {
  const me = await api.me();
  if (!me.loggedIn || !me.username) {
    showAuth();
    return;
  }
  stopVillageApp = mountVillageApp(
    root,
    { username: me.username, displayName: me.displayName ?? me.username, isAdmin: !!me.isAdmin },
    showAuth,
  );
}

void showVillage();
