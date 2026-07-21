extends Node
## Données du jeu : dimensions de la grille, catalogue des bâtiments
## (économie + défenses) et surcouche éditable par l'admin (bâtiments et
## niveaux d'amélioration créés en jeu, avec assets personnalisés).
##
## Autoload accessible partout via `GameData`.

const CUSTOM_PATH := "user://custom_buildings.json"
const ASSET_DIR := "user://assets/buildings"

# --- Grille du village ---------------------------------------------------
const GRID_COLS := 12
const GRID_ROWS := 9
const CELL_SIZE := 68

# --- Ressources ----------------------------------------------------------
const RESOURCES := ["gold", "elixir"]

const RESOURCE_LABELS := {
	"gold": "Or",
	"elixir": "Élixir",
}

const RESOURCE_COLORS := {
	"gold": Color("f2c14e"),
	"elixir": Color("c471ed"),
}

# --- Ouvriers --------------------------------------------------------------
# Chaque chantier (construction ou amélioration) occupe un ouvrier jusqu'à
# la fin. Le village démarre avec START_WORKERS et peut en employer jusqu'à
# MAX_WORKERS.
const START_WORKERS := 2
const MAX_WORKERS := 6

# Coût en or du 3e, 4e, 5e et 6e ouvrier (index 0 -> 3e ouvrier, etc.).
const WORKER_COSTS := [500, 1200, 2500, 5000]


## Coût pour employer l'ouvrier suivant, ou -1 si déjà au maximum.
func worker_cost(current_count: int) -> int:
	if current_count >= MAX_WORKERS:
		return -1
	return WORKER_COSTS[current_count - START_WORKERS]

# --- Catalogue des bâtiments --------------------------------------------
# Chaque définition (niveau 1) :
#   name            : nom affiché
#   category        : "core" | "resource" | "storage" | "defense"
#   max_count       : nombre maximum d'exemplaires
#   cost            : { ressource: quantité }
#   produces        : { ressource: production/seconde }
#   buffer_capacity : réserve interne d'un collecteur avant collecte
#   storage         : { ressource: capacité de stockage ajoutée }
#   hp              : points de vie
#   dps             : dégâts/seconde (défenses)
#   atk_range       : portée en cases (défenses)
#   build_time      : durée du chantier en secondes (0 = instantané, sans
#                      ouvrier — c'est le cas des murs, comme dans CoC)
#   color / icon    : rendu de secours (si aucun asset choisi)
#   asset           : chemin user:// vers une image choisie par l'admin
#   levels          : Array de définitions pour les niveaux 2, 3, ... même
#                      forme que le niveau 1 (le coût/temps y est celui de
#                      l'amélioration vers ce niveau)
const CATALOG := {
	"town_hall": {
		"name": "Hôtel de Ville",
		"category": "core",
		"max_count": 1,
		"cost": {},
		"produces": {},
		"buffer_capacity": 0.0,
		"storage": {"gold": 1000, "elixir": 1000},
		"hp": 450,
		"dps": 0.0,
		"atk_range": 0.0,
		"build_time": 0.0,
		"color": Color("d4af37"),
		"icon": "HDV",
	},
	"gold_mine": {
		"name": "Mine d'or",
		"category": "resource",
		"max_count": 6,
		"cost": {"elixir": 100},
		"produces": {"gold": 0.6},
		"buffer_capacity": 500.0,
		"storage": {},
		"hp": 200,
		"dps": 0.0,
		"atk_range": 0.0,
		"build_time": 10.0,
		"color": Color("caa437"),
		"icon": "Or",
	},
	"elixir_collector": {
		"name": "Collecteur d'élixir",
		"category": "resource",
		"max_count": 6,
		"cost": {"gold": 100},
		"produces": {"elixir": 0.6},
		"buffer_capacity": 500.0,
		"storage": {},
		"hp": 200,
		"dps": 0.0,
		"atk_range": 0.0,
		"build_time": 10.0,
		"color": Color("9b4dca"),
		"icon": "Éx",
	},
	"gold_storage": {
		"name": "Réserve d'or",
		"category": "storage",
		"max_count": 3,
		"cost": {"elixir": 300},
		"produces": {},
		"buffer_capacity": 0.0,
		"storage": {"gold": 2500},
		"hp": 400,
		"dps": 0.0,
		"atk_range": 0.0,
		"build_time": 20.0,
		"color": Color("8f7420"),
		"icon": "$Or",
	},
	"elixir_storage": {
		"name": "Réserve d'élixir",
		"category": "storage",
		"max_count": 3,
		"cost": {"gold": 300},
		"produces": {},
		"buffer_capacity": 0.0,
		"storage": {"elixir": 2500},
		"hp": 400,
		"dps": 0.0,
		"atk_range": 0.0,
		"build_time": 20.0,
		"color": Color("6a2f96"),
		"icon": "$Éx",
	},
	"cannon": {
		"name": "Canon",
		"category": "defense",
		"max_count": 4,
		"cost": {"gold": 250},
		"produces": {},
		"buffer_capacity": 0.0,
		"storage": {},
		"hp": 420,
		"dps": 9.0,
		"atk_range": 4.0,
		"build_time": 30.0,
		"color": Color("8a8f98"),
		"icon": "Cn",
	},
	"archer_tower": {
		"name": "Tour d'archers",
		"category": "defense",
		"max_count": 3,
		"cost": {"gold": 500},
		"produces": {},
		"buffer_capacity": 0.0,
		"storage": {},
		"hp": 380,
		"dps": 11.0,
		"atk_range": 5.0,
		"build_time": 45.0,
		"color": Color("6f7a8a"),
		"icon": "Ar",
	},
	"wall": {
		"name": "Mur",
		"category": "defense",
		"max_count": 24,
		"cost": {"gold": 50},
		"produces": {},
		"buffer_capacity": 0.0,
		"storage": {},
		"hp": 300,
		"dps": 0.0,
		"atk_range": 0.0,
		"build_time": 0.0,
		"color": Color("7d7566"),
		"icon": "▦",
	},
}

