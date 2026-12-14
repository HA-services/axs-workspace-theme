/** @odoo-module **/
/*
 * List tools: search boxes above the columns, column drag and drop, attachments column, expand and collapse of
 * groups, split view. They apply to the main list of an action, not to lists inside forms.
 */
import * as owl from "@odoo/owl";
import { patch } from "@web/core/utils/patch";
import { session } from "@web/session";
import { _t } from "@web/core/l10n/translation";
import { Domain } from "@web/core/domain";
import { DomainSelectorDialog } from "@web/core/domain_selector_dialog/domain_selector_dialog";
import { ListRenderer } from "@web/views/list/list_renderer";
import { ListController } from "@web/views/list/list_controller";
import { h, icon } from "./theme_core";

const reactive = (value) => (owl.useState ? owl.useState(value) : owl.proxy(value));
const prefs = () => (session.axw_theme ? session.axw_theme.prefs : {});
const TEXT_TYPES = ["char", "text", "html", "many2one", "many2many", "one2many", "reference"];
const NUMBER_TYPES = ["integer", "float", "monetary"];
let datalistCounter = 0;

/**
 * Turn what the user typed in a column search box into a domain. Returns null when nothing can be searched.
 */
export function columnDomain(field, name, raw, choice = null) {
    const value = (raw || "").trim();
    if (choice !== null) {
        return [[name, "=", choice]];
    }
    if (!value) {
        return null;
    }
    if (TEXT_TYPES.includes(field.type)) {
        return [[name, "ilike", value]];
    }
    if (NUMBER_TYPES.includes(field.type) || ["date", "datetime"].includes(field.type)) {
        const isDate = field.type !== "integer" && !NUMBER_TYPES.includes(field.type);
        const parse = (text) => {
            text = text.trim();
            if (isDate) {
                return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
            }
            const number = Number(text.replace(",", "."));
            return text !== "" && Number.isFinite(number) ? number : null;
        };
        const range = value.split("..");
        if (range.length === 2) {
            const [from, to] = range.map(parse);
            if (from === null || to === null) {
                return null;
            }
            return isDate && field.type === "datetime"
                ? [[name, ">=", `${from} 00:00:00`], [name, "<=", `${to} 23:59:59`]]
                : [[name, ">=", from], [name, "<=", to]];
        }
        const match = value.match(/^(>=|<=|!=|>|<|=)?\s*(.+)$/);
        const operator = match[1] || "=";
        const parsed = parse(match[2]);
        if (parsed === null) {
            return null;
        }
        if (field.type === "datetime") {
            const start = `${parsed} 00:00:00`;
            const end = `${parsed} 23:59:59`;
            return {
                "=": [[name, ">=", start], [name, "<=", end]],
                "!=": ["|", [name, "<", start], [name, ">", end]],
                ">": [[name, ">", end]],
                ">=": [[name, ">=", start]],
                "<": [[name, "<", start]],
                "<=": [[name, "<=", end]],
            }[operator];
        }
        return [[name, operator, parsed]];
    }
    return null;
}

// ------------------------------------------------------------------ list controller

