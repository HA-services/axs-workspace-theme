from odoo import fields, models


class ResConfigSettings(models.TransientModel):
    _inherit = 'res.config.settings'

    axw_theme_allow_user = fields.Boolean(related='company_id.axw_theme_allow_user', readonly=False)
    axw_custom_font = fields.Char(related='company_id.axw_custom_font', readonly=False)
    axw_drawer_image = fields.Image(related='company_id.axw_drawer_image', readonly=False)
    axw_sidebar_image = fields.Image(related='company_id.axw_sidebar_image', readonly=False)

    def action_axw_open_customizer(self):
        return {'type': 'ir.actions.client', 'tag': 'axw_theme_customizer', 'params': {'scope': 'company'}}
