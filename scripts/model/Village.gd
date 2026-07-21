class_name Village
extends RefCounted
## Modèle de données d'un village : ressources du joueur, bâtiments posés
## sur la grille, production et économie. Sérialisable en Dictionary pour
## la sauvegarde.
##
## Un bâtiment est un Dictionary :
##   { id, x, y, buf_gold, buf_elixir, time_left }
## `time_left` est le temps de chantier restant en secondes ; à 0 le
## bâtiment est terminé et pleinement fonctionnel (production, capacité,
## défense). Pendant le chantier, un ouvrier est occupé.

const START_GOLD := 500.0
const START_ELIXIR := 500.0

var gold: float = START_GOLD
var elixir: float = START_ELIXIR
var buildings: Array = []
var workers: int = GameData.START_WORKERS


## Crée un village neuf avec un Hôtel de Ville de niveau 1 au centre.
static func create_new() -> Village:
	var v := Village.new()
	var cx := int(GameData.GRID_COLS / 2.0) - 1
	var cy := int(GameData.GRID_ROWS / 2.0) - 1
	v._add_building("town_hall", cx, cy)
	return v


# --- Économie ------------------------------------------------------------

func stock(res: String) -> float:
	return gold if res == "gold" else elixir


func capacity(res: String) -> float:
	var total := 0.0
	for b in buildings:
		if _pending(b):
			continue
		var def := GameData.get_def(b.get("id", ""))
		total += float(def.get("storage", {}).get(res, 0))
	return total


func _set_stock(res: String, value: float) -> void:
	var capped := clampf(value, 0.0, capacity(res))
	if res == "gold":
		gold = capped
	else:
		elixir = capped


func can_afford(cost: Dictionary) -> bool:
	for res in cost:
		if stock(res) < float(cost[res]):
			return false
	return true


func _spend(cost: Dictionary) -> void:
	for res in cost:
		_set_stock(res, stock(res) - float(cost[res]))


## Fait progresser les chantiers en cours et la production des collecteurs
## déjà terminés.
func tick(delta: float) -> void:
	for b in buildings:
		var time_left := float(b.get("time_left", 0.0))
		if time_left > 0.0:
			b["time_left"] = maxf(0.0, time_left - delta)
			continue
		var def := GameData.get_def(b.get("id", ""))
		var produces: Dictionary = def.get("produces", {})
		if produces.is_empty():
			continue
		var cap := float(def.get("buffer_capacity", 0.0))
		for res in produces:
			var key := "buf_" + String(res)
			var cur := float(b.get(key, 0.0))
			b[key] = minf(cur + float(produces[res]) * delta, cap)


## Total en attente de collecte, tous collecteurs confondus.
func pending(res: String) -> float:
	var total := 0.0
	for b in buildings:
		total += float(b.get("buf_" + res, 0.0))
	return total


## Vide la réserve interne d'un bâtiment vers le stock du joueur.
## Retourne ce qui a réellement été ajouté (limité par la capacité).
func collect(index: int) -> Dictionary:
	var got := {}
	if index < 0 or index >= buildings.size():
		return got
	var b: Dictionary = buildings[index]
	for res in GameData.RESOURCES:
		var key := "buf_" + String(res)
		var amount := float(b.get(key, 0.0))
		if amount <= 0.0:
			continue
		var before := stock(res)
		_set_stock(res, before + amount)
		var added := stock(res) - before
		b[key] = amount - added
		if added > 0.0:
			got[res] = added
	return got


## Collecte tous les bâtiments d'un coup. Retourne le total récolté.
func collect_all() -> Dictionary:
	var got := {}
	for i in buildings.size():
		var part := collect(i)
		for res in part:
			got[res] = got.get(res, 0.0) + part[res]
	return got


# --- Bâtiments -----------------------------------------------------------

func count_of(id: String) -> int:
	var n := 0
	for b in buildings:
		if b.get("id", "") == id:
			n += 1
	return n


func building_at(x: int, y: int) -> int:
	for i in buildings.size():
		var b: Dictionary = buildings[i]
		if int(b.get("x", -1)) == x and int(b.get("y", -1)) == y:
			return i
	return -1


func in_bounds(x: int, y: int) -> bool:
	return x >= 0 and y >= 0 and x < GameData.GRID_COLS and y < GameData.GRID_ROWS


