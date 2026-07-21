class_name VillageGrid
extends Control
## Plateau du village : dessine la grille et les bâtiments posés, gère la
## pose (mode construction) et la collecte des ressources au clic.
##
## Signaux :
##   village_changed()               -> le modèle a été modifié (à sauvegarder)
##   action_feedback(text, ok)       -> message court pour l'IHM
##   building_selected(index)        -> un bâtiment a été cliqué (info)

signal village_changed
signal action_feedback(text: String, ok: bool)
signal building_selected(index: int)

var village: Village
## Identifiant du bâtiment à poser, ou "" en mode normal (collecte).
var selected_build_id: String = ""

var _hover_cell := Vector2i(-1, -1)
var _font: Font


func _ready() -> void:
	_font = ThemeDB.fallback_font
	var w := GameData.GRID_COLS * GameData.CELL_SIZE
	var h := GameData.GRID_ROWS * GameData.CELL_SIZE
	custom_minimum_size = Vector2(w, h)
	mouse_filter = Control.MOUSE_FILTER_STOP


## Redessine en continu : nécessaire pour que les jauges de production et
## les décomptes de chantier avancent sans attendre une interaction.
func _process(_delta: float) -> void:
	queue_redraw()


func set_village(v: Village) -> void:
	village = v
	queue_redraw()


func set_build_mode(id: String) -> void:
	selected_build_id = id
	queue_redraw()


func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		var cell := _cell_from_pos(event.position)
		if cell != _hover_cell:
			_hover_cell = cell
			queue_redraw()
	elif event is InputEventMouseButton and event.pressed:
		if event.button_index == MOUSE_BUTTON_LEFT:
			_handle_click(_cell_from_pos(event.position))
		elif event.button_index == MOUSE_BUTTON_RIGHT:
			# Clic droit : annule le mode construction.
			if selected_build_id != "":
				set_build_mode("")
				action_feedback.emit("Construction annulée.", true)


func _handle_click(cell: Vector2i) -> void:
	if village == null or not village.in_bounds(cell.x, cell.y):
		return

	if selected_build_id != "":
		var res := village.place(selected_build_id, cell.x, cell.y)
		if res.get("ok", false):
			var def := GameData.get_def(selected_build_id)
			var bname := String(def.get("name", ""))
			var build_time := float(def.get("build_time", 0.0))
			if build_time > 0.0:
				action_feedback.emit("%s en construction (%ds)." % [bname, ceili(build_time)], true)
			else:
				action_feedback.emit("%s construit !" % bname, true)
			village_changed.emit()
			# On reste en mode construction pour enchaîner les poses.
			queue_redraw()
		else:
			action_feedback.emit(String(res.get("error", "Impossible.")), false)
		return

	# Mode normal : collecte / sélection.
	var idx := village.building_at(cell.x, cell.y)
	if idx == -1:
		return
	var got := village.collect(idx)
	if got.is_empty():
		building_selected.emit(idx)
	else:
		action_feedback.emit(_format_collect(got), true)
		village_changed.emit()
		queue_redraw()


func _format_collect(got: Dictionary) -> String:
	var parts := []
	for res in got:
		parts.append("+%d %s" % [int(round(got[res])), GameData.RESOURCE_LABELS[res]])
	return "Récolté : " + ", ".join(parts)


func _cell_from_pos(pos: Vector2) -> Vector2i:
	return Vector2i(int(pos.x / GameData.CELL_SIZE), int(pos.y / GameData.CELL_SIZE))


# --- Rendu ---------------------------------------------------------------

func _draw() -> void:
	var cs := GameData.CELL_SIZE
	# Fond de l'île.
	draw_rect(Rect2(Vector2.ZERO, custom_minimum_size), Color("1c2740"))

	# Damier.
	for y in GameData.GRID_ROWS:
		for x in GameData.GRID_COLS:
			var tint := Color("223052") if (x + y) % 2 == 0 else Color("263a63")
			draw_rect(Rect2(x * cs, y * cs, cs, cs), tint)

	# Lignes de grille.
	var line_col := Color(1, 1, 1, 0.05)
	for x in range(GameData.GRID_COLS + 1):
		draw_line(Vector2(x * cs, 0), Vector2(x * cs, GameData.GRID_ROWS * cs), line_col)
	for y in range(GameData.GRID_ROWS + 1):
		draw_line(Vector2(0, y * cs), Vector2(GameData.GRID_COLS * cs, y * cs), line_col)

	if village == null:
		return

	# Bâtiments.
	for b in village.buildings:
		_draw_building(b)

	# Surbrillance de la case survolée.
	if _hover_cell.x >= 0 and village.in_bounds(_hover_cell.x, _hover_cell.y):
		_draw_hover()


