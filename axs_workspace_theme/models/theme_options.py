"""Workspace theme options: allowed values, defaults and palettes. Shared by the server and the web client."""
import re

PALETTES = {
    # name: (label, primary colour, top bar colour)
    'harbor': ('Harbor', '#2563eb', '#0f1f3d'),
    'cobalt': ('Cobalt', '#1d4ed8', '#1d4ed8'),
    'sky': ('Sky', '#0284c7', '#0c4a6e'),
    'lagoon': ('Lagoon', '#0d9488', '#134e4a'),
    'pine': ('Pine', '#15803d', '#14301f'),
    'olive': ('Olive', '#65743a', '#2b3218'),
    'amber': ('Amber', '#c2780c', '#3b2608'),
    'coral': ('Coral', '#e1574c', '#3d1714'),
    'crimson': ('Crimson', '#b91c3c', '#3f0d18'),
    'berry': ('Berry', '#a3367a', '#3a1230'),
    'violet': ('Violet', '#7c3aed', '#2e1065'),
    'lavender': ('Lavender', '#7a6fbf', '#ffffff'),
    'mocha': ('Mocha', '#8a5a3c', '#2f211a'),
    'steel': ('Steel', '#475569', '#1e293b'),
    'charcoal': ('Charcoal', '#374151', '#111827'),
    'paper': ('Paper', '#2563eb', '#ffffff'),
}

DRAWERS = {
    # name: (label, CSS background)
    'tide': ('Tide', 'linear-gradient(140deg, #0f1f3d 0%, #1e40af 55%, #60a5fa 100%)'),
    'reef': ('Reef', 'linear-gradient(140deg, #042f2e 0%, #0f766e 55%, #5eead4 100%)'),
    'canopy': ('Canopy', 'linear-gradient(140deg, #0c1f14 0%, #166534 60%, #86efac 100%)'),
    'dune': ('Dune', 'linear-gradient(140deg, #3b2608 0%, #b45309 55%, #fcd34d 100%)'),
    'ember': ('Ember', 'linear-gradient(140deg, #3d1714 0%, #c2410c 55%, #fdba74 100%)'),
    'orchid': ('Orchid', 'linear-gradient(140deg, #2e1065 0%, #7e22ce 55%, #f0abfc 100%)'),
    'night': ('Night', 'linear-gradient(170deg, #020617 0%, #0f172a 60%, #1e293b 100%)'),
    'cloud': ('Cloud', 'linear-gradient(140deg, #f8fafc 0%, #e2e8f0 60%, #cbd5e1 100%)'),
}

LIGHT_DRAWERS = ('cloud',)

FONTS = {
    'system': ('System default', None),
    'inter': ('Inter', 'Inter'),
    'roboto': ('Roboto', 'Roboto'),
    'open_sans': ('Open Sans', 'Open Sans'),
    'lato': ('Lato', 'Lato'),
    'poppins': ('Poppins', 'Poppins'),
    'montserrat': ('Montserrat', 'Montserrat'),
    'nunito': ('Nunito', 'Nunito'),
    'source_sans': ('Source Sans 3', 'Source Sans 3'),
    'rubik': ('Rubik', 'Rubik'),
    'custom': ('Custom font', None),
}

CHOICES = {
    'layout': ['classic', 'sidebar', 'mega'],
    'palette': list(PALETTES) + ['custom'],
    'drawer': list(DRAWERS) + ['custom', 'image'],
    'icon_style': ['standard', 'thin', '3d', 'duotone'],
    'button_style': ['default', 'rounded', 'pill', 'square', 'outline'],
    'sidebar_bg': ['default', 'navbar', 'color', 'image'],
    'font': list(FONTS),
    'font_size': ['small', 'normal', 'large'],
    'zoom': ['90', '100', '110', '120'],
    'chatter': ['right', 'bottom'],
}

BOOLEANS = ['dark', 'sidebar_pinned', 'drawer_group', 'column_search', 'column_reorder', 'list_attachments',
            'split_view', 'kanban_quick_view', 'floating_bar', 'track_recent']

COLORS = ['primary_color', 'navbar_color', 'drawer_color', 'sidebar_color']

DEFAULTS = {
    'layout': 'classic',
    'palette': 'harbor',
    'primary_color': '#2563eb',
    'navbar_color': '#0f1f3d',
    'drawer': 'tide',
    'drawer_color': '#0f1f3d',
    'sidebar_bg': 'default',
    'sidebar_color': '#111827',
    'icon_style': 'standard',
    'button_style': 'default',
    'font': 'system',
    'font_size': 'normal',
    'zoom': '100',
    'chatter': 'right',
    'dark': False,
    'sidebar_pinned': True,
    'drawer_group': False,
    'column_search': True,
    'column_reorder': True,
    'list_attachments': True,
    'split_view': False,
    'kanban_quick_view': True,
    'floating_bar': True,
    'track_recent': True,
    'favorites': [],
    'app_order': [],
    'split_width': 520,
}

