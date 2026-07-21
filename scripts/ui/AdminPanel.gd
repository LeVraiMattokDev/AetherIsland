class_name AdminPanel
extends Control
## Panneau d'administration : création, édition et suppression des
## bâtiments du catalogue (statistiques, image/asset, niveaux
## d'amélioration). Réservé aux comptes admin (voir AuthManager.is_admin).
##
## Émet `closed` quand l'admin ferme le panneau ; l'appelant est
## responsable de rafraîchir le catalogue affiché (VillageScreen le fait).

signal closed

const CATEGORY_LABELS := {
	"resource": "Ressources",
	"storage": "Stockage",
	"defense": "Défenses",
}

var _list_box: VBoxContainer
var _form_box: VBoxContainer
var _form_message: Label
var _file_dialog: FileDialog

var _selected_id: String = ""
var _is_new: bool = false

# Champs du formulaire de base (niveau 1).
var _id_field: LineEdit
var _name_field: LineEdit
var _category_field: OptionButton
var _max_count_field: SpinBox
var _icon_field: LineEdit
var _color_field: ColorPickerButton
var _asset_preview: TextureRect
var _asset_path: String = ""
var _pending_asset_source: String = ""
var _stat_controls: Dictionary = {}

# Niveaux 2+ (copie de travail).
var _levels: Array = []
var _levels_box: VBoxContainer
var _level_stat_controls: Dictionary = {}
var _level_edit_index: int = -1


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	_build_ui()
	_refresh_list()
	_load_form({})


func _build_ui() -> void:
	var bg := ColorRect.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.color = Color(0, 0, 0, 0.65)
	add_child(bg)

	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(center)

	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(920, 640)
	center.add_child(panel)

	var root := VBoxContainer.new()
	root.add_theme_constant_override("separation", 10)
	panel.add_child(root)

	var header := HBoxContainer.new()
	var title := Label.new()
	title.text = "🛠 Panneau Admin — Bâtiments"
	title.add_theme_font_size_override("font_size", 18)
	title.add_theme_color_override("font_color", Color("f2c14e"))
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(title)
	var close_btn := Button.new()
	close_btn.text = "Fermer"
	close_btn.pressed.connect(_on_close_pressed)
	header.add_child(close_btn)
	root.add_child(header)

	var body := HBoxContainer.new()
	body.custom_minimum_size = Vector2(0, 560)
	body.add_theme_constant_override("separation", 12)
	root.add_child(body)

	var left_panel := PanelContainer.new()
	left_panel.custom_minimum_size = Vector2(220, 0)
	body.add_child(left_panel)

	var left_scroll := ScrollContainer.new()
	left_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	left_panel.add_child(left_scroll)

	_list_box = VBoxContainer.new()
	_list_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_list_box.add_theme_constant_override("separation", 4)
	left_scroll.add_child(_list_box)

	var right_scroll := ScrollContainer.new()
	right_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	right_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.add_child(right_scroll)

	_form_box = VBoxContainer.new()
	_form_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_form_box.add_theme_constant_override("separation", 6)
	right_scroll.add_child(_form_box)

	_file_dialog = FileDialog.new()
	_file_dialog.access = FileDialog.ACCESS_FILESYSTEM
	_file_dialog.file_mode = FileDialog.FILE_MODE_OPEN_FILE
	_file_dialog.title = "Choisir une image de bâtiment"
	_file_dialog.filters = PackedStringArray(["*.png, *.jpg, *.jpeg, *.webp, *.bmp ; Images"])
	_file_dialog.size = Vector2i(900, 600)
	_file_dialog.file_selected.connect(_on_asset_chosen)
	add_child(_file_dialog)


func _on_close_pressed() -> void:
	closed.emit()


# --- Liste des bâtiments ---------------------------------------------------