## Peut-on poser ce bâtiment ici ? (grille, collision, quota, coût, ouvrier)
func can_place(id: String, x: int, y: int) -> Dictionary:
	if not GameData.exists(id):
		return {"ok": false, "error": "Bâtiment inconnu."}
	if not in_bounds(x, y):
		return {"ok": false, "error": "Hors de l'île."}
	if building_at(x, y) != -1:
		return {"ok": false, "error": "Case déjà occupée."}
	var def := GameData.get_def(id)
	if count_of(id) >= int(def.get("max_count", 0)):
		return {"ok": false, "error": "Quantité maximale atteinte pour le niveau 1."}
	if not can_afford(def.get("cost", {})):
		return {"ok": false, "error": "Ressources insuffisantes."}
	if float(def.get("build_time", 0.0)) > 0.0 and workers_free() <= 0:
		return {"ok": false, "error": "Aucun ouvrier disponible."}
	return {"ok": true}


## Pose le bâtiment (débite le coût, occupe un ouvrier). Suppose can_place()
## déjà validé.
func place(id: String, x: int, y: int) -> Dictionary:
	var check := can_place(id, x, y)
	if not check.get("ok", false):
		return check
	_spend(GameData.get_def(id).get("cost", {}))
	var build_time := float(GameData.get_def(id).get("build_time", 0.0))
	_add_building(id, x, y, build_time)
	return {"ok": true}


func _add_building(id: String, x: int, y: int, time_left: float = 0.0) -> void:
	buildings.append({
		"id": id,
		"x": x,
		"y": y,
		"buf_gold": 0.0,
		"buf_elixir": 0.0,
		"time_left": time_left,
	})


func _pending(b: Dictionary) -> bool:
	return float(b.get("time_left", 0.0)) > 0.0


## Le bâtiment à cet index est-il encore en chantier ?
func is_under_construction(index: int) -> bool:
	if index < 0 or index >= buildings.size():
		return false
	return _pending(buildings[index])


func workers_busy() -> int:
	var busy := 0
	for b in buildings:
		if _pending(b):
			busy += 1
	return busy


func workers_free() -> int:
	return maxi(0, workers - workers_busy())


## Emploie un ouvrier supplémentaire (coût croissant en or), jusqu'au
## maximum autorisé.
func buy_worker() -> Dictionary:
	var cost := GameData.worker_cost(workers)
	if cost < 0:
		return {"ok": false, "error": "Nombre maximum d'ouvriers atteint."}
	if gold < float(cost):
		return {"ok": false, "error": "Or insuffisant."}
	_spend({"gold": cost})
	workers += 1
	return {"ok": true}


# --- Statistiques (résumé de défense / économie) ------------------------

func total_dps() -> float:
	var dps := 0.0
	for b in buildings:
		if _pending(b):
			continue
		dps += float(GameData.get_def(b.get("id", "")).get("dps", 0.0))
	return dps


func production_per_min(res: String) -> float:
	var per_sec := 0.0
	for b in buildings:
		if _pending(b):
			continue
		var produces: Dictionary = GameData.get_def(b.get("id", "")).get("produces", {})
		per_sec += float(produces.get(res, 0.0))
	return per_sec * 60.0


# --- Sérialisation -------------------------------------------------------

func to_dict() -> Dictionary:
	return {
		"version": 1,
		"gold": gold,
		"elixir": elixir,
		"workers": workers,
		"buildings": buildings.duplicate(true),
	}


static func from_dict(data: Dictionary) -> Village:
	var v := Village.new()
	v.gold = float(data.get("gold", START_GOLD))
	v.elixir = float(data.get("elixir", START_ELIXIR))
	v.workers = clampi(int(data.get("workers", GameData.START_WORKERS)),
		GameData.START_WORKERS, GameData.MAX_WORKERS)
	v.buildings = []
	for b in data.get("buildings", []):
		if typeof(b) != TYPE_DICTIONARY or not GameData.exists(b.get("id", "")):
			continue
		v.buildings.append({
			"id": String(b.get("id", "")),
			"x": int(b.get("x", 0)),
			"y": int(b.get("y", 0)),
			"buf_gold": float(b.get("buf_gold", 0.0)),
			"buf_elixir": float(b.get("buf_elixir", 0.0)),
			"time_left": float(b.get("time_left", 0.0)),
		})
	# Sécurité : un village doit toujours avoir un HDV.
	if v.count_of("town_hall") == 0:
		var cx := int(GameData.GRID_COLS / 2.0) - 1
		var cy := int(GameData.GRID_ROWS / 2.0) - 1
		v._add_building("town_hall", cx, cy)
	# Rogner les stocks à la capacité courante.
	v.gold = clampf(v.gold, 0.0, v.capacity("gold"))
	v.elixir = clampf(v.elixir, 0.0, v.capacity("elixir"))
	return v
