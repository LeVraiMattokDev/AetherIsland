extends Node
## Données statiques du jeu : dimensions de la grille du village et
## catalogue des bâtiments (économie + défenses).
##
## Autoload accessible partout via `GameData`.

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
# Chaque chantier occupe un ouvrier jusqu'à la fin de sa construction. Le
# village démarre avec START_WORKERS et peut en employer jusqu'à MAX_WORKERS.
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
# Chaque définition :
#   name            : nom affiché
#   category        : "core" | "resource" | "storage" | "defense"
#   max_count       : nombre maximum pour un village de niveau 1
#   cost            : { ressource: quantité }
#   produces        : { ressource: production/seconde }
#   buffer_capacity : réserve interne d'un collecteur avant collecte
#   storage         : { ressource: capacité de stockage ajoutée }
#   hp              : points de vie
#   dps             : dégâts/seconde (défenses)
#   atk_range       : portée en cases (défenses)
#   build_time      : durée du chantier en secondes (0 = instantané, sans
#                      ouvrier — c'est le cas des murs, comme dans CoC)
#   color / icon    : rendu visuel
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

# Ordre d'affichage dans le panneau de construction.
const BUILD_ORDER := [
	"gold_mine", "elixir_collector",
	"gold_storage", "elixir_storage",
	"cannon", "archer_tower", "wall",
]


func get_def(id: String) -> Dictionary:
	return CATALOG.get(id, {})


func exists(id: String) -> bool:
	return CATALOG.has(id)


func category_color(id: String) -> Color:
	return get_def(id).get("color", Color.WHITE)