patch(ListController.prototype, "axs_workspace_theme.patch_1", {
    setup() {
        this._super(...arguments);
        const main = !this.env.inDialog;
        this.axwMain = main;
        this.axwSplit = reactive({ resId: null, title: "", src: null });
        if (main) {
            owl.useSubEnv({ axwMainList: true });
            const workspace = this.env.services.axw_workspace;
            if (workspace) {
                owl.onMounted(() => workspace.register("list", this));
                // grouping changes the tools of the workspace bar
                owl.onPatched(() => workspace.renderSoon());
                owl.onWillUnmount(() => workspace.unregister(this));
            }
        }
    },

    async openRecord(record) {
        if (this.axwSplitActive() && record.resId) {
            this.axwOpenSplit(record);
            return;
        }
        return this._super(...arguments);
    },

    axwSplitActive() {
        return Boolean(this.axwMain && prefs().split_view && window.innerWidth >= 992);
    },

    axwOpenSplit(record) {
        const workspace = this.env.services.axw_workspace;
        this.axwSplit.title = record.data.display_name || "";
        this.axwSplit.resId = record.resId;
        if (!this.axwSplit.src) {
            this.axwSplit.src = workspace.embedUrl(record.resModel, record.resId, this.env.config.actionId);
        } else {
            workspace.postToSplit({ type: "axw:open", model: record.resModel, id: record.resId });
        }
        workspace.split = this;
    },

    axwCloseSplit() {
        this.axwSplit.resId = null;
        this.axwSplit.src = null;
        const workspace = this.env.services.axw_workspace;
        if (workspace && workspace.split === this) {
            workspace.split = null;
        }
    },

    axwIsSplitRecord(record) {
        return this.axwSplit.resId && record.resId === this.axwSplit.resId;
    },

    axwOpenFull() {
        const resId = this.axwSplit.resId;
        this.axwCloseSplit();
        this.env.services.action.doAction({
            type: "ir.actions.act_window", res_model: this.props.resModel, res_id: resId,
            views: [[false, "form"]], target: "current",
        });
    },

    axwOpenNewTab() {
        window.open(this.env.services.axw_workspace.recordUrl(this.props.resModel, this.axwSplit.resId,
            this.env.config.actionId), "_blank", "noopener");
    },

    axwStartResize(ev) {
        this.env.services.axw_workspace?.startSplitResize(ev);
    },
});

// ------------------------------------------------------------------ list renderer

