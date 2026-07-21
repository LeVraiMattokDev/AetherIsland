class_name VillageGrid
extends Control
## Plateau du village en vue isométrique (façon Clash of Clans) : dessine
## la grille en losanges et les bâtiments comme des blocs pseudo-3D, gère
## la pose (mode construction) et la collecte des ressources au clic.
##
## Signaux :
##   village_changed()               -> le modèle a été modifié (à sauvegarder)
##   action_feedback(text, ok)       -> message court pour l'IHM
##   building_selected(index)        -> un bâtiment a été cliqué (info)

signal village_changed
signal action_feedback(text: String, ok: bool)
signal building_selected(index: int)

# Projection isométrique 2:1 classique.
const TILE_W := 64.0
const TILE_H := 32.0
const PAD := 24.0
const MAX_ISO_HEIGHT := 44.0

var village: Village
## Identifiant du bâtiment à poser, ou "" en mode normal (collecte).
var selected_build_id: String = ""

var _hover_cell := Vector2i(-1, -1)
var _font: Font
var _origin: Vector2
var _tex_cache: Dictionary = {}


func _ready() -> void:
	_font = ThemeDB.fallback_font
	mouse_filter = Control.MOUSE_FILTER_STOP

	var cols := float(GameData.GRID_COLS)
	var rows := float(GameData.GRID_ROWS)
	var footprint_w := (cols + rows) * TILE_W * 0.5
	var footprint_h := (cols + rows) * TILE_H * 0.5
	_origin = Vector2(PAD + rows * TILE_W * 0.5, PAD + MAX_ISO_HEIGHT)
	custom_minimum_size = Vector2(
		footprint_w + PAD * 2.0,
		footprint_h + MAX_ISO_HEIGHT + PAD * 2.0 + 24.0)


## Redessine en continu : nécessaire pour que les jauges de production et
## les décomptes de chantier/amélioration avancent sans attendre une
## interaction.
func _process(_delta: float) -> void:
	queue_redraw()


func set_village(v: Village) -> void:
	village = v
	queue_redraw()


func set_build_mode(id: String) -> void:
	selected_build_id = id
	queue_redraw()


## Vide le cache de textures (à appeler après qu'un asset admin a changé).
func invalidate_texture_cache() -> void:
	_tex_cache.clear()
	queue_redraw()


func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		var cell := _grid_from_screen(event.position)
		if cell != _hover_cell:
			_hover_cell = cell
			queue_redraw()
	elif event is InputEventMouseButton and event.pressed:
		if event.button_index == MOUSE_BUTTON_LEFT:
			_handle_click(_grid_from_screen(event.position))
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


# --- Projection isométrique -----------------------------------------------

## Coin (gx, gy) de la grille (coordonnées continues) -> position écran.
func _iso(gx: float, gy: float) -> Vector2:
	return _origin + Vector2((gx - gy) * TILE_W * 0.5, (gx + gy) * TILE_H * 0.5)


## Les 4 coins (nord, est, sud, ouest) du losange au sol de la case (gx, gy).
func _tile_polygon(gx: int, gy: int) -> PackedVector2Array:
	return PackedVector2Array([
		_iso(gx, gy),
		_iso(gx + 1, gy),
		_iso(gx + 1, gy + 1),
		_iso(gx, gy + 1),
	])


## Position écran -> case de grille (transformation inverse de `_iso`).
func _grid_from_screen(pos: Vector2) -> Vector2i:
	var local := pos - _origin
	var a := local.x * 2.0 / TILE_W  # = gx - gy
	var b := local.y * 2.0 / TILE_H  # = gx + gy
	var gx := (a + b) * 0.5
	var gy := (b - a) * 0.5
	return Vector2i(floori(gx), floori(gy))


# --- Rendu ---------------------------------------------------------------

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, custom_minimum_size), Color("10141f"))

	for y in GameData.GRID_ROWS:
		for x in GameData.GRID_COLS:
			_draw_floor_tile(x, y)

	if village == null:
		return

	var sorted: Array = village.buildings.duplicate()
	sorted.sort_custom(_depth_less)
	for b in sorted:
		_draw_building(b)

	if _hover_cell.x >= 0 and village.in_bounds(_hover_cell.x, _hover_cell.y):
		_draw_hover()