# Hauteur (en pixels) de l'extrusion isométrique, par catégorie.
const ISO_HEIGHT_BY_CATEGORY := {
	"core": 40.0,
	"defense": 30.0,
	"storage": 26.0,
	"resource": 22.0,
}
const ISO_HEIGHT_DEFAULT := 22.0
const ISO_HEIGHT_WALL := 10.0

## Catégories que l'admin peut attribuer à un nouveau bâtiment.
const EDITABLE_CATEGORIES := ["resource", "storage", "defense"]

# Bâtiments définis en jeu par l'admin (fusionnés par-dessus CATALOG).
var _overrides: Dictionary = {}


func _ready() -> void:
	_overrides = _load_overrides()


# --- Accès au catalogue (fusionné) ---------------------------------------

func exists(id: String) -> bool:
	return CATALOG.has(id) or _overrides.has(id)


func is_builtin(id: String) -> bool:
	return CATALOG.has(id)


## Définition complète (niveau 1) d'un bâtiment, surcharges admin incluses.
func get_def(id: String) -> Dictionary:
	var merged := (CATALOG.get(id, {}) as Dictionary).duplicate(true)
	if _overrides.has(id):
		merged.merge(_overrides[id], true)
	return merged


## Tous les identifiants connus (bâtiments officiels + créés par l'admin).
func all_ids() -> Array:
	var ids := {}
	for id in CATALOG.keys():
		ids[id] = true
	for id in _overrides.keys():
		ids[id] = true
	return ids.keys()


## Identifiants constructibles (hors "core"), groupés par catégorie.
func buildable_by_category() -> Dictionary:
	var groups := {}
	for cat in EDITABLE_CATEGORIES:
		groups[cat] = []
	for id in all_ids():
		var def := get_def(id)
		var cat := String(def.get("category", ""))
		if groups.has(cat):
			groups[cat].append(id)
	for cat in groups:
		groups[cat].sort()
	return groups


