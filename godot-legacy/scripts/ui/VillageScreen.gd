class_name VillageScreen
extends Control
## Écran principal du village : barre de ressources (économie), plateau de
## jeu (VillageGrid) et panneau de construction (défenses + économie).
##
## Gère la boucle de production, la sauvegarde automatique et la déconnexion.

signal logout_requested

const AUTOSAVE_INTERVAL := 5.0

const CATEGORY_LABELS := {
	"resource": "Ressources",
	"storage": "Stockage",
	"defense": "Défenses",
}

var village: Village
var _grid: VillageGrid
var _autosave_timer := 0.0

# Barre du haut.
var _gold_label: Label
var _elixir_label: Label
var _prod_label: Label
var _dps_label: Label
var _workers_label: Label
var _feedback: Label
var _feedback_timer := 0.0

# Panneau de construction.
var _catalog_box: VBoxContainer
var _build_buttons: Dictionary = {}
var _cancel_btn: Button
var _buy_worker_btn: Button

# Bâtiment sélectionné / amélioration.
var _selected_index: int = -1
var _selected_label: Label
var _upgrade_btn: Button


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	village = SaveManager.load_village()
	_build_ui()
	_grid.set_village(village)
	_refresh_topbar()
	_refresh_build_panel()


func _process(delta: float) -> void:
	if village == null:
		return
	village.tick(delta)
	_refresh_topbar()
	_refresh_build_panel()

	if _feedback_timer > 0.0:
		_feedback_timer -= delta
		if _feedback_timer <= 0.0:
			_feedback.text = ""

	_autosave_timer += delta
	if _autosave_timer >= AUTOSAVE_INTERVAL:
		_autosave_timer = 0.0
		SaveManager.save_village(village)


func _exit_tree() -> void:
	if village != null:
		SaveManager.save_village(village)


# --- Construction de l'IHM ----------------------------------------------

func _build_ui() -> void:
	var bg := ColorRect.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.color = Color("10141f")
	add_child(bg)

	var root := VBoxContainer.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_theme_constant_override("separation", 0)
	add_child(root)

	root.add_child(_build_topbar())

	var body := HBoxContainer.new()
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation", 0)
	root.add_child(body)

	# Zone de jeu centrée + défilable.
	var scroll := ScrollContainer.new()
	scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_child(scroll)

	var center := CenterContainer.new()
	center.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	center.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.add_child(center)

	var frame := MarginContainer.new()
	for side in ["left", "right", "top", "bottom"]:
		frame.add_theme_constant_override("margin_" + side, 24)
	center.add_child(frame)

	_grid = VillageGrid.new()
	_grid.village_changed.connect(_on_village_changed)
	_grid.action_feedback.connect(_show_feedback)
	_grid.building_selected.connect(_on_building_selected)
	frame.add_child(_grid)

	body.add_child(_build_side_panel())


func _build_topbar() -> Control:
	var panel := PanelContainer.new()
	var margin := MarginContainer.new()
	for side in ["left", "right"]:
		margin.add_theme_constant_override("margin_" + side, 18)
	for side in ["top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 10)
	panel.add_child(margin)

	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 22)
	margin.add_child(row)

	_gold_label = _stat_label(GameData.RESOURCE_COLORS["gold"])
	_elixir_label = _stat_label(GameData.RESOURCE_COLORS["elixir"])
	row.add_child(_gold_label)
	row.add_child(_elixir_label)

	_prod_label = _stat_label(Color("9aa4bf"))
	row.add_child(_prod_label)
	_dps_label = _stat_label(Color("ef8f6f"))
	row.add_child(_dps_label)
	_workers_label = _stat_label(Color("8fd1ff"))
	row.add_child(_workers_label)

	_feedback = Label.new()
	_feedback.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_feedback.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	row.add_child(_feedback)

	if AuthManager.is_admin():
		var admin_btn := Button.new()
		admin_btn.text = "🛠 Admin"
		admin_btn.pressed.connect(_on_open_admin)
		row.add_child(admin_btn)

	var user := Label.new()
	user.text = "👤 " + AuthManager.current_display
	user.add_theme_color_override("font_color", Color("c7d0e6"))
	row.add_child(user)

	var logout := Button.new()
	logout.text = "Déconnexion"
	logout.pressed.connect(_on_logout_pressed)
	row.add_child(logout)

	return panel