## Ordre peintre : les cases les plus "proches" (x+y grand) se dessinent
## après celles du fond, pour un chevauchement correct des bâtiments.
func _depth_less(a: Dictionary, b: Dictionary) -> bool:
	var da := int(a.get("x", 0)) + int(a.get("y", 0))
	var db := int(b.get("x", 0)) + int(b.get("y", 0))
	if da != db:
		return da < db
	return int(a.get("x", 0)) < int(b.get("x", 0))


func _draw_floor_tile(x: int, y: int) -> void:
	var poly := _tile_polygon(x, y)
	var tint := Color("223052") if (x + y) % 2 == 0 else Color("263a63")
	draw_colored_polygon(poly, tint)
	draw_polyline(PackedVector2Array([poly[0], poly[1], poly[2], poly[3], poly[0]]),
		Color(1, 1, 1, 0.05), 1.0)


func _draw_building(b: Dictionary) -> void:
	var id := String(b.get("id", ""))
	var x := int(b.get("x", 0))
	var y := int(b.get("y", 0))
	var level := int(b.get("level", 1))
	var def := GameData.get_def(id)
	var under_construction := float(b.get("time_left", 0.0)) > 0.0
	var upgrading := float(b.get("upgrade_time_left", 0.0)) > 0.0

	var floor_poly := _tile_polygon(x, y)
	var height := GameData.iso_height(id)
	if under_construction:
		height *= 0.35

	var top_poly := PackedVector2Array()
	for p in floor_poly:
		top_poly.append(p + Vector2(0, -height))

	var color: Color = def.get("color", Color.GRAY)
	if under_construction:
		color = color.darkened(0.55)

	# Face ouest (gauche), la plus sombre.
	draw_colored_polygon(PackedVector2Array([
		floor_poly[3], floor_poly[2], top_poly[2], top_poly[3],
	]), color.darkened(0.35))
	# Face est (droite), intermédiaire.
	draw_colored_polygon(PackedVector2Array([
		floor_poly[1], floor_poly[2], top_poly[2], top_poly[1],
	]), color.darkened(0.15))
	# Toit : face la plus claire, support de l'icône/asset.
	draw_colored_polygon(top_poly, color)
	var outline_col := Color("8fd1ff") if upgrading else Color(0, 0, 0, 0.4)
	draw_polyline(PackedVector2Array([top_poly[0], top_poly[1], top_poly[2], top_poly[3], top_poly[0]]),
		outline_col, 2.0 if upgrading else 1.0)

	var center := _iso(x + 0.5, y + 0.5) + Vector2(0, -height)
	_draw_building_face(id, level, center)

	if under_construction:
		_draw_construction_overlay(b, def, floor_poly[2])
	elif upgrading:
		_draw_upgrade_overlay(b, id, level, floor_poly[2])
	else:
		_draw_gauge(b, id, level, floor_poly[2])
		if level > 1:
			_draw_level_badge(level, top_poly[0])


func _draw_building_face(id: String, level: int, center: Vector2) -> void:
	var stats := GameData.stats_at(id, level)
	var asset_path := String(stats.get("asset", ""))
	var tex := _get_texture(asset_path)
	if tex != null:
		var size := Vector2(GameData.CELL_SIZE, GameData.CELL_SIZE) * 0.7
		draw_texture_rect(tex, Rect2(center - size * 0.5, size), false)
		return
	var icon := String(GameData.get_def(id).get("icon", "?"))
	var text_size := _font.get_string_size(icon, HORIZONTAL_ALIGNMENT_LEFT, -1, 14)
	var baseline := center + Vector2(-text_size.x * 0.5, text_size.y * 0.5 - 2.0)
	draw_string(_font, baseline, icon, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color.WHITE)


func _get_texture(path: String) -> Texture2D:
	if path == "":
		return null
	if _tex_cache.has(path):
		return _tex_cache[path]
	var img := Image.new()
	var tex: Texture2D = null
	if img.load(path) == OK:
		tex = ImageTexture.create_from_image(img)
	_tex_cache[path] = tex
	return tex


