import json

from odoo import _, api, fields, models, release
from odoo.exceptions import AccessError, UserError
from odoo.http import request

from . import theme_options


class ResUsers(models.Model):
    _inherit = 'res.users'

    axw_theme_prefs = fields.Text('Personal Theme', help='Personal theme preferences, stored as JSON.')

    @property
    def SELF_READABLE_FIELDS(self):
        return super().SELF_READABLE_FIELDS + ['axw_theme_prefs']

    @property
    def SELF_WRITEABLE_FIELDS(self):
        return super().SELF_WRITEABLE_FIELDS + ['axw_theme_prefs']

    def _axw_user_prefs(self):
        self.ensure_one()
        try:
            return theme_options.sanitize(json.loads(self.sudo().axw_theme_prefs or '{}'))
        except ValueError:
            return {}

    def _axw_theme_company(self):
        """The company whose theme applies: the current company for the logged-in user, else the main one."""
        self.ensure_one()
        return (self.env.company if self.env.user == self else self.company_id).sudo()

    def _axw_can_customise(self):
        self.ensure_one()
        return self._axw_theme_company().axw_theme_allow_user or self.has_group('base.group_system')

    def axw_theme_effective(self):
        """Company theme, completed by the user's personal choices."""
        self.ensure_one()
        company = self._axw_theme_company()
        prefs = company._axw_company_prefs()
        own = self._axw_user_prefs()
        if not self._axw_can_customise():
            own = {key: value for key, value in own.items() if key in theme_options.PERSONAL}
        prefs.update(own)
        return prefs

    def _axw_theme_head(self):
        self.ensure_one()
        company = self.env.company.sudo()
        return theme_options.head_values(
            self.axw_theme_effective(),
            drawer_image_url=company._axw_image_url('axw_drawer_image'),
            sidebar_image_url=company._axw_image_url('axw_sidebar_image'),
            custom_font=company.axw_custom_font)

    def _axw_is_dark(self):
        self.ensure_one()
        return bool(self.axw_theme_effective().get('dark'))

    @api.model
    def axw_theme_info(self):
        user = self.env.user
        company = self.env.company
        return {
            'prefs': user.axw_theme_effective(),
            'company_prefs': company.sudo()._axw_company_prefs(),
            'own_keys': sorted(user._axw_user_prefs()),
            'can_customise': user._axw_can_customise(),
            'is_admin': user.has_group('base.group_system'),
            'palettes': {name: [label, primary, navbar]
                         for name, (label, primary, navbar) in theme_options.PALETTES.items()},
            'drawers': {name: [label, css] for name, (label, css) in theme_options.DRAWERS.items()},
            'fonts': {name: label for name, (label, family) in theme_options.FONTS.items()},
            'choices': theme_options.CHOICES,
            'personal': theme_options.PERSONAL,
            'has_drawer_image': bool(company.sudo().axw_drawer_image),
            'drawer_image_url': company.sudo()._axw_image_url('axw_drawer_image'),
            'has_sidebar_image': bool(company.sudo().axw_sidebar_image),
            'sidebar_image_url': company.sudo()._axw_image_url('axw_sidebar_image'),
            'font_families': dict({name: family for name, (label, family) in theme_options.FONTS.items()},
                                  custom=company.sudo().axw_custom_font or None),
            'column_orders': self.env['axw.theme.column.order'].axw_all(),
            'version': release.version_info[0],
            'user_name': user.name,
            # Odoo 17 and later load other style sheets in dark mode: the page is reloaded
            'reload_on_dark': release.version_info[0] >= 17,
            # Odoo 20 draws icons with Material Symbols instead of Font Awesome
            'icon_mode': 'oi' if release.version_info[0] >= 20 else 'fa',
        }

    @api.model
    def axw_theme_save(self, values, scope='user'):
        """Save theme values for the user, or for the company (administrators)."""
        values = theme_options.sanitize(values)
        user = self.env.user
        if scope == 'company':
            if not user.has_group('base.group_system'):
                raise AccessError(_('Only administrators can change the company theme.'))
            company = self.env.company.sudo()
            prefs = company._axw_company_prefs()
            prefs.update({k: v for k, v in values.items() if k not in ('favorites', 'app_order', 'split_width')})
            company.axw_theme_prefs = json.dumps(prefs)
        else:
            personal_only = not user._axw_can_customise()
            if personal_only:
                values = {k: v for k, v in values.items() if k in theme_options.PERSONAL}
                if not values:
                    raise UserError(_('Your company does not allow personal themes.'))
            own = user._axw_user_prefs()
            own.update(values)
            user.sudo().axw_theme_prefs = json.dumps(own)
        return self.axw_theme_info()

    @api.model
    def axw_theme_reset(self):
        """Back to the company theme; personal choices such as favourites are kept."""
        user = self.env.user
        own = user._axw_user_prefs()
        kept = {key: own[key] for key in ('favorites', 'app_order', 'sidebar_pinned', 'split_width') if key in own}
        user.sudo().axw_theme_prefs = json.dumps(kept)
        return self.axw_theme_info()

    @api.model
    def axw_theme_toggle_favorite(self, menu_id):
        menu_id = int(menu_id)
        favorites = list(self.env.user.axw_theme_effective().get('favorites', []))
        if menu_id in favorites:
            favorites.remove(menu_id)
        else:
            favorites.append(menu_id)
        self.axw_theme_save({'favorites': favorites})
        return favorites

    @api.model
    def axw_theme_languages(self):
        return [{'code': code, 'name': name} for code, name in self.env['res.lang'].get_installed()]

    @api.model
    def axw_theme_set_language(self, code):
        if code not in dict(self.env['res.lang'].get_installed()):
            raise UserError(_('This language is not installed.'))
        self.env.user.sudo().lang = code
        # the page is reloaded next: its direction (right to left) and translations follow the session language
        if request and request.session.uid == self.env.uid:
            request.session.context = dict(request.session.context, lang=code)
        return True