func _refresh_list() -> void:
	for child in _list_box.get_children():
		_list_box.remove_child(child)
		child.free()

	var new_btn := Button.new()
	new_btn.text = "+ Nouveau bâtiment"
	new_btn.pressed.connect(_on_new_building)
	_list_box.add_child(new_btn)
	_list_box.add_child(HSeparator.new())

	var ids := GameData.all_ids()
	ids.sort()
	for id in ids:
		var def := GameData.get_def(id)
		if String(def.get("category", "")) == "core":
			continue
		var row := Button.new()
		row.toggle_mode = true
		row.button_pressed = (id == _selected_id and not _is_new)
		row.alignment = HORIZONTAL_ALIGNMENT_LEFT
		var tag := "" if GameData.is_builtin(id) else " (perso)"
		row.text = "%s%s" % [String(def.get("name", id)), tag]
		row.pressed.connect(_on_select_building.bind(id))
		_list_box.add_child(row)


func _on_new_building() -> void:
	_selected_id = ""
	_is_new = true
	_levels = []
	_asset_path = ""
	_pending_asset_source = ""
	_load_form({
		"name": "Nouveau bâtiment",
		"category": "resource",
		"max_count": 5,
		"cost": {"gold": 100},
		"produces": {},
		"buffer_capacity": 0.0,
		"storage": {},
		"hp": 200,
		"dps": 0.0,
		"atk_range": 0.0,
		"build_time": 10.0,
		"color": Color("6f7a8a"),
		"icon": "Nv",
		"asset": "",
	})
	_refresh_list()


func _on_select_building(id: String) -> void:
	_selected_id = id
	_is_new = false
	var def := GameData.get_def(id)
	_levels = (def.get("levels", []) as Array).duplicate(true)
	_asset_path = String(def.get("asset", ""))
	_pending_asset_source = ""
	_load_form(def)
	_refresh_list()


# --- Formulaire d'édition ---------------------------------------------------

func _load_form(def: Dictionary) -> void:
	for child in _form_box.get_children():
		_form_box.remove_child(child)
		child.free()

	if _selected_id == "" and not _is_new:
		var placeholder := Label.new()
		placeholder.text = "Sélectionnez un bâtiment à gauche, ou créez-en un nouveau."
		placeholder.add_theme_color_override("font_color", Color("7d879e"))
		_form_box.add_child(placeholder)
		return

	var heading := Label.new()
	heading.text = "Nouveau bâtiment" if _is_new else ("Modifier : " + String(def.get("name", _selected_id)))
	heading.add_theme_font_size_override("font_size", 15)
	heading.add_theme_color_override("font_color", Color("f2c14e"))
	_form_box.add_child(heading)

	_id_field = _make_line_edit(_selected_id if not _is_new else "")
	_id_field.editable = _is_new
	_id_field.placeholder_text = "ex : tour_de_glace"
	_form_box.add_child(_wrap_labeled("Identifiant (unique, minuscules/chiffres/_)", _id_field))

	_name_field = _make_line_edit(String(def.get("name", "")))
	_form_box.add_child(_wrap_labeled("Nom affiché", _name_field))

	_category_field = OptionButton.new()
	for cat in GameData.EDITABLE_CATEGORIES:
		_category_field.add_item(CATEGORY_LABELS.get(cat, cat))
	var cur_cat: String = String(def.get("category", "resource"))
	var cat_idx := GameData.EDITABLE_CATEGORIES.find(cur_cat)
	_category_field.select(maxi(0, cat_idx))
	_form_box.add_child(_wrap_labeled("Catégorie", _category_field))

	_icon_field = _make_line_edit(String(def.get("icon", "")))
	_form_box.add_child(_wrap_labeled("Icône (texte court, utilisé si aucune image)", _icon_field))

	_max_count_field = _make_spinbox(1, 50, 1, float(def.get("max_count", 1)))
	_form_box.add_child(_wrap_labeled("Nombre maximum sur le village", _max_count_field))

	_color_field = ColorPickerButton.new()
	_color_field.color = def.get("color", Color.GRAY)
	_color_field.custom_minimum_size = Vector2(0, 32)
	_form_box.add_child(_wrap_labeled("Couleur (utilisée si aucune image)", _color_field))

	var asset_row := HBoxContainer.new()
	asset_row.add_theme_constant_override("separation", 8)
	_asset_preview = TextureRect.new()
	_asset_preview.custom_minimum_size = Vector2(48, 48)
	_asset_preview.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	asset_row.add_child(_asset_preview)
	var pick_btn := Button.new()
	pick_btn.text = "Choisir une image..."
	pick_btn.pressed.connect(_on_pick_asset_pressed)
	asset_row.add_child(pick_btn)
	var clear_btn := Button.new()
	clear_btn.text = "Retirer l'image"
	clear_btn.pressed.connect(_on_asset_cleared)
	asset_row.add_child(clear_btn)
	_form_box.add_child(_wrap_labeled("Image du bâtiment (facultatif)", asset_row))
	_update_asset_preview()

	_form_box.add_child(HSeparator.new())
	var stat_head := Label.new()
	stat_head.text = "Statistiques du niveau 1"
	stat_head.add_theme_color_override("font_color", Color("9aa4bf"))
	_form_box.add_child(stat_head)
	_stat_controls = _build_stat_form(_form_box, def)

	_form_box.add_child(HSeparator.new())
	var levels_head := Label.new()
	levels_head.text = "Niveaux d'amélioration supplémentaires"
	levels_head.add_theme_color_override("font_color", Color("9aa4bf"))
	_form_box.add_child(levels_head)

	_levels_box = VBoxContainer.new()
	_levels_box.add_theme_constant_override("separation", 4)
	_form_box.add_child(_levels_box)
	_refresh_levels_box()

	var add_level_btn := Button.new()
	add_level_btn.text = "+ Ajouter un niveau"
	add_level_btn.pressed.connect(_on_add_level)
	_form_box.add_child(add_level_btn)

	_form_box.add_child(HSeparator.new())
	var actions := HBoxContainer.new()
	actions.add_theme_constant_override("separation", 8)
	var save_btn := Button.new()
	save_btn.text = "Enregistrer"
	save_btn.custom_minimum_size = Vector2(0, 40)
	save_btn.pressed.connect(_on_save_building)
	actions.add_child(save_btn)
	if not _is_new and not GameData.is_builtin(_selected_id):
		var delete_btn := Button.new()
		delete_btn.text = "Supprimer ce bâtiment"
		delete_btn.custom_minimum_size = Vector2(0, 40)
		delete_btn.pressed.connect(_on_delete_building)
		actions.add_child(delete_btn)
	_form_box.add_child(actions)

	_form_message = Label.new()
	_form_message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_form_box.add_child(_form_message)