func _stat_label(color: Color) -> Label:
	var l := Label.new()
	l.add_theme_font_size_override("font_size", 16)
	l.add_theme_color_override("font_color", color)
	return l


func _build_side_panel() -> Control:
	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(260, 0)

	var margin := MarginContainer.new()
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 14)
	panel.add_child(margin)

	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	margin.add_child(scroll)

	var box := VBoxContainer.new()
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	box.add_theme_constant_override("separation", 8)
	scroll.add_child(box)

	var title := Label.new()
	title.text = "CONSTRUCTION"
	title.add_theme_font_size_override("font_size", 16)
	title.add_theme_color_override("font_color", Color("f2c14e"))
	box.add_child(title)

	var hint := Label.new()
	hint.text = "Cliquez un bâtiment, puis une case. Clic droit pour annuler."
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hint.add_theme_color_override("font_color", Color("7d879e"))
	hint.add_theme_font_size_override("font_size", 12)
	box.add_child(hint)

	_catalog_box = VBoxContainer.new()
	_catalog_box.add_theme_constant_override("separation", 8)
	box.add_child(_catalog_box)

	box.add_child(_thin_separator())
	var workers_head := Label.new()
	workers_head.text = "Ouvriers"
	workers_head.add_theme_color_override("font_color", Color("9aa4bf"))
	box.add_child(workers_head)

	_buy_worker_btn = Button.new()
	_buy_worker_btn.custom_minimum_size = Vector2(0, 44)
	_buy_worker_btn.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_buy_worker_btn.pressed.connect(_on_buy_worker)
	box.add_child(_buy_worker_btn)

	box.add_child(_thin_separator())
	var sel_head := Label.new()
	sel_head.text = "Bâtiment sélectionné"
	sel_head.add_theme_color_override("font_color", Color("9aa4bf"))
	box.add_child(sel_head)

	_selected_label = Label.new()
	_selected_label.text = "Aucun bâtiment sélectionné."
	_selected_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_selected_label.add_theme_font_size_override("font_size", 12)
	_selected_label.add_theme_color_override("font_color", Color("c7d0e6"))
	box.add_child(_selected_label)

	_upgrade_btn = Button.new()
	_upgrade_btn.text = "Améliorer"
	_upgrade_btn.custom_minimum_size = Vector2(0, 44)
	_upgrade_btn.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_upgrade_btn.disabled = true
	_upgrade_btn.pressed.connect(_on_upgrade_pressed)
	box.add_child(_upgrade_btn)

	box.add_child(_thin_separator())

	var collect_all := Button.new()
	collect_all.text = "Tout récolter"
	collect_all.custom_minimum_size = Vector2(0, 38)
	collect_all.pressed.connect(_on_collect_all)
	box.add_child(collect_all)

	_cancel_btn = Button.new()
	_cancel_btn.text = "Arrêter la construction"
	_cancel_btn.pressed.connect(_on_cancel_pressed)
	box.add_child(_cancel_btn)

	_rebuild_catalog_sections()
	return panel


## Reconstruit les sections de construction à partir du catalogue courant
## (bâtiments officiels + créés par l'admin). À appeler après toute
## modification du catalogue.
func _rebuild_catalog_sections() -> void:
	for child in _catalog_box.get_children():
		_catalog_box.remove_child(child)
		child.free()
	_build_buttons.clear()
	var groups := GameData.buildable_by_category()
	for cat in GameData.EDITABLE_CATEGORIES:
		var ids: Array = groups.get(cat, [])
		if ids.is_empty():
			continue
		_add_section(_catalog_box, CATEGORY_LABELS.get(cat, cat), ids)
	if village != null:
		_refresh_build_panel()