func category_color(id: String) -> Color:
	return get_def(id).get("color", Color.WHITE)


func iso_height(id: String) -> float:
	if id == "wall":
		return ISO_HEIGHT_WALL
	var cat := String(get_def(id).get("category", ""))
	return float(ISO_HEIGHT_BY_CATEGORY.get(cat, ISO_HEIGHT_DEFAULT))


# --- Niveaux / améliorations ---------------------------------------------

## Nombre de niveaux définis pour ce bâtiment (au moins 1).
func max_level(id: String) -> int:
	var def := get_def(id)
	var levels: Array = def.get("levels", [])
	return 1 + levels.size()


## Statistiques effectives d'un bâtiment à un niveau donné : le niveau 1
## correspond à la définition de base, les niveaux suivants surchargent les
## champs numériques renseignés dans `levels[niveau - 2]`.
func stats_at(id: String, level: int) -> Dictionary:
	var base := get_def(id)
	if level <= 1:
		return base
	var levels: Array = base.get("levels", [])
	if levels.is_empty():
		return base
	var idx: int = clampi(level - 2, 0, levels.size() - 1)
	var merged := base.duplicate(true)
	merged.merge(levels[idx], true)
	return merged


# --- Édition admin : bâtiments personnalisés ------------------------------

## Crée ou met à jour un bâtiment (officiel ou personnalisé). `def` doit
## contenir les mêmes champs que CATALOG. Les champs non fournis pour un
## bâtiment officiel restent hérités de la version de base.
func save_building(id: String, def: Dictionary) -> void:
	_overrides[id] = def.duplicate(true)
	_save_overrides()


## Supprime un bâtiment personnalisé. Impossible pour un bâtiment officiel.
func delete_building(id: String) -> bool:
	if is_builtin(id) or not _overrides.has(id):
		return false
	_overrides.erase(id)
	_save_overrides()
	return true


func _load_overrides() -> Dictionary:
	if not FileAccess.file_exists(CUSTOM_PATH):
		return {}
	var f := FileAccess.open(CUSTOM_PATH, FileAccess.READ)
	if f == null:
		return {}
	var data: Variant = JSON.parse_string(f.get_as_text())
	f.close()
	if typeof(data) != TYPE_DICTIONARY:
		return {}
	# Les couleurs sont sérialisées en chaîne hexadécimale : on les reconvertit.
	for id in data:
		var d: Dictionary = data[id]
		if d.has("color") and typeof(d["color"]) == TYPE_STRING:
			d["color"] = Color(d["color"])
	return data


func _save_overrides() -> void:
	var f := FileAccess.open(CUSTOM_PATH, FileAccess.WRITE)
	if f == null:
		push_error("Impossible d'écrire " + CUSTOM_PATH)
		return
	var serializable := {}
	for id in _overrides:
		var d: Dictionary = (_overrides[id] as Dictionary).duplicate(true)
		if d.has("color") and typeof(d["color"]) == TYPE_COLOR:
			d["color"] = (d["color"] as Color).to_html(false)
		serializable[id] = d
	f.store_string(JSON.stringify(serializable, "\t"))
	f.close()


# --- Assets choisis par l'admin -------------------------------------------

## Copie une image choisie sur le disque vers le dossier d'assets du jeu et
## retourne son chemin user://, ou "" en cas d'échec.
func import_asset_image(id: String, source_path: String) -> String:
	DirAccess.make_dir_recursive_absolute(ASSET_DIR)
	var ext := source_path.get_extension()
	var dest := "%s/%s_%d.%s" % [ASSET_DIR, id, Time.get_unix_time_from_system(), ext]
	var err := DirAccess.copy_absolute(source_path, dest)
	if err != OK:
		return ""
	return dest
