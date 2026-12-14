{
    'name': 'AXSync Workspace Theme',
    'version': '17.0.1.0.0',
    'summary': 'Backend theme and productivity workspace: sidebar and mega menu layouts, 16 palettes, icon and '
               'button styles, night mode, list column search, column drag and drop, split view, attachments in '
               'lists, kanban quick view, quick create, recent records, bookmarks, notes and to-do',
    'description': 'Workspace theme by AXSync.',
    'category': 'Themes/Backend',
    'author': 'AXSync',
    'website': 'https://axsync.com',
    'support': 'hunain@axsync.com',
    'license': 'OPL-1',
    'price': 60.0,
    'currency': 'USD',
    'depends': ['web', 'base_setup'],
    'data': [
        'security/security.xml',
        'security/ir.model.access.csv',
        'views/webclient_templates.xml',
        'views/webclient_dark_templates.xml',
        'views/settings_views.xml',
    ],
    'assets': {
        'web.assets_backend': [
            'axs_workspace_theme/static/src/scss/fonts.scss',
            'axs_workspace_theme/static/src/scss/theme.scss',
            'axs_workspace_theme/static/src/scss/workspace.scss',
            'axs_workspace_theme/static/src/scss/dark.scss',
            'axs_workspace_theme/static/src/js/theme_core.js',
            'axs_workspace_theme/static/src/js/workspace_bar.js',
            'axs_workspace_theme/static/src/js/theme_service.js',
            'axs_workspace_theme/static/src/js/systray.js',
            'axs_workspace_theme/static/src/js/list_tools.js',
            'axs_workspace_theme/static/src/js/view_tools.js',
            'axs_workspace_theme/static/src/xml/systray.xml',
            # right after the templates they extend, so that the templates of other apps built on them follow
            ('after', 'web/static/src/views/list/list_renderer.xml', 'axs_workspace_theme/static/src/xml/list_tools.xml'),
            ('after', 'web/static/src/views/kanban/kanban_record.xml', 'axs_workspace_theme/static/src/xml/view_tools.xml'),
        ],
    },
    'images': ['static/description/banner.png'],
    'installable': True,
    'application': True,
}
