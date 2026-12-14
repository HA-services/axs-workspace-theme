/** @odoo-module **/
/*
 * Form and kanban tools: recently viewed records, quick view of kanban cards, and the messages of the record shown
 * in a split view.
 */
import * as owl from "@odoo/owl";
import { patch } from "@web/core/utils/patch";
import { session } from "@web/session";
import { FormController } from "@web/views/form/form_controller";
import { KanbanController } from "@web/views/kanban/kanban_controller";
import { KanbanRecord } from "@web/views/kanban/kanban_record";
import { FormViewDialog } from "@web/views/view_dialogs/form_view_dialog";

const prefs = () => (session.axw_theme ? session.axw_theme.prefs : {});
const embedded = () => document.documentElement.classList.contains("o_axw_embed");

patch(FormController.prototype, "axs_workspace_theme.patch_1", {
    setup() {
        this._super(...arguments);
        const workspace = this.env.services.axw_workspace;
        if (!workspace || this.env.inDialog) {
            return;
        }
        const log = () => {
            const root = this.model.root;
            if (root && root.resId && !embedded()) {
                this.env.services.axw_theme?.logRecent(root.resModel, root.resId);
            }
        };
        owl.onMounted(() => {
            workspace.register("form", this);
            log();
            if (embedded()) {
                workspace.postToParent({ type: "axw:ready" });
            }
        });
        owl.onPatched(log);
        owl.onWillUnmount(() => workspace.unregister(this));
    },

    // Odoo 17 and later
    async saveButtonClicked() {
        const result = await this._super(...arguments);
        if (embedded()) {
            this.env.services.axw_workspace?.postToParent({ type: "axw:saved" });
        }
        return result;
    },
});

patch(KanbanController.prototype, "axs_workspace_theme.patch_2", {
    setup() {
        this._super(...arguments);
        const workspace = this.env.services.axw_workspace;
        if (workspace && !this.env.inDialog) {
            owl.onMounted(() => workspace.register("kanban", this));
            owl.onWillUnmount(() => workspace.unregister(this));
        }
    },
});

patch(KanbanRecord.prototype, "axs_workspace_theme.patch_3", {
    axwQuickViewEnabled() {
        const record = this.props.record;
        return Boolean(prefs().kanban_quick_view && record && record.resId && !this.env.inDialog
            && !record.model.useSampleModel);
    },

    axwQuickView(ev) {
        ev.stopPropagation();
        ev.preventDefault();
        const record = this.props.record;
        this.env.services.dialog.add(FormViewDialog, {
            resModel: record.resModel,
            resId: record.resId,
            title: record.data.display_name || "",
            onRecordSaved: async () => {
                await record.model.load();
            },
        });
    },
});