func _draw_gauge(b: Dictionary, id: String, level: int, bottom: Vector2) -> void:
	var stats := GameData.stats_at(id, level)
	var cap := float(stats.get("buffer_capacity", 0.0))
	if cap <= 0.0:
		return
	var buffered := float(b.get("buf_gold", 0.0)) + float(b.get("buf_elixir", 0.0))
	var frac := clampf(buffered / cap, 0.0, 1.0)
	var w := TILE_W * 0.55
	var bar_bg := Rect2(bottom.x - w * 0.5, bottom.y - 8.0, w, 4.0)
	draw_rect(bar_bg, Color(0, 0, 0, 0.5))
	if frac > 0.0:
		var produces: Dictionary = stats.get("produces", {})
		var res_key: String = "gold" if produces.has("gold") else "elixir"
		draw_rect(Rect2(bar_bg.position, Vector2(bar_bg.size.x * frac, bar_bg.size.y)),
			GameData.RESOURCE_COLORS[res_key])
	if frac >= 0.98:
		draw_circle(bottom + Vector2(0, -12.0), 4.0, Color("6ee7a0"))


func _draw_construction_overlay(b: Dictionary, def: Dictionary, bottom: Vector2) -> void:
	var build_time := maxf(float(def.get("build_time", 1.0)), 0.01)
	var time_left := float(b.get("time_left", 0.0))
	var frac := clampf(1.0 - (time_left / build_time), 0.0, 1.0)
	_draw_progress_bar(bottom, frac, Color("f2c14e"))
	_draw_countdown(bottom, time_left)


func _draw_upgrade_overlay(b: Dictionary, id: String, level: int, bottom: Vector2) -> void:
	var next_stats := GameData.stats_at(id, level + 1)
	var total_time := maxf(float(next_stats.get("build_time", 1.0)), 0.01)
	var time_left := float(b.get("upgrade_time_left", 0.0))
	var frac := clampf(1.0 - (time_left / total_time), 0.0, 1.0)
	_draw_progress_bar(bottom, frac, Color("8fd1ff"))
	_draw_countdown(bottom, time_left)


func _draw_progress_bar(bottom: Vector2, frac: float, color: Color) -> void:
	var w := TILE_W * 0.55
	var bar_bg := Rect2(bottom.x - w * 0.5, bottom.y - 6.0, w, 4.0)
	draw_rect(bar_bg, Color(0, 0, 0, 0.55))
	draw_rect(Rect2(bar_bg.position, Vector2(bar_bg.size.x * frac, bar_bg.size.y)), color)


func _draw_countdown(bottom: Vector2, time_left: float) -> void:
	var label := "%ds" % ceili(time_left)
	var lsize := _font.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, 10)
	draw_string(_font, bottom + Vector2(-lsize.x * 0.5, -10.0), label,
		HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color("f2c14e"))


func _draw_level_badge(level: int, roof_north: Vector2) -> void:
	var label := "N%d" % level
	var lsize := _font.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, 10)
	var pos := roof_north + Vector2(-lsize.x * 0.5, 10.0)
	draw_rect(Rect2(pos + Vector2(-3.0, -lsize.y), lsize + Vector2(6.0, 4.0)), Color(0, 0, 0, 0.6))
	draw_string(_font, pos, label, HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color("8fd1ff"))


func _draw_hover() -> void:
	var poly := _tile_polygon(_hover_cell.x, _hover_cell.y)
	var outline := PackedVector2Array([poly[0], poly[1], poly[2], poly[3], poly[0]])
	if selected_build_id != "":
		var ok: bool = village.can_place(selected_build_id, _hover_cell.x, _hover_cell.y).get("ok", false)
		var col: Color = Color("6ee7a0") if ok else Color("ef6f6f")
		draw_colored_polygon(poly, Color(col.r, col.g, col.b, 0.28))
		draw_polyline(outline, col, 2.0)
	else:
		draw_colored_polygon(poly, Color(1, 1, 1, 0.12))
