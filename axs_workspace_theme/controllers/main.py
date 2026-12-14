from odoo import http
from odoo.http import request

from odoo.addons.web.controllers.home import Home


class AxwHome(Home):

    @http.route()
    def web_client(self, s_action=None, **kw):
        """The split view shows a record of this database in a frame of the same page: allow framing by the same
        origin only, for that request."""
        response = super().web_client(s_action=s_action, **kw)
        if 'axw_embed' in request.httprequest.args and getattr(response, 'headers', None) is not None \
                and response.headers.get('X-Frame-Options') == 'DENY':
            response.headers['X-Frame-Options'] = 'SAMEORIGIN'
        return response
