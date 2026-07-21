extends Node
## Gestion locale des comptes : inscription (register) et connexion (login).
##
## Les comptes sont stockés dans `user://accounts.json`. Les mots de passe
## ne sont jamais enregistrés en clair : seul un hachage SHA-256 salé est
## conservé. Il s'agit d'une base locale — à remplacer par un vrai backend
## authentifié pour une version en ligne.

const ACCOUNTS_PATH := "user://accounts.json"
const SALT := "aether-island::"

## Ce joueur est administrateur par défaut, quelle que soit la date de
## création de son compte (y compris les comptes créés avant cette règle).
const ADMIN_USERNAME := "matt0k"

signal auth_changed(username: String)

## Clé (nom d'utilisateur en minuscules) de l'utilisateur connecté, ou "".
var current_user: String = ""
## Nom d'affichage tel que saisi à l'inscription.
var current_display: String = ""
## Rôle du joueur connecté : "admin" ou "player".
var current_role: String = ""


func is_logged_in() -> bool:
	return current_user != ""


func register(username: String, password: String) -> Dictionary:
	username = username.strip_edges()
	var key := username.to_lower()
	if username.length() < 3:
		return _err("Le nom d'utilisateur doit contenir au moins 3 caractères.")
	if password.length() < 4:
		return _err("Le mot de passe doit contenir au moins 4 caractères.")
	var accounts := _load_accounts()
	if accounts.has(key):
		return _err("Ce nom d'utilisateur existe déjà.")
	accounts[key] = {
		"display": username,
		"hash": _hash(key, password),
		"created": Time.get_unix_time_from_system(),
		"role": "admin" if key == ADMIN_USERNAME else "player",
	}
	_save_accounts(accounts)
	return {"ok": true}


func login(username: String, password: String) -> Dictionary:
	username = username.strip_edges()
	var key := username.to_lower()
	var accounts := _load_accounts()
	if not accounts.has(key):
		return _err("Compte introuvable.")
	if String(accounts[key].get("hash", "")) != _hash(key, password):
		return _err("Mot de passe incorrect.")
	current_user = key
	current_display = String(accounts[key].get("display", username))
	# Règle fixe : le pseudo "matt0k" est toujours admin, même sur un compte
	# créé avant l'introduction du panneau d'administration.
	current_role = "admin" if key == ADMIN_USERNAME else String(accounts[key].get("role", "player"))
	auth_changed.emit(current_user)
	return {"ok": true}


func logout() -> void:
	current_user = ""
	current_display = ""
	current_role = ""
	auth_changed.emit("")


func is_admin() -> bool:
	return current_role == "admin"


# --- Interne -------------------------------------------------------------

func _err(message: String) -> Dictionary:
	return {"ok": false, "error": message}


func _hash(key: String, password: String) -> String:
	var ctx := HashingContext.new()
	ctx.start(HashingContext.HASH_SHA256)
	ctx.update((SALT + key + "::" + password).to_utf8_buffer())
	return ctx.finish().hex_encode()


func _load_accounts() -> Dictionary:
	if not FileAccess.file_exists(ACCOUNTS_PATH):
		return {}
	var f := FileAccess.open(ACCOUNTS_PATH, FileAccess.READ)
	if f == null:
		return {}
	var txt := f.get_as_text()
	f.close()
	var data: Variant = JSON.parse_string(txt)
	if typeof(data) != TYPE_DICTIONARY:
		return {}
	return data


func _save_accounts(accounts: Dictionary) -> void:
	var f := FileAccess.open(ACCOUNTS_PATH, FileAccess.WRITE)
	if f == null:
		push_error("Impossible d'écrire les comptes : " + ACCOUNTS_PATH)
		return
	f.store_string(JSON.stringify(accounts, "\t"))
	f.close()
