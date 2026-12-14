"""Workspace tools: recently viewed records, quick create actions, column layouts and list attachments."""
import json
import re

from odoo import _, api, fields, models, release
from odoo.exceptions import AccessError, UserError

RECENT_LIMIT = 30
FIELD_NAME = re.compile(r'^[a-z_][a-z0-9_]{0,62}$')
VIEW_KEY = re.compile(r'^[\w.]{1,64}:[\w.]{1,64}$')
QUICK_ICONS = [
    ('plus', 'Plus'), ('user', 'Contact'), ('building', 'Company'), ('shopping-cart', 'Order'),
    ('file-text', 'Document'), ('calendar', 'Event'), ('check-square', 'Task'), ('truck', 'Delivery'),
    ('money', 'Money'), ('cube', 'Product'), ('briefcase', 'Opportunity'), ('envelope', 'Message'),
]


def check_read(records):
    """Raise an AccessError when the current user cannot read the records."""
    if release.version_info[0] >= 18:
        records.check_access('read')
    else:
        records.check_access_rights('read')
        records.check_access_rule('read')


def can_create(env, model):
    if release.version_info[0] >= 18:
        return env[model].has_access('create')
    return env[model].check_access_rights('create', raise_exception=False)


class AxwThemeRecent(models.Model):
    _name = 'axw.theme.recent'
    _description = 'Recently Viewed Record'
    _order = 'visited desc, id desc'

    user_id = fields.Many2one('res.users', required=True, default=lambda self: self.env.user, index=True,
                              ondelete='cascade')
    res_model = fields.Char('Model', required=True)
    res_id = fields.Integer('Record ID', required=True)
    name = fields.Char()
    visited = fields.Datetime(default=fields.Datetime.now, required=True)

    @api.model
    def axw_log(self, res_model, res_id):
        """Remember that the current user opened this record."""
        if res_model not in self.env or not isinstance(res_id, int) or res_id <= 0:
            return False
        record = self.env[res_model].browse(res_id).exists()
        if not record:
            return False
        try:
            check_read(record)
        except AccessError:
            return False
        values = {'name': (record.display_name or '')[:200], 'visited': fields.Datetime.now()}
        existing = self.search([('user_id', '=', self.env.uid), ('res_model', '=', res_model),
                                ('res_id', '=', res_id)], limit=1)
        if existing:
            existing.write(values)
        else:
            self.create(dict(values, res_model=res_model, res_id=res_id))
            older = self.search([('user_id', '=', self.env.uid)], offset=RECENT_LIMIT)
            older.unlink()
        return True

    @api.model
    def axw_list(self):
        rows = self.search([('user_id', '=', self.env.uid)], limit=RECENT_LIMIT).read(
            ['res_model', 'res_id', 'name', 'visited'])
        names = {}
        for row in rows:
            model = row['res_model']
            if model not in names:
                names[model] = self.env['ir.model'].sudo()._get(model).name if model in self.env else model
            row['model_name'] = names[model]
        return [row for row in rows if row['res_model'] in self.env]

    @api.model
    def axw_clear(self):
        self.search([('user_id', '=', self.env.uid)]).unlink()
        return True


