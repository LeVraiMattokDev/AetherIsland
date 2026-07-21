import { api } from "../api";

type Mode = "login" | "register";

export function mountAuthScreen(root: HTMLElement, onLoggedIn: () => void): void {
  root.innerHTML = "";
  let mode: Mode = "login";

  const wrap = document.createElement("div");
  wrap.className = "auth-screen";

  const box = document.createElement("div");
  box.className = "auth-box";
  wrap.appendChild(box);

  const brand = document.createElement("div");
  brand.className = "auth-brand";
  brand.textContent = "🌋 AETHER ISLAND";
  box.appendChild(brand);

  const sub = document.createElement("div");
  sub.className = "auth-sub";
  sub.textContent = "Bâtissez votre village sur l'île volante";
  box.appendChild(sub);

  const title = document.createElement("div");
  title.style.fontSize = "16px";
  box.appendChild(title);

  const userInput = document.createElement("input");
  userInput.placeholder = "Nom d'utilisateur";
  box.appendChild(userInput);

  const passInput = document.createElement("input");
  passInput.placeholder = "Mot de passe";
  passInput.type = "password";
  box.appendChild(passInput);

  const passInput2 = document.createElement("input");
  passInput2.placeholder = "Confirmer le mot de passe";
  passInput2.type = "password";
  box.appendChild(passInput2);

  const message = document.createElement("div");
  message.className = "auth-message";
  box.appendChild(message);

  const submitBtn = document.createElement("button");
  submitBtn.className = "primary";
  box.appendChild(submitBtn);

  const switchBtn = document.createElement("button");
  switchBtn.className = "auth-switch";
  box.appendChild(switchBtn);

  function setMessage(text: string, ok: boolean) {
    message.textContent = text;
    message.className = "auth-message " + (ok ? "ok" : "err");
  }

  function applyMode() {
    setMessage("", true);
    if (mode === "login") {
      title.textContent = "Connexion";
      submitBtn.textContent = "Se connecter";
      switchBtn.textContent = "Pas de compte ? Créer un compte";
      passInput2.style.display = "none";
    } else {
      title.textContent = "Créer un compte";
      submitBtn.textContent = "S'inscrire";
      switchBtn.textContent = "Déjà un compte ? Se connecter";
      passInput2.style.display = "block";
    }
    userInput.focus();
  }

  switchBtn.addEventListener("click", () => {
    mode = mode === "login" ? "register" : "login";
    applyMode();
  });

  async function submit() {
    const username = userInput.value;
    const password = passInput.value;

    if (mode === "register") {
      if (password !== passInput2.value) {
        setMessage("Les mots de passe ne correspondent pas.", false);
        return;
      }
      const reg = await api.register(username, password);
      if (!reg.ok) {
        setMessage(reg.error ?? "Erreur.", false);
        return;
      }
    }

    const res = await api.login(username, password);
    if (!res.ok) {
      setMessage(res.error ?? "Erreur.", false);
      return;
    }
    onLoggedIn();
  }

  submitBtn.addEventListener("click", () => void submit());
  for (const input of [userInput, passInput, passInput2]) {
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") void submit();
    });
  }

  applyMode();
  root.appendChild(wrap);
}
