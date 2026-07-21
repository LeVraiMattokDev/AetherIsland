extends Node
## Sauvegarde / chargement du village, par compte utilisateur.
##
## Un fichier `user://village_<clé>.json` est créé par joueur. Autoload
## accessible via `SaveManager`.


func _save_path(user_key: String) -> String:
	return "user://village_%s.json" % user_key.validate_filename()


## Charge le village de l'utilisateur connecté, ou en crée un neuf.
func load_village() -> Village:
	var key := AuthManager.current_user
	if key == "":
		return Village.create_new()
	var path := _save_path(key)
	if not FileAccess.file_exists(path):
		return Village.create_new()
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		return Village.create_new()
	var txt := f.get_as_text()
	f.close()
	var data: Variant = JSON.parse_string(txt)
	if typeof(data) != TYPE_DICTIONARY:
		return Village.create_new()
	return Village.from_dict(data)


## Enregistre le village de l'utilisateur connecté.
func save_village(village: Village) -> void:
	var key := AuthManager.current_user
	if key == "" or village == null:
		return
	var f := FileAccess.open(_save_path(key), FileAccess.WRITE)
	if f == null:
		push_error("Sauvegarde impossible pour " + key)
		return
	f.store_string(JSON.stringify(village.to_dict(), "\t"))
	f.close()
