from odoo import api, models


class IrUiMenu(models.Model):
    _inherit = 'ir.ui.menu'

    @api.model
    def axw_app_categories(self):
        """Category of each app (root menu), from the module that defines it."""
        visible = self._visible_menu_ids()
        apps = self.search([('parent_id', '=', False)]).filtered(lambda menu: menu.id in visible)
        data = self.env['ir.model.data'].sudo().search_read(
            [('model', '=', 'ir.ui.menu'), ('res_id', 'in', apps.ids)], ['res_id', 'module'])
        modules = {row['module'] for row in data}
        categories = {}
        for module in self.env['ir.module.module'].sudo().search([('name', 'in', list(modules))]):
            category = module.category_id
            while category.parent_id:
                category = category.parent_id
            categories[module.name] = category.name or 'Other'
        return {row['res_id']: categories.get(row['module'], 'Other') for row in data}