class AxwThemeQuickCreate(models.Model):
    _name = 'axw.theme.quick.create'
    _description = 'Quick Create Action'
    _order = 'sequence, id'

    name = fields.Char('Label', required=True, translate=True)
    model_id = fields.Many2one('ir.model', 'Document Type', required=True, ondelete='cascade',
                               domain=[('transient', '=', False)])
    res_model = fields.Char(related='model_id.model', string='Model Name')
    icon = fields.Selection(QUICK_ICONS, default='plus', required=True)
    sequence = fields.Integer(default=10)
    user_id = fields.Many2one('res.users', 'Owner', index=True, ondelete='cascade',
                              help='Leave empty to offer this action to every user of the company.')
    company_id = fields.Many2one('res.company', default=lambda self: self.env.company, required=True,
                                 ondelete='cascade')
    active = fields.Boolean(default=True)

    @api.constrains('model_id')
    def _check_model(self):
        for action in self:
            model = action.model_id.model
            if model not in self.env or self.env[model]._abstract or self.env[model]._transient:
                raise UserError(_('Choose a document type that stores records.'))

    @api.model
    def axw_list(self):
        actions = self.search(['|', ('user_id', '=', self.env.uid),
                               '&', ('user_id', '=', False), ('company_id', 'in', self.env.companies.ids)])
        return [{
            'id': action.id, 'name': action.name, 'res_model': action.res_model, 'icon': action.icon,
            'shared': not action.user_id,
        } for action in actions if action.res_model in self.env and can_create(self.env, action.res_model)]

    @api.model
    def axw_models(self, query=''):
        """Document types the user may create, for the quick create picker."""
        domain = [('transient', '=', False), ('model', 'not like', 'ir.%'), ('model', 'not like', 'base.%')]
        if query:
            domain += ['|', ('name', 'ilike', query), ('model', 'ilike', query)]
        result = []
        for model in self.env['ir.model'].sudo().search(domain, limit=80, order='name'):
            if model.model in self.env and not self.env[model.model]._abstract \
                    and can_create(self.env, model.model):
                result.append({'id': model.id, 'name': model.name, 'model': model.model})
            if len(result) >= 20:
                break
        return result

    @api.model
    def axw_add(self, model_id, name, icon='plus'):
        model = self.env['ir.model'].sudo().browse(int(model_id)).exists()
        if not model or model.model not in self.env or not can_create(self.env, model.model):
            raise AccessError(_('You cannot create documents of this type.'))
        icon = icon if icon in dict(QUICK_ICONS) else 'plus'
        last = self.search([('user_id', '=', self.env.uid)], order='sequence desc', limit=1)
        return self.create({'name': (name or model.name)[:60], 'model_id': model.id, 'icon': icon,
                            'user_id': self.env.uid, 'sequence': (last.sequence or 0) + 1}).id

    @api.model
    def axw_resequence(self, ids):
        own = self.search([('user_id', '=', self.env.uid), ('id', 'in', [int(i) for i in ids])])
        order = {int(i): index for index, i in enumerate(ids)}
        for action in own:
            action.sequence = order[action.id]
        return True


class AxwThemeColumnOrder(models.Model):
    _name = 'axw.theme.column.order'
    _description = 'Column Order of a List'

    user_id = fields.Many2one('res.users', required=True, default=lambda self: self.env.user, index=True,
                              ondelete='cascade')
    view_key = fields.Char(required=True, index=True)
    columns = fields.Text(required=True)

    @api.model
    def axw_all(self):
        orders = {}
        for row in self.search([('user_id', '=', self.env.uid)]):
            try:
                orders[row.view_key] = json.loads(row.columns)
            except ValueError:
                continue
        return orders

    @api.model
    def axw_save(self, view_key, columns):
        """Save the column order of a list for the current user; an empty order restores the default."""
        if not isinstance(view_key, str) or not VIEW_KEY.match(view_key):
            raise UserError(_('Invalid list.'))
        columns = [name for name in (columns or []) if isinstance(name, str) and FIELD_NAME.match(name)][:200]
        existing = self.search([('user_id', '=', self.env.uid), ('view_key', '=', view_key)])
        if not columns:
            existing.unlink()
        elif existing:
            existing[0].columns = json.dumps(columns)
            existing[1:].unlink()
        else:
            self.create({'view_key': view_key, 'columns': json.dumps(columns)})
        return True


class IrAttachment(models.Model):
    _inherit = 'ir.attachment'

    def _axw_records(self, res_model, res_ids):
        if res_model not in self.env:
            raise UserError(_('Unknown document type.'))
        records = self.env[res_model].browse([int(i) for i in res_ids][:500]).exists()
        check_read(records)
        return records

    @api.model
    def axw_counts(self, res_model, res_ids):
        """Number of attachments of each record, in one query."""
        records = self._axw_records(res_model, res_ids)
        if not records:
            return {}
        domain = [('res_model', '=', res_model), ('res_id', 'in', records.ids), ('res_field', '=', False)]
        attachments = self.sudo()
        if release.version_info[0] >= 17:
            groups = attachments._read_group(domain, ['res_id'], ['__count'])
            return {res_id: count for res_id, count in groups}
        groups = attachments.read_group(domain, ['res_id'], ['res_id'])
        return {group['res_id']: group['res_id_count'] for group in groups}

    @api.model
    def axw_files(self, res_model, res_id):
        """Attachments of one record, for the preview."""
        record = self._axw_records(res_model, [res_id])
        if not record:
            return []
        return self.sudo().search_read(
            [('res_model', '=', res_model), ('res_id', '=', record.id), ('res_field', '=', False)],
            ['name', 'mimetype', 'file_size', 'create_date'], order='id desc', limit=100)