func _add_section(parent: VBoxContainer, heading: String, ids: Array) -> void:
	parent.add_child(_thin_separator())
	var head := Label.new()
	head.text = heading
	head.add_theme_color_override("font_color", Color("9aa4bf"))
	parent.add_child(head)
	for id in ids:
		var btn := _make_build_button(id)
		_build_buttons[id] = btn
		parent.add_child(btn)


func _make_build_button(id: String) -> Button:
	var btn := Button.new()
	btn.custom_minimum_size = Vector2(0, 46)
	btn.alignment = HORIZONTAL_ALIGNMENT_LEFT
	btn.toggle_mode = true
	btn.pressed.connect(_on_build_pressed.bind(id))
	return btn


func _thin_separator() -> Control:
	var sep := HSeparator.new()
	return sep


# --- Interactions --------------------------------------------------------

func _on_logout_pressed() -> void:
	SaveManager.save_village(village)
	logout_requested.emit()


func _on_cancel_pressed() -> void:
	_grid.set_build_mode("")
	_refresh_build_panel()


func _on_open_admin() -> void:
	var panel := AdminPanel.new()
	panel.closed.connect(_on_admin_closed.bind(panel))
	add_child(panel)


func _on_admin_closed(panel: AdminPanel) -> void:
	panel.queue_free()
	_rebuild_catalog_sections()
	_grid.invalidate_texture_cache()


func _on_upgrade_pressed() -> void:
	if _selected_index < 0:
		return
	var res := village.start_upgrade(_selected_index)
	if res.get("ok", false):
		_show_feedback("Amélioration lancée !", true)
		_on_village_changed()
	else:
		_show_feedback(String(res.get("error", "Impossible.")), false)


func _on_buy_worker() -> void:
	var res := village.buy_worker()
	if res.get("ok", false):
		_show_feedback("Nouvel ouvrier employé !", true)
		_on_village_changed()
	else:
		_show_feedback(String(res.get("error", "Impossible.")), false)


func _on_build_pressed(id: String) -> void:
	if _grid.selected_build_id == id:
		_grid.set_build_mode("")
	else:
		_grid.set_build_mode(id)
	_refresh_build_panel()


func _on_collect_all() -> void:
	var got := village.collect_all()
	if got.is_empty():
		_show_feedback("Rien à récolter pour l'instant.", false)
	else:
		var parts := []
		for res in got:
			parts.append("+%d %s" % [int(round(got[res])), GameData.RESOURCE_LABELS[res]])
		_show_feedback("Récolté : " + ", ".join(parts), true)
		_on_village_changed()


func _on_building_selected(index: int) -> void:
	_selected_index = index
	var b: Dictionary = village.buildings[index]
	var id := String(b.get("id", ""))
	var def := GameData.get_def(id)
	var level := int(b.get("level", 1))
	var time_left := float(b.get("time_left", 0.0))
	var upgrade_left := float(b.get("upgrade_time_left", 0.0))
	if time_left > 0.0:
		_show_feedback("%s — en construction (%ds restantes)" % [def.get("name", "?"), ceili(time_left)], true)
	elif upgrade_left > 0.0:
		_show_feedback("%s (niv. %d) — amélioration en cours (%ds restantes)" %
			[def.get("name", "?"), level, ceili(upgrade_left)], true)
	else:
		var stats := GameData.stats_at(id, level)
		_show_feedback("%s (niv. %d) — %d PV" % [def.get("name", "?"), level, int(stats.get("hp", 0))], true)
	_refresh_selected_panel()


func _on_village_changed() -> void:
	_refresh_topbar()
	_refresh_build_panel()
	SaveManager.save_village(village)


func _show_feedback(text: String, ok: bool) -> void:
	_feedback.text = text
	_feedback.add_theme_color_override(
		"font_color", Color("6ee7a0") if ok else Color("ef6f6f"))
	_feedback_timer = 3.0