func _draw_building(b: Dictionary) -> void:
	var cs := GameData.CELL_SIZE
	var def := GameData.get_def(b.get("id", ""))
	var pos := Vector2(int(b.x) * cs, int(b.y) * cs)
	var pad := 6.0

	if float(b.get("time_left", 0.0)) > 0.0:
		_draw_construction(b, def, pos, pad)
		return

	var inner := Rect2(pos + Vector2(pad, pad), Vector2(cs - pad * 2, cs - pad * 2))

	draw_rect(inner, def.get("color", Color.GRAY))
	draw_rect(inner, Color(0, 0, 0, 0.35), false, 2.0)

	# Icône / texte, centré dans la case.
	var icon := String(def.get("icon", "?"))
	var text_size := _font.get_string_size(icon, HORIZONTAL_ALIGNMENT_LEFT, -1, 18)
	var baseline := pos + Vector2(
		(cs - text_size.x) * 0.5,
		(cs + text_size.y) * 0.5 - 2.0)
	draw_string(_font, baseline, icon, HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color.WHITE)

	# Jauge de production (collecteurs).
	var cap := float(def.get("buffer_capacity", 0.0))
	if cap > 0.0:
		var buffered := float(b.get("buf_gold", 0.0)) + float(b.get("buf_elixir", 0.0))
		var frac := clampf(buffered / cap, 0.0, 1.0)
		var bar_bg := Rect2(pos.x + pad, pos.y + cs - pad - 6, cs - pad * 2, 5)
		draw_rect(bar_bg, Color(0, 0, 0, 0.45))
		if frac > 0.0:
			var res_key: String = "gold" if def.get("produces", {}).has("gold") else "elixir"
			draw_rect(Rect2(bar_bg.position, Vector2(bar_bg.size.x * frac, bar_bg.size.y)),
				GameData.RESOURCE_COLORS[res_key])
		# Pastille "prêt à récolter".
		if frac >= 0.98:
			draw_circle(pos + Vector2(cs - pad - 4, pad + 4), 5.0, Color("6ee7a0"))


## Rendu d'un bâtiment en chantier : couleur assombrie, contour "chantier",
## icône estompée, barre de progression et décompte en secondes.
func _draw_construction(b: Dictionary, def: Dictionary, pos: Vector2, pad: float) -> void:
	var cs := GameData.CELL_SIZE
	var inner := Rect2(pos + Vector2(pad, pad), Vector2(cs - pad * 2, cs - pad * 2))
	var base_col: Color = def.get("color", Color.GRAY)
	draw_rect(inner, base_col.darkened(0.5))
	draw_rect(inner, Color("f2c14e"), false, 2.0)

	var icon := String(def.get("icon", "?"))
	var icon_size := _font.get_string_size(icon, HORIZONTAL_ALIGNMENT_LEFT, -1, 14)
	draw_string(_font, pos + Vector2((cs - icon_size.x) * 0.5, cs * 0.42), icon,
		HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(1, 1, 1, 0.7))

	var build_time := maxf(float(def.get("build_time", 1.0)), 0.01)
	var time_left := float(b.get("time_left", 0.0))
	var frac := clampf(1.0 - (time_left / build_time), 0.0, 1.0)
	var bar_bg := Rect2(pos.x + pad, pos.y + cs - pad - 14, cs - pad * 2, 5)
	draw_rect(bar_bg, Color(0, 0, 0, 0.5))
	draw_rect(Rect2(bar_bg.position, Vector2(bar_bg.size.x * frac, bar_bg.size.y)), Color("f2c14e"))

	var label := "%ds" % ceili(time_left)
	var label_size := _font.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, 11)
	draw_string(_font, pos + Vector2((cs - label_size.x) * 0.5, cs - pad - 1), label,
		HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("f2c14e"))


func _draw_hover() -> void:
	var cs := GameData.CELL_SIZE
	var rect := Rect2(_hover_cell.x * cs, _hover_cell.y * cs, cs, cs)
	if selected_build_id != "":
		var ok: bool = village.can_place(selected_build_id, _hover_cell.x, _hover_cell.y).get("ok", false)
		var col: Color = Color("6ee7a0") if ok else Color("ef6f6f")
		draw_rect(rect, Color(col.r, col.g, col.b, 0.25))
		draw_rect(rect, col, false, 2.0)
	else:
		draw_rect(rect, Color(1, 1, 1, 0.10))
