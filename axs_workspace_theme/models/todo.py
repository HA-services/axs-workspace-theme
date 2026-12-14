from odoo import api, fields, models

NOTE_COLORS = [('yellow', 'Yellow'), ('blue', 'Blue'), ('green', 'Green'), ('pink', 'Pink'), ('grey', 'Grey')]


class AxwThemeTodo(models.Model):
    _name = 'axw.theme.todo'
    _description = 'Workspace To-do'
    _order = 'done, sequence, id desc'

    name = fields.Char(required=True)
    done = fields.Boolean()
    date_deadline = fields.Date('Due')
    sequence = fields.Integer(default=10)
    user_id = fields.Many2one('res.users', required=True, default=lambda self: self.env.user, index=True,
                              ondelete='cascade')

    @api.model
    def axw_list(self):
        return self.search([('user_id', '=', self.env.uid)], limit=100).read(['name', 'done', 'date_deadline'])


class AxwThemeNote(models.Model):
    _name = 'axw.theme.note'
    _description = 'Workspace Note'
    _order = 'pinned desc, write_date desc, id desc'

    content = fields.Text(required=True)
    color = fields.Selection(NOTE_COLORS, default='yellow', required=True)
    pinned = fields.Boolean()
    user_id = fields.Many2one('res.users', required=True, default=lambda self: self.env.user, index=True,
                              ondelete='cascade')

    @api.model
    def axw_list(self):
        return self.search([('user_id', '=', self.env.uid)], limit=100).read(
            ['content', 'color', 'pinned', 'write_date'])
