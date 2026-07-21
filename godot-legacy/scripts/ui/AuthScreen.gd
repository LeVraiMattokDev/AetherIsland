class_name AuthScreen
extends Control
## Écran de connexion / inscription. Construit son interface par code pour
## éviter toute dépendance à un fichier .tscn.
##
## Émet `logged_in` une fois l'utilisateur authentifié.

signal logged_in

enum Mode { LOGIN, REGISTER }

var _mode: int = Mode.LOGIN
var _user_field: LineEdit
var _pass_field: LineEdit
var _pass2_field: LineEdit
var _pass2_row: Control
var _title: Label
var _submit_btn: Button
var _switch_btn: Button
var _message: Label


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	_build_ui()
	_apply_mode()


func _build_ui() -> void:
	var bg := ColorRect.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.color = Color("15192b")
	add_child(bg)

	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(center)

	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(420, 0)
	center.add_child(panel)

	var margin := MarginContainer.new()
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 28)
	panel.add_child(margin)

	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 14)
	margin.add_child(box)

	var brand := Label.new()
	brand.text = "🌋  AETHER ISLAND"
	brand.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	brand.add_theme_font_size_override("font_size", 30)
	brand.add_theme_color_override("font_color", Color("f2c14e"))
	box.add_child(brand)

	var subtitle := Label.new()
	subtitle.text = "Bâtissez votre village sur l'île volante"
	subtitle.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	subtitle.add_theme_color_override("font_color", Color("9aa4bf"))
	box.add_child(subtitle)

	box.add_child(_spacer(8))

	_title = Label.new()
	_title.add_theme_font_size_override("font_size", 20)
	box.add_child(_title)

	_user_field = LineEdit.new()
	_user_field.placeholder_text = "Nom d'utilisateur"
	box.add_child(_user_field)

	_pass_field = LineEdit.new()
	_pass_field.placeholder_text = "Mot de passe"
	_pass_field.secret = true
	box.add_child(_pass_field)

	_pass2_field = LineEdit.new()
	_pass2_field.placeholder_text = "Confirmer le mot de passe"
	_pass2_field.secret = true
	_pass2_row = _pass2_field
	box.add_child(_pass2_field)

	_message = Label.new()
	_message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_message.custom_minimum_size = Vector2(0, 24)
	box.add_child(_message)

	_submit_btn = Button.new()
	_submit_btn.custom_minimum_size = Vector2(0, 44)
	_submit_btn.pressed.connect(_on_submit)
	box.add_child(_submit_btn)

	_switch_btn = Button.new()
	_switch_btn.flat = true
	_switch_btn.pressed.connect(_on_switch_mode)
	box.add_child(_switch_btn)

	_user_field.text_submitted.connect(func(_t): _pass_field.grab_focus())
	_pass_field.text_submitted.connect(func(_t): _on_submit())
	_pass2_field.text_submitted.connect(func(_t): _on_submit())


func _spacer(height: int) -> Control:
	var s := Control.new()
	s.custom_minimum_size = Vector2(0, height)
	return s


func _apply_mode() -> void:
	_set_message("", false)
	if _mode == Mode.LOGIN:
		_title.text = "Connexion"
		_submit_btn.text = "Se connecter"
		_switch_btn.text = "Pas de compte ? Créer un compte"
		_pass2_row.visible = false
	else:
		_title.text = "Créer un compte"
		_submit_btn.text = "S'inscrire"
		_switch_btn.text = "Déjà un compte ? Se connecter"
		_pass2_row.visible = true
	_user_field.grab_focus()


func _on_switch_mode() -> void:
	_mode = Mode.REGISTER if _mode == Mode.LOGIN else Mode.LOGIN
	_apply_mode()


func _on_submit() -> void:
	var username := _user_field.text
	var password := _pass_field.text

	if _mode == Mode.REGISTER:
		if password != _pass2_field.text:
			_set_message("Les mots de passe ne correspondent pas.", false)
			return
		var reg := AuthManager.register(username, password)
		if not reg.get("ok", false):
			_set_message(String(reg.get("error", "Erreur.")), false)
			return
		# Inscription réussie : on connecte directement.
		_set_message("Compte créé !", true)

	var res := AuthManager.login(username, password)
	if not res.get("ok", false):
		_set_message(String(res.get("error", "Erreur.")), false)
		return
	logged_in.emit()


func _set_message(text: String, ok: bool) -> void:
	_message.text = text
	_message.add_theme_color_override(
		"font_color", Color("6ee7a0") if ok else Color("ef6f6f"))