func _wrap_labeled(caption: String, control: Control) -> Control:
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 2)
	var lbl := Label.new()
	lbl.text = caption
	lbl.add_theme_font_size_override("font_size", 11)
	lbl.add_theme_color_override("font_color", Color("7d879e"))
	col.add_child(lbl)
	col.add_child(control)
	return col


func _make_line_edit(initial: String) -> LineEdit:
	var le := LineEdit.new()
	le.text = initial
	le.custom_minimum_size = Vector2(0, 32)
	return le


func _make_spinbox(min_v: float, max_v: float, step: float, value: float) -> SpinBox:
	var sb := SpinBox.new()
	sb.min_value = min_v
	sb.max_value = max_v
	sb.step = step
	sb.value = value
	sb.custom_minimum_size = Vector2(0, 32)
	return sb


# --- Statistiques (réutilisé pour le niveau 1 et chaque niveau suivant) ----

func _build_stat_form(parent: VBoxContainer, def: Dictionary) -> Dictionary:
	var cost: Dictionary = def.get("cost", {})
	var produces: Dictionary = def.get("produces", {})
	var storage: Dictionary = def.get("storage", {})
	var controls := {}

	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 10)
	grid.add_theme_constant_override("v_separation", 4)
	parent.add_child(grid)

	var specs := [
		["cost_gold", "Coût en or", 0.0, 200000.0, 10.0, float(cost.get("gold", 0))],
		["cost_elixir", "Coût en élixir", 0.0, 200000.0, 10.0, float(cost.get("elixir", 0))],
		["produces_gold", "Production or / s", 0.0, 100.0, 0.05, float(produces.get("gold", 0))],
		["produces_elixir", "Production élixir / s", 0.0, 100.0, 0.05, float(produces.get("elixir", 0))],
		["buffer_capacity", "Réserve interne (collecteur)", 0.0, 50000.0, 50.0, float(def.get("buffer_capacity", 0))],
		["storage_gold", "Capacité de stockage : or", 0.0, 500000.0, 100.0, float(storage.get("gold", 0))],
		["storage_elixir", "Capacité de stockage : élixir", 0.0, 500000.0, 100.0, float(storage.get("elixir", 0))],
		["hp", "Points de vie", 1.0, 100000.0, 10.0, float(def.get("hp", 100))],
		["dps", "Dégâts / s (défense)", 0.0, 1000.0, 1.0, float(def.get("dps", 0))],
		["atk_range", "Portée (cases, défense)", 0.0, 20.0, 0.5, float(def.get("atk_range", 0))],
		["build_time", "Temps de chantier/amélioration (s)", 0.0, 3600.0, 1.0, float(def.get("build_time", 10))],
	]
	for spec in specs:
		var lbl := Label.new()
		lbl.text = String(spec[1])
		lbl.add_theme_font_size_override("font_size", 12)
		grid.add_child(lbl)
		var sb := _make_spinbox(float(spec[2]), float(spec[3]), float(spec[4]), float(spec[5]))
		grid.add_child(sb)
		controls[String(spec[0])] = sb
	return controls