# --- Rafraîchissement ----------------------------------------------------

func _refresh_topbar() -> void:
	if village == null:
		return
	_gold_label.text = "%s  %d / %d" % [
		GameData.RESOURCE_LABELS["gold"],
		int(village.stock("gold")), int(village.capacity("gold"))]
	_elixir_label.text = "%s  %d / %d" % [
		GameData.RESOURCE_LABELS["elixir"],
		int(village.stock("elixir")), int(village.capacity("elixir"))]
	_prod_label.text = "Prod : +%d Or/min · +%d Éx/min" % [
		int(village.production_per_min("gold")),
		int(village.production_per_min("elixir"))]
	_dps_label.text = "Défense : %d DPS" % int(village.total_dps())
	_workers_label.text = "👷 Ouvriers : %d/%d occupés" % [village.workers_busy(), village.workers]


func _refresh_build_panel() -> void:
	if village == null:
		return
	for id in _build_buttons:
		var btn: Button = _build_buttons[id]
		var def := GameData.get_def(id)
		var placed := village.count_of(id)
		var maxc := int(def.get("max_count", 0))
		var cost_txt := _cost_text(def.get("cost", {}))
		var needs_worker := float(def.get("build_time", 0.0)) > 0.0
		var no_worker := needs_worker and village.workers_free() <= 0
		var suffix := "\n(Aucun ouvrier libre)" if no_worker else ""
		btn.text = "%s  (%d/%d)\n%s%s" % [def.get("name", id), placed, maxc, cost_txt, suffix]
		var affordable := village.can_afford(def.get("cost", {}))
		var full := placed >= maxc
		btn.disabled = full or not affordable or no_worker
		btn.button_pressed = (_grid.selected_build_id == id)
	_cancel_btn.disabled = (_grid.selected_build_id == "")
	_refresh_workers_panel()
	_refresh_selected_panel()


func _refresh_selected_panel() -> void:
	if _selected_index < 0 or _selected_index >= village.buildings.size():
		_selected_label.text = "Aucun bâtiment sélectionné."
		_upgrade_btn.text = "Améliorer"
		_upgrade_btn.disabled = true
		return
	var b: Dictionary = village.buildings[_selected_index]
	var id := String(b.get("id", ""))
	var def := GameData.get_def(id)
	var level := int(b.get("level", 1))
	var bname := String(def.get("name", id))
	_selected_label.text = "%s — niveau %d" % [bname, level]

	if level >= GameData.max_level(id):
		_upgrade_btn.text = "Niveau maximum atteint"
		_upgrade_btn.disabled = true
		return

	var next_stats := GameData.stats_at(id, level + 1)
	var cost_txt := _cost_text(next_stats.get("cost", {}))
	var time_txt := "%ds" % ceili(float(next_stats.get("build_time", 0.0)))
	var check := village.can_upgrade(_selected_index)
	if check.get("ok", false):
		_upgrade_btn.text = "Améliorer -> niv. %d (%s, %s)" % [level + 1, cost_txt, time_txt]
		_upgrade_btn.disabled = false
	else:
		_upgrade_btn.text = "Niv. %d : %s" % [level + 1, String(check.get("error", ""))]
		_upgrade_btn.disabled = true


func _refresh_workers_panel() -> void:
	var cost := GameData.worker_cost(village.workers)
	if cost < 0:
		_buy_worker_btn.text = "Ouvriers au maximum (%d)" % GameData.MAX_WORKERS
		_buy_worker_btn.disabled = true
	else:
		_buy_worker_btn.text = "Employer un ouvrier — %d Or" % cost
		_buy_worker_btn.disabled = not village.can_afford({"gold": cost})


func _cost_text(cost: Dictionary) -> String:
	if cost.is_empty():
		return "Gratuit"
	var parts := []
	for res in cost:
		parts.append("%d %s" % [int(cost[res]), GameData.RESOURCE_LABELS[res]])
	return "Coût : " + ", ".join(parts)
