import json

from odoo import _, api, fields, models
from odoo.exceptions import ValidationError

from . import theme_options


class ResCompany(models.Model):
    _inherit = 'res.company'

    axw_theme_prefs = fields.Text('Workspace Theme', help='Company theme, stored as JSON.')
    axw_theme_allow_user = fields.Boolean(
        'Users Can Customise the Theme', default=True,
        help='When unticked, every user sees the company theme. Dark mode, zoom, favourite apps, app order, '
             'split view and the other personal options stay personal.')
    axw_custom_font = fields.Char(
        'Custom Font', help='Name of a font installed on your users\' computers, used when the font "Custom font" '
                            'is chosen. Letters, digits, spaces and dashes only.')
    axw_drawer_image = fields.Image('App Menu Image', max_width=1920, max_height=1920)
    axw_sidebar_image = fields.Image('Sidebar Image', max_width=600, max_height=1600)

    @api.constrains('axw_custom_font')
    def _check_axw_custom_font(self):
        for company in self:
            if company.axw_custom_font and not theme_options.FONT_NAME.match(company.axw_custom_font):
                raise ValidationError(_('A font name may only contain letters, digits, spaces and dashes.'))

    def _axw_company_prefs(self):
        self.ensure_one()
        try:
            stored = json.loads(self.axw_theme_prefs or '{}')
        except ValueError:
            stored = {}
        prefs = dict(theme_options.DEFAULTS)
        prefs.update(theme_options.sanitize(stored))
        return prefs

    def _axw_image_url(self, field):
        self.ensure_one()
        if not self[field]:
            return None
        unique = fields.Datetime.to_string(self.write_date).replace(' ', '').replace(':', '').replace('-', '')
        return '/web/image/res.company/%s/%s?unique=%s' % (self.id, field, unique)