func _collect_stat_form(controls: Dictionary) -> Dictionary:
	return {
		"cost": {
			"gold": int(controls["cost_gold"].value),
			"elixir": int(controls["cost_elixir"].value),
		},
		"produces": {
			"gold": controls["produces_gold"].value,
			"elixir": controls["produces_elixir"].value,
		},
		"buffer_capacity": controls["buffer_capacity"].value,
		"storage": {
			"gold": int(controls["storage_gold"].value),
			"elixir": int(controls["storage_elixir"].value),
		},
		"hp": int(controls["hp"].value),
		"dps": controls["dps"].value,
		"atk_range": controls["atk_range"].value,
		"build_time": controls["build_time"].value,
	}


# --- Niveaux d'amélioration --------------------------------------------

func _refresh_levels_box() -> void:
	for child in _levels_box.get_children():
		_levels_box.remove_child(child)
		child.free()

	if _levels.is_empty():
		var empty_lbl := Label.new()
		empty_lbl.text = "Aucun niveau supplémentaire : le bâtiment reste au niveau 1."
		empty_lbl.add_theme_color_override("font_color", Color("7d879e"))
		empty_lbl.add_theme_font_size_override("font_size", 12)
		_levels_box.add_child(empty_lbl)
		return

	for i in _levels.size():
		var lvl: Dictionary = _levels[i]
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 6)
		var lbl := Label.new()
		lbl.text = "Niveau %d — %s, %ds, %d PV, %.1f DPS" % [
			i + 2, _short_cost(lvl.get("cost", {})),
			int(lvl.get("build_time", 0)), int(lvl.get("hp", 0)), float(lvl.get("dps", 0.0))]
		lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		lbl.add_theme_font_size_override("font_size", 12)
		row.add_child(lbl)
		var edit_btn := Button.new()
		edit_btn.text = "Modifier"
		edit_btn.pressed.connect(_on_edit_level.bind(i))
		row.add_child(edit_btn)
		var del_btn := Button.new()
		del_btn.text = "Suppr."
		del_btn.pressed.connect(_on_delete_level.bind(i))
		row.add_child(del_btn)
		_levels_box.add_child(row)


func _short_cost(cost: Dictionary) -> String:
	var parts := []
	for res in cost:
		var v := float(cost[res])
		if v > 0.0:
			parts.append("%d %s" % [int(v), GameData.RESOURCE_LABELS.get(res, res)])
	return ", ".join(parts) if not parts.is_empty() else "gratuit"


func _on_add_level() -> void:
	_open_level_editor(-1)


func _on_edit_level(index: int) -> void:
	_open_level_editor(index)


func _on_delete_level(index: int) -> void:
	if index >= 0 and index < _levels.size():
		_levels.remove_at(index)
	_refresh_levels_box()


