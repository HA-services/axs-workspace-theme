import base64
import json

from odoo.exceptions import AccessError, UserError, ValidationError
from odoo.release import version_info
from odoo.tests import HttpCase, tagged

from ..models import theme_options

MAJOR = version_info[0]
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')


@tagged('post_install', '-at_install', 'axs_workspace_theme')
class TestWorkspaceTheme(HttpCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.company = cls.env.company
        cls.company.write({'axw_theme_prefs': False, 'axw_theme_allow_user': True, 'axw_drawer_image': False,
                           'axw_sidebar_image': False, 'axw_custom_font': False})
        cls.admin = cls.env.ref('base.user_admin')
        cls.admin.axw_theme_prefs = False
        groups = 'group_ids' if MAJOR >= 19 else 'groups_id'
        cls.user = cls.env['res.users'].create({
            'name': 'Workspace Tester', 'login': 'axw_ws_tester', 'password': 'axw_ws_tester_pw',
            'email': 'tester@example.com', groups: [(6, 0, cls.base_groups())]})
        cls.other = cls.env['res.users'].create({
            'name': 'Other Tester', 'login': 'axw_ws_other', 'password': 'axw_ws_other_pw',
            groups: [(6, 0, cls.base_groups())]})
        cls.partner = cls.env['res.partner'].create({'name': 'Workspace Partner'})
        # actions already configured in the database are not part of these tests
        cls.env['axw.theme.quick.create'].search([]).write({'active': False})

    @classmethod
    def base_groups(cls):
        # internal users who may create contacts
        return [cls.env.ref('base.group_user').id, cls.env.ref('base.group_partner_manager').id]

    def as_user(self, user=None):
        return self.env['res.users'].with_user(user or self.user)

    # ------------------------------------------------------------------ options

    def test_sanitize(self):
        clean = theme_options.sanitize({
            'layout': 'mega', 'palette': 'nope', 'primary_color': '#12AB34', 'navbar_color': 'red',
            'dark': 1, 'zoom': 110, 'favorites': [3, '4', 'x'], 'unknown': 'value', 'icon_style': '3d',
            'button_style': 'pill', 'app_order': [9, 8], 'split_width': 50, 'sidebar_bg': 'image'})
        self.assertEqual(clean, {'layout': 'mega', 'primary_color': '#12ab34', 'dark': True, 'zoom': '110',
                                 'favorites': [3, 4], 'icon_style': '3d', 'button_style': 'pill',
                                 'app_order': [9, 8], 'split_width': 320, 'sidebar_bg': 'image'})
        self.assertEqual(len(theme_options.PALETTES), 16)
        self.assertEqual(len(theme_options.FONTS), 11)

    def test_head_values(self):
        prefs = dict(theme_options.DEFAULTS, layout='sidebar', palette='custom', primary_color='#ffcc00',
                     navbar_color='#101010', drawer='cloud', dark=True, font='inter', zoom='120',
                     sidebar_pinned=True, icon_style='duotone', button_style='pill', sidebar_bg='image')
        head = theme_options.head_values(prefs, drawer_image_url=None, sidebar_image_url='/img.png')
        classes = head['classes'].split()
        for cls in ('o_axw_theme', 'o_axw_layout_sidebar', 'o_axw_dark', 'o_axw_pinned', 'o_axw_navbar_dark',
                    'o_axw_drawer_light', 'o_axw_font_inter', 'o_axw_icons_duotone', 'o_axw_btn_pill',
                    'o_axw_sidebar_image', 'o_axw_has_bar'):
            self.assertIn(cls, classes)
        self.assertIn('--axw-primary: #ffcc00', head['style'])
        self.assertIn('--axw-on-primary: #1f2328', head['style'], 'dark text on a light colour')
        self.assertIn("--axw-font: 'Inter'", head['style'])
        self.assertIn('--axw-zoom: 1.2', head['style'])
        self.assertIn("--axw-sidebar-image: url('/img.png')", head['style'])
        self.assertEqual(head['theme_color'], '#101010')
        # no sidebar image uploaded: the sidebar falls back to the dark background
        head = theme_options.head_values(prefs, sidebar_image_url=None)
        self.assertIn('o_axw_sidebar_default', head['classes'].split())
        # custom font: only a validated name is used
        custom = dict(prefs, font='custom')
        self.assertIn("--axw-font: 'Segoe UI'", theme_options.head_values(custom, custom_font='Segoe UI')['style'])
        self.assertNotIn('--axw-font', theme_options.head_values(custom, custom_font="x'; }")['style'])

    # ------------------------------------------------------------------ preferences and access

    def test_company_and_user_theme(self):
        Users = self.as_user()
        info = Users.axw_theme_info()
        self.assertEqual(info['prefs']['layout'], 'classic')
        self.assertTrue(info['can_customise'])
        self.assertFalse(info['is_admin'])
        self.assertEqual(info['version'], MAJOR)
        with self.assertRaises(AccessError):
            Users.axw_theme_save({'palette': 'pine'}, 'company')
        self.env['res.users'].with_user(self.admin).axw_theme_save({'palette': 'pine', 'layout': 'mega'}, 'company')
        self.assertEqual(json.loads(self.company.axw_theme_prefs)['palette'], 'pine')
        info = Users.axw_theme_save({'palette': 'coral', 'dark': True, 'bogus': 1})
        self.assertEqual(info['prefs']['palette'], 'coral')
        self.assertEqual(info['prefs']['layout'], 'mega', 'not chosen by the user: company value')
        self.assertEqual(sorted(info['own_keys']), ['dark', 'palette'])
        self.company.axw_theme_allow_user = False
        info = Users.axw_theme_info()
        self.assertEqual(info['prefs']['palette'], 'pine')
        self.assertTrue(info['prefs']['dark'])
        with self.assertRaises(UserError):
            Users.axw_theme_save({'palette': 'violet'})
        info = Users.axw_theme_save({'palette': 'violet', 'split_view': True, 'app_order': [4, 3]})
        self.assertTrue(info['prefs']['split_view'])
        self.assertEqual(info['prefs']['app_order'], [4, 3])
        self.assertEqual(info['prefs']['palette'], 'pine')
        self.company.axw_theme_allow_user = True
        Users.axw_theme_toggle_favorite(5)
        info = Users.axw_theme_reset()
        self.assertEqual(info['prefs']['favorites'], [5])
        self.assertEqual(info['prefs']['app_order'], [4, 3], 'the app order is kept')
        self.assertFalse(info['prefs']['dark'])

    def test_favorites_languages_categories(self):
        Users = self.as_user()
        self.assertEqual(Users.axw_theme_toggle_favorite(7), [7])
        self.assertEqual(Users.axw_theme_toggle_favorite(9), [7, 9])
        self.assertEqual(Users.axw_theme_toggle_favorite(7), [9])
        self.assertIn('en_US', [lang['code'] for lang in Users.axw_theme_languages()])
        with self.assertRaises(UserError):
            Users.axw_theme_set_language('xx_XX')
        categories = self.env['ir.ui.menu'].with_user(self.admin).axw_app_categories()
        settings = self.env.ref('base.menu_administration')
        self.assertIn(settings.id, categories)
        self.assertNotIn(settings.id, self.env['ir.ui.menu'].with_user(self.user).axw_app_categories())

    def test_bookmarks_notes_todos_are_private(self):
        Bookmark = self.env['axw.theme.bookmark'].with_user(self.user)
        first = Bookmark.axw_toggle('My contacts', '/odoo/contacts')
        self.assertTrue(first)
        second = Bookmark.axw_toggle('Sales', '/odoo/sales')
        self.env['axw.theme.bookmark'].with_user(self.other).axw_toggle('Other page', '/odoo/settings')
        self.assertEqual([b['name'] for b in Bookmark.axw_list()], ['My contacts', 'Sales'])
        Bookmark.axw_resequence([second, first])
        self.assertEqual([b['name'] for b in Bookmark.axw_list()], ['Sales', 'My contacts'])
        self.assertFalse(Bookmark.axw_toggle('My contacts', '/odoo/contacts'), 'second click removes it')
        for url in ('https://evil.example.com/', '//evil.example.com', 'javascript:alert(1)'):
            with self.assertRaises(ValidationError):
                Bookmark.axw_toggle('Bad', url)
        Note = self.env['axw.theme.note']
        Note.with_user(self.user).create({'content': 'Call the bank', 'color': 'blue'})
        secret = Note.with_user(self.other).create({'content': 'Secret note'})
        self.assertEqual([n['content'] for n in Note.with_user(self.user).axw_list()], ['Call the bank'])
        with self.assertRaises(AccessError):
            secret.with_user(self.user).write({'content': 'changed'})
        Todo = self.env['axw.theme.todo']
        Todo.with_user(self.user).create({'name': 'Send the offer'})
        Todo.with_user(self.other).create({'name': 'Secret task'})
        self.assertEqual([t['name'] for t in Todo.with_user(self.user).axw_list()], ['Send the offer'])

    def test_recently_viewed(self):
        Recent = self.env['axw.theme.recent'].with_user(self.user)
        self.assertTrue(Recent.axw_log('res.partner', self.partner.id))
        self.assertTrue(Recent.axw_log('res.partner', self.partner.id), 'a second visit updates the line')
        self.assertFalse(Recent.axw_log('res.partner', 0))
        self.assertFalse(Recent.axw_log('no.such.model', 1))
        self.assertFalse(Recent.axw_log('res.users', self.admin.id + 100000), 'missing record')
        rows = Recent.axw_list()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['name'], 'Workspace Partner')
        self.assertEqual(rows[0]['model_name'], self.env['ir.model']._get('res.partner').name)
        partners = self.env['res.partner'].create([{'name': 'Partner %s' % i} for i in range(35)])
        for partner in partners:
            Recent.axw_log('res.partner', partner.id)
        self.assertEqual(len(Recent.axw_list()), 30, 'only the last 30 records are kept')
        self.assertFalse(self.env['axw.theme.recent'].with_user(self.other).axw_list())
        Recent.axw_clear()
        self.assertFalse(Recent.axw_list())

    def test_quick_create(self):
        QuickCreate = self.env['axw.theme.quick.create']
        partner_model = self.env['ir.model']._get('res.partner')
        shared = QuickCreate.with_user(self.admin).create({'name': 'Contact', 'model_id': partner_model.id,
                                                           'icon': 'user'})
        own = QuickCreate.with_user(self.user).axw_add(partner_model.id, 'My contact', 'building')
        QuickCreate.with_user(self.other).axw_add(partner_model.id, 'Other contact')
        actions = QuickCreate.with_user(self.user).axw_list()
        self.assertEqual({a['name'] for a in actions}, {'Contact', 'My contact'})
        self.assertTrue(next(a for a in actions if a['name'] == 'Contact')['shared'])
        with self.assertRaises(AccessError):
            shared.with_user(self.user).write({'name': 'Hacked'})
        with self.assertRaises(AccessError):
            shared.with_user(self.user).unlink()
        QuickCreate.browse(own).with_user(self.user).write({'name': 'Renamed'})
        models = QuickCreate.with_user(self.user).axw_models('Contact')
        self.assertIn('res.partner', [m['model'] for m in models])
        self.assertFalse([m for m in QuickCreate.with_user(self.user).axw_models('') if m['model'].startswith('ir.')])
        users_model = self.env['ir.model']._get('res.users')
        with self.assertRaises(AccessError):
            QuickCreate.with_user(self.user).axw_add(users_model.id, 'Users')
        with self.assertRaises(UserError):
            QuickCreate.create({'name': 'Wizard', 'model_id': self.env['ir.model']._get('base.language.install').id})

    def test_column_orders(self):
        Order = self.env['axw.theme.column.order'].with_user(self.user)
        Order.axw_save('res.partner:12', ['email', 'name', 'bad-name', 'phone'])
        self.assertEqual(Order.axw_all(), {'res.partner:12': ['email', 'name', 'phone']})
        Order.axw_save('res.partner:12', ['name'])
        self.assertEqual(Order.axw_all(), {'res.partner:12': ['name']})
        self.assertFalse(self.env['axw.theme.column.order'].with_user(self.other).axw_all())
        with self.assertRaises(UserError):
            Order.axw_save('<script>', ['name'])
        Order.axw_save('res.partner:12', [])
        self.assertEqual(Order.axw_all(), {})
        self.assertIn('column_orders', self.as_user().axw_theme_info())

    def test_list_attachments(self):
        Attachment = self.env['ir.attachment']
        for name in ('a.png', 'b.pdf'):
            Attachment.create({'name': name, 'res_model': 'res.partner', 'res_id': self.partner.id,
                               'raw': PNG})
        empty = self.env['res.partner'].create({'name': 'No files'})
        counts = Attachment.with_user(self.user).axw_counts('res.partner', [self.partner.id, empty.id])
        self.assertEqual({int(k): v for k, v in counts.items()}, {self.partner.id: 2})
        files = Attachment.with_user(self.user).axw_files('res.partner', self.partner.id)
        self.assertEqual(sorted(f['name'] for f in files), ['a.png', 'b.pdf'])
        with self.assertRaises(UserError):
            Attachment.with_user(self.user).axw_counts('no.such.model', [1])
        # a record the user cannot read
        company = self.env['res.company'].create({'name': 'Hidden company'})
        hidden = self.env['res.partner'].create({'name': 'Hidden', 'company_id': company.id})
        with self.assertRaises(AccessError):
            Attachment.with_user(self.user).axw_files('res.partner', hidden.id)

    def test_settings(self):
        settings = self.env['res.config.settings'].create({
            'axw_theme_allow_user': False, 'axw_custom_font': 'Segoe UI',
            'axw_drawer_image': base64.b64encode(PNG).decode()})
        settings.execute()
        self.assertFalse(self.company.axw_theme_allow_user)
        self.assertEqual(self.company.axw_custom_font, 'Segoe UI')
        self.assertTrue(self.as_user().axw_theme_info()['has_drawer_image'])
        with self.assertRaises(ValidationError):
            self.company.axw_custom_font = "x'; background: url(y)"
        self.assertEqual(settings.action_axw_open_customizer()['tag'], 'axw_theme_customizer')

    # ------------------------------------------------------------------ pages

    def test_webclient_page(self):
        self.env['res.users'].with_user(self.admin).axw_theme_save(
            {'layout': 'sidebar', 'palette': 'pine', 'font': 'poppins', 'icon_style': 'thin'}, 'company')
        self.authenticate('axw_ws_tester', 'axw_ws_tester_pw')
        page = self.url_open('/web').text
        self.assertIn('o_axw_theme o_axw_layout_sidebar', page)
        self.assertIn('o_axw_icons_thin', page)
        self.assertIn('o_axw_font_poppins', page)
        self.assertIn('content="#14301f"', page, 'top bar colour of the palette as the theme colour')
        self.assertIn('axw_embed', page, 'the split view mode is detected in the page head')
        self.assertNotIn('assets_web_dark', page)
        self.env['res.users'].with_user(self.user).axw_theme_save({'dark': True})
        page = self.url_open('/web').text
        self.assertIn('o_axw_dark', page)
        if MAJOR >= 17:
            self.assertIn('assets_web_dark', page, 'the dark style sheets of Odoo are loaded')
