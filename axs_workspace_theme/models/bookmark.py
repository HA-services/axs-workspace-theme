from odoo import _, api, fields, models
from odoo.exceptions import ValidationError


class AxwThemeBookmark(models.Model):
    _name = 'axw.theme.bookmark'
    _description = 'Workspace Bookmark'
    _order = 'sequence, id'

    name = fields.Char(required=True)
    url = fields.Char(required=True)
    sequence = fields.Integer(default=10)
    user_id = fields.Many2one('res.users', required=True, default=lambda self: self.env.user, index=True,
                              ondelete='cascade')

    @api.constrains('url')
    def _check_url(self):
        for bookmark in self:
            # only pages of this database: no external or protocol-relative links
            if not bookmark.url.startswith('/') or bookmark.url.startswith('//'):
                raise ValidationError(_('A bookmark must be a page of this database.'))

    @api.model
    def axw_toggle(self, name, url):
        """Smart bookmark: bookmark the page, or remove it when it is already bookmarked."""
        existing = self.search([('user_id', '=', self.env.uid), ('url', '=', url)], limit=1)
        if existing:
            existing.unlink()
            return False
        return self.create({'name': (name or url)[:120], 'url': url}).id

    @api.model
    def axw_list(self):
        return self.search([('user_id', '=', self.env.uid)]).read(['name', 'url'])

    @api.model
    def axw_resequence(self, ids):
        own = self.search([('user_id', '=', self.env.uid), ('id', 'in', [int(i) for i in ids])])
        order = {int(i): index for index, i in enumerate(ids)}
        for bookmark in own:
            bookmark.sequence = order[bookmark.id]
        return True