# preferences every user keeps for himself, even when the appearance is set by the company
PERSONAL = ['dark', 'zoom', 'sidebar_pinned', 'favorites', 'app_order', 'drawer_group', 'split_view', 'split_width',
            'column_search', 'track_recent']

HEX = re.compile(r'^#[0-9a-fA-F]{6}$')
FONT_NAME = re.compile(r'^[A-Za-z0-9 \-]{1,40}$')


def _ids(value, limit):
    if not isinstance(value, (list, tuple)):
        return None
    return [int(v) for v in value if isinstance(v, int) or str(v).isdigit()][:limit]


def sanitize(values):
    """Keep only known keys with allowed values."""
    clean = {}
    for key, value in (values or {}).items():
        if key in CHOICES:
            value = str(value)
            if value in CHOICES[key]:
                clean[key] = value
        elif key in BOOLEANS:
            clean[key] = bool(value)
        elif key in COLORS:
            if isinstance(value, str) and HEX.match(value):
                clean[key] = value.lower()
        elif key in ('favorites', 'app_order'):
            ids = _ids(value, 200)
            if ids is not None:
                clean[key] = ids
        elif key == 'split_width':
            try:
                clean[key] = min(1200, max(320, int(value)))
            except (TypeError, ValueError):
                pass
    return clean


def contrast_color(hex_color):
    """Black or white text, whichever reads better on the colour."""
    red, green, blue = (int(hex_color[i:i + 2], 16) for i in (1, 3, 5))
    luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255
    return '#1f2328' if luminance > 0.6 else '#ffffff'


def colors(prefs):
    if prefs['palette'] == 'custom':
        return prefs['primary_color'], prefs['navbar_color']
    _label, primary, navbar = PALETTES[prefs['palette']]
    return primary, navbar


def head_values(prefs, drawer_image_url=None, sidebar_image_url=None, custom_font=None):
    """CSS classes and variables applied to the html element before the web client starts."""
    primary, navbar = colors(prefs)
    if prefs['drawer'] == 'custom':
        drawer = prefs['drawer_color']
    elif prefs['drawer'] == 'image' and drawer_image_url:
        drawer = "center / cover no-repeat url('%s')" % drawer_image_url
    else:
        drawer = DRAWERS.get(prefs['drawer'], DRAWERS['tide'])[1]
    sidebar_bg = prefs['sidebar_bg']
    if sidebar_bg == 'image' and not sidebar_image_url:
        sidebar_bg = 'default'
    sidebar = {'default': '#111827', 'navbar': navbar, 'color': prefs['sidebar_color'], 'image': '#111827'}[sidebar_bg]
    classes = ['o_axw_theme', 'o_axw_layout_%s' % prefs['layout'], 'o_axw_icons_%s' % prefs['icon_style'],
               'o_axw_btn_%s' % prefs['button_style'], 'o_axw_font_%s' % prefs['font'],
               'o_axw_fs_%s' % prefs['font_size'], 'o_axw_chatter_%s' % prefs['chatter'],
               'o_axw_sidebar_%s' % sidebar_bg]
    if prefs['dark']:
        classes.append('o_axw_dark')
    if prefs['sidebar_pinned'] and prefs['layout'] == 'sidebar':
        classes.append('o_axw_pinned')
    if contrast_color(navbar) == '#ffffff':
        classes.append('o_axw_navbar_dark')
    if contrast_color(sidebar) != '#ffffff':
        classes.append('o_axw_sidebar_light')
    if prefs['drawer'] in LIGHT_DRAWERS or (prefs['drawer'] == 'custom' and contrast_color(prefs['drawer_color']) != '#ffffff'):
        classes.append('o_axw_drawer_light')
    if prefs['floating_bar']:
        classes.append('o_axw_has_bar')
    if prefs['font'] == 'custom':
        font = custom_font if custom_font and FONT_NAME.match(custom_font) else None
    else:
        font = FONTS[prefs['font']][1]
    style = {
        '--axw-primary': primary,
        '--axw-on-primary': contrast_color(primary),
        '--axw-navbar': navbar,
        '--axw-on-navbar': contrast_color(navbar),
        '--axw-sidebar': sidebar,
        '--axw-on-sidebar': contrast_color(sidebar),
        '--axw-drawer-bg': drawer,
        '--axw-zoom': str(int(prefs['zoom']) / 100),
        '--axw-split-width': '%spx' % prefs['split_width'],
    }
    if font:
        style['--axw-font'] = "'%s'" % font
    if sidebar_image_url and sidebar_bg == 'image':
        style['--axw-sidebar-image'] = "url('%s')" % sidebar_image_url
    return {
        'classes': ' '.join(classes),
        'style': '; '.join('%s: %s' % item for item in style.items()),
        'theme_color': navbar if navbar.lower() != '#ffffff' else primary,
        'dark': prefs['dark'],
    }
