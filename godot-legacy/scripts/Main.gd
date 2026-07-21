extends Control
## Point d'entrée : aiguille entre l'écran d'authentification et le village
## selon l'état de connexion.

var _current: Control


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	_show_auth()


func _show_auth() -> void:
	_swap(AuthScreen.new())
	(_current as AuthScreen).logged_in.connect(_show_village)


func _show_village() -> void:
	_swap(VillageScreen.new())
	(_current as VillageScreen).logout_requested.connect(_on_logout)


func _on_logout() -> void:
	AuthManager.logout()
	_show_auth()


func _swap(screen: Control) -> void:
	if _current != null and is_instance_valid(_current):
		_current.queue_free()
	_current = screen
	screen.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(screen)
