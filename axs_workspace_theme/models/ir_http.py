from odoo import models
from odoo.http import request


class IrHttp(models.AbstractModel):
    _inherit = 'ir.http'

    def session_info(self):
        info = super().session_info()
        user = self.env.user
        if user and user._is_internal():
            info['axw_theme'] = user.axw_theme_info()
        return info

    def color_scheme(self):
        # Odoo 19 and later choose the dark assets from this method
        scheme = super().color_scheme() if hasattr(super(), 'color_scheme') else 'light'
        if request and request.session.uid and self.env.user._is_internal() and self.env.user._axw_is_dark():
            return 'dark'
        return scheme