func _open_level_editor(index: int) -> void:
	_level_edit_index = index
	var base_stats: Dictionary
	if index >= 0:
		base_stats = _levels[index]
	elif not _levels.is_empty():
		base_stats = _levels[_levels.size() - 1]
	else:
		base_stats = _collect_stat_form(_stat_controls)

	var overlay := ColorRect.new()
	overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	overlay.color = Color(0, 0, 0, 0.75)
	overlay.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(overlay)

	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	overlay.add_child(center)

	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(420, 0)
	center.add_child(panel)

	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 6)
	panel.add_child(box)

	var title := Label.new()
	var level_num: int = (index + 2) if index >= 0 else (_levels.size() + 2)
	title.text = "Niveau %d" % level_num
	title.add_theme_font_size_override("font_size", 15)
	title.add_theme_color_override("font_color", Color("f2c14e"))
	box.add_child(title)

	_level_stat_controls = _build_stat_form(box, base_stats)

	var actions := HBoxContainer.new()
	actions.add_theme_constant_override("separation", 8)
	var save_btn := Button.new()
	save_btn.text = "Enregistrer le niveau"
	save_btn.pressed.connect(_on_level_saved.bind(overlay))
	actions.add_child(save_btn)
	var cancel_btn := Button.new()
	cancel_btn.text = "Annuler"
	cancel_btn.pressed.connect(overlay.queue_free)
	actions.add_child(cancel_btn)
	box.add_child(actions)


func _on_level_saved(overlay: Control) -> void:
	var stats := _collect_stat_form(_level_stat_controls)
	if _level_edit_index >= 0:
		_levels[_level_edit_index] = stats
	else:
		_levels.append(stats)
	overlay.queue_free()
	_refresh_levels_box()


# --- Asset (image choisie par l'admin) -------------------------------------

func _on_pick_asset_pressed() -> void:
	_file_dialog.popup_centered()


func _on_asset_chosen(path: String) -> void:
	_pending_asset_source = path
	_update_asset_preview()


func _on_asset_cleared() -> void:
	_asset_path = ""
	_pending_asset_source = ""
	_update_asset_preview()


func _update_asset_preview() -> void:
	var path := _pending_asset_source if _pending_asset_source != "" else _asset_path
	if path == "":
		_asset_preview.texture = null
		return
	var img := Image.new()
	if img.load(path) == OK:
		_asset_preview.texture = ImageTexture.create_from_image(img)
	else:
		_asset_preview.texture = null


# --- Sauvegarde / suppression -----------------------------------------------

func _on_save_building() -> void:
	var id := _selected_id
	if _is_new:
		var raw := _id_field.text.strip_edges().to_lower().replace(" ", "_")
		var regex := RegEx.new()
		regex.compile("^[a-z][a-z0-9_]*$")
		if raw == "" or regex.search(raw) == null:
			_form_message.text = "Identifiant invalide (lettres minuscules, chiffres, _ ; doit commencer par une lettre)."
			return
		if GameData.exists(raw):
			_form_message.text = "Cet identifiant existe déjà."
			return
		id = raw

	if _name_field.text.strip_edges() == "":
		_form_message.text = "Indiquez un nom."
		return

	var final_asset := _asset_path
	if _pending_asset_source != "":
		var imported := GameData.import_asset_image(id, _pending_asset_source)
		if imported == "":
			_form_message.text = "Échec de l'import de l'image."
			return
		final_asset = imported

	var def := {
		"name": _name_field.text.strip_edges(),
		"category": GameData.EDITABLE_CATEGORIES[_category_field.selected],
		"max_count": int(_max_count_field.value),
		"icon": _icon_field.text.strip_edges(),
		"color": _color_field.color,
		"asset": final_asset,
		"levels": _levels.duplicate(true),
	}
	def.merge(_collect_stat_form(_stat_controls))

	GameData.save_building(id, def)
	_selected_id = id
	_is_new = false
	_asset_path = final_asset
	_pending_asset_source = ""
	_form_message.text = "Bâtiment enregistré."
	_refresh_list()


func _on_delete_building() -> void:
	if _selected_id == "" or GameData.is_builtin(_selected_id):
		return
	GameData.delete_building(_selected_id)
	_selected_id = ""
	_is_new = false
	_load_form({})
	_refresh_list()