patch(ListRenderer.prototype, "axs_workspace_theme.patch_2", {
    setup() {
        this._super(...arguments);
        this.axwAttachments = reactive({ counts: {}, ids: "" });
        this.axwDrag = null;
        if (this.env.axwMainList) {
            const load = (props) => this.axwLoadAttachments(props);
            owl.onWillStart(() => load(this.props));
            owl.onWillUpdateProps((next) => load(next));
            owl.onPatched(() => load(this.props));
        }
    },

    // ------------------------------------------------------------ columns

    getActiveColumns() {
        let columns = this._super(...arguments);
        if (!this.env.axwMainList) {
            return columns;
        }
        const order = this.axwViewKey() && (session.axw_theme?.column_orders || {})[this.axwViewKey()];
        if (order && order.length) {
            const rank = (column) => {
                const index = column.type === "field" ? order.indexOf(column.name) : -1;
                return index === -1 ? order.length + columns.indexOf(column) : index;
            };
            columns = [...columns].sort((a, b) => rank(a) - rank(b));
        }
        if (prefs().list_attachments) {
            columns = [{
                id: "axw_attachments", type: "axw_attachments", name: "axw_attachments", label: "",
                attrs: { width: "40px" }, rawAttrs: { width: "40px" }, options: {}, hasLabel: false,
            }, ...columns];
        }
        return columns;
    },

    axwColumns() {
        return (this.state && this.state.columns) || this.columns || [];
    },

    axwViewKey() {
        const model = this.props.list.resModel;
        if (!model) {
            return null;
        }
        return `${model}:${this.env.config?.viewId || "default"}`;
    },

    axwTrailingCells() {
        const columns = this.axwColumns().length + (this.hasSelectors ? 1 : 0);
        return Array.from({ length: Math.max(0, this.nbCols - columns) }, (_, index) => index);
    },

    axwReorderEnabled() {
        return Boolean(this.env.axwMainList && prefs().column_reorder);
    },

    axwDragStart(ev, column) {
        if (!this.axwReorderEnabled() || ev.target.closest(".o_resize")) {
            ev.preventDefault();
            return;
        }
        this.axwDrag = column.name;
        ev.dataTransfer.effectAllowed = "move";
        ev.dataTransfer.setData("text/plain", column.name);
        ev.currentTarget.classList.add("o_axw_col_dragging");
    },

    axwDragOver(ev, column) {
        if (this.axwDrag && column.type === "field" && this.axwDrag !== column.name) {
            ev.preventDefault();
            ev.currentTarget.classList.add("o_axw_col_target");
        }
    },

    axwDragLeave(ev) {
        ev.currentTarget.classList.remove("o_axw_col_target");
    },

    axwDragEnd(ev) {
        ev.currentTarget.classList.remove("o_axw_col_dragging");
        this.axwDrag = null;
    },

    async axwDrop(ev, column) {
        ev.preventDefault();
        ev.currentTarget.classList.remove("o_axw_col_target");
        const source = this.axwDrag;
        this.axwDrag = null;
        if (!source || source === column.name) {
            return;
        }
        const names = this.allColumns.filter((col) => col.type === "field").map((col) => col.name);
        const current = this.axwColumns().filter((col) => col.type === "field").map((col) => col.name);
        const order = [...current, ...names.filter((name) => !current.includes(name))];
        order.splice(order.indexOf(source), 1);
        order.splice(order.indexOf(column.name) + (ev.offsetX > ev.currentTarget.offsetWidth / 2 ? 1 : 0), 0, source);
        await this.axwSaveOrder(order);
    },

    async axwSaveOrder(order) {
        const key = this.axwViewKey();
        const info = session.axw_theme;
        await this.env.services.orm.call("axw.theme.column.order", "axw_save", [key, order]);
        info.column_orders = Object.assign({}, info.column_orders, { [key]: order });
        if (!order.length) {
            delete info.column_orders[key];
        }
        this.axwRefreshColumns();
    },

    axwRefreshColumns() {
        if (this.state && this.state.columns) {
            this.state.columns = this.getActiveColumns(this.props.list);
        } else {
            // Odoo 18 and later compute the columns at each rendering
            this.columns = this.getActiveColumns(this.props.list);
            if (typeof this.render === "function") {
                this.render(true);
            } else {
                this.__owl__.render(true); // OWL 3 (Odoo 20)
            }
        }
    },

    axwResetOrder() {
        return this.axwSaveOrder([]);
    },

    axwHasCustomOrder() {
        const key = this.axwViewKey();
        return Boolean(key && (session.axw_theme?.column_orders || {})[key]);
    },

    // ------------------------------------------------------------ column search

    axwShowSearch() {
        return Boolean(this.env.axwMainList && this.env.searchModel && prefs().column_search
            && !this.props.list.model?.useSampleModel);
    },

    /**
     * Field searched by the box of a column: the column itself, or for a display name that cannot be searched
     * (Odoo 16 shows a translated name), the name of the record.
     */
    axwSearchField(column) {
        if (column.type !== "field") {
            return null;
        }
        const fields = this.props.list.fields;
        const searchable = (field) => field && field.searchable !== false && !(field.store === false && !field.searchable);
        if (searchable(fields[column.name])) {
            return column.name;
        }
        if (/display_name$/.test(column.name)) {
            // the display name of a record can be searched on every version, even when not shown as searchable
            return "display_name";
        }
        return null;
    },

    axwFieldOf(column) {
        const name = this.axwSearchField(column);
        return name && (this.props.list.fields[name] || { type: "char", string: column.label });
    },

    axwSearchKind(column) {
        const field = this.axwFieldOf(column);
        if (!field) {
            return null;
        }
        if (field.type === "boolean") {
            return "boolean";
        }
        if (field.type === "selection") {
            return "selection";
        }
        if (["many2one", "many2many"].includes(field.type)) {
            return "relation";
        }
        if (TEXT_TYPES.includes(field.type)) {
            return "text";
        }
        if (NUMBER_TYPES.includes(field.type)) {
            return "number";
        }
        if (["date", "datetime"].includes(field.type)) {
            return "date";
        }
        return null;
    },

    axwSelectionOptions(column) {
        return this.axwFieldOf(column).selection || [];
    },

    axwPlaceholder(column) {
        const kind = this.axwSearchKind(column);
        return {
            text: _t("Search"), relation: _t("Search"), number: _t("e.g. >100 or 10..20"),
            date: _t("e.g. 2026-01-31 or a..b"),
        }[kind] || "";
    },

    axwApplyFilter(column, domain, label) {
        const searchModel = this.env.searchModel;
        if (!domain || !searchModel) {
            return false;
        }
        searchModel.createNewFilters([{
            description: `${column.label || this.axwFieldOf(column).string}: ${label}`,
            domain: new Domain(domain).toString(),
        }]);
        return true;
    },

    axwOnSearchKeydown(ev, column) {
        if (ev.key !== "Enter") {
            return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        const input = ev.currentTarget;
        const field = this.axwFieldOf(column);
        let choice = null;
        if (field.type === "many2one" && input._axwOptions) {
            const exact = input._axwOptions.find((option) => option[1] === input.value.trim());
            choice = exact ? exact[0] : null;
        }
        const domain = columnDomain(field, this.axwSearchField(column), input.value, choice);
        if (!domain) {
            this.env.services.notification.add(_t("This value cannot be searched in this column."), { type: "warning" });
            return;
        }
        if (this.axwApplyFilter(column, domain, input.value.trim())) {
            input.value = "";
        }
    },

    axwOnSearchKeyup(ev, column) {
        if (ev.key === "Enter") {
            return;
        }
        if (this.axwFieldOf(column)?.type !== "many2one") {
            return;
        }
        const input = ev.currentTarget;
        clearTimeout(input._axwTimer);
        input._axwTimer = setTimeout(async () => {
            const field = this.axwFieldOf(column);
            const options = await this.env.services.orm.call(field.relation, "name_search", [], {
                name: input.value.trim(), limit: 8,
            });
            input._axwOptions = options;
            let list = document.getElementById(input.getAttribute("list"));
            if (!list) {
                list = h("datalist", { id: input.getAttribute("list") });
                document.body.append(list);
            }
            list.replaceChildren(...options.map(([, name]) => h("option", { value: name })));
        }, 250);
    },

    axwDatalistId(column) {
        if (!this._axwListIds) {
            this._axwListIds = {};
        }
        if (!this._axwListIds[column.name]) {
            this._axwListIds[column.name] = `o_axw_dl_${++datalistCounter}`;
        }
        return this._axwListIds[column.name];
    },

    axwOnSelectChange(ev, column) {
        const select = ev.currentTarget;
        if (select.value === "") {
            return;
        }
        const field = this.axwFieldOf(column);
        let value = select.value;
        const label = select.options[select.selectedIndex].text;
        if (field.type === "boolean") {
            value = value === "1";
        }
        this.axwApplyFilter(column, [[this.axwSearchField(column), "=", value]], label);
        select.value = "";
    },

    axwOpenCondition(column) {
        const field = this.axwFieldOf(column);
        const name = this.axwSearchField(column);
        const leaf = ["many2one", "many2many", "char", "text", "html"].includes(field.type)
            ? [name, "ilike", ""] : [name, "=", field.type === "boolean" ? true : false];
        const domain = new Domain([leaf]).toString();
        const onConfirm = (value) => {
            const result = typeof value === "string" ? value : new Domain(value).toString();
            this.env.searchModel.createNewFilters([{
                description: `${column.label || field.string}: ${_t("condition")}`, domain: result,
            }]);
        };
        const props = session.axw_theme.version <= 16
            ? { resModel: this.props.list.resModel, initialValue: domain, readonly: false, isDebugMode: Boolean(odoo.debug), onSelected: onConfirm }
            : { resModel: this.props.list.resModel, domain, onConfirm, isDebugMode: Boolean(odoo.debug), title: _t("Modify condition") };
        this.env.services.dialog.add(DomainSelectorDialog, props);
    },

    // ------------------------------------------------------------ attachments

    axwRecordIds(list) {
        const ids = [];
        const walk = (current) => {
            if (current.isGrouped) {
                for (const group of current.groups || []) {
                    if (!group.isFolded && group.list) {
                        walk(group.list);
                    }
                }
            } else {
                for (const record of current.records || []) {
                    if (record.resId) {
                        ids.push(record.resId);
                    }
                }
            }
        };
        walk(list);
        return ids;
    },

    async axwLoadAttachments(props) {
        if (!prefs().list_attachments || !props.list || !props.list.resModel) {
            return;
        }
        const ids = this.axwRecordIds(props.list);
        const key = `${props.list.resModel}:${ids.join(",")}`;
        if (!ids.length || key === this.axwAttachments.ids) {
            return;
        }
        this.axwAttachments.ids = key;
        try {
            const counts = await this.env.services.orm.call("ir.attachment", "axw_counts", [props.list.resModel, ids]);
            this.axwAttachments.counts = counts;
        } catch {
            this.axwAttachments.counts = {};
        }
    },

    axwAttachmentCount(record) {
        return this.axwAttachments.counts[record.resId] || 0;
    },

    axwOpenAttachments(ev, record) {
        ev.stopPropagation();
        this.env.services.axw_workspace?.openAttachments(record.resModel, record.resId, record.data.display_name);
    },
});

export { icon };
