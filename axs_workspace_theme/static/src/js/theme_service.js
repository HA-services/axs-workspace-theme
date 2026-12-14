/** @odoo-module **/
import { registry } from "@web/core/registry";
import { session } from "@web/session";
import { ThemeController } from "./theme_core";
import { WorkspaceController } from "./workspace_bar";

export const axwThemeService = {
    dependencies: ["orm", "menu", "notification", "action", "dialog"],
    start(env, services) {
        if (!session.axw_theme) {
            return null;
        }
        const controller = new ThemeController(env, services);
        const mount = () => (document.body ? controller.mountSidebar() : setTimeout(mount, 50));
        mount();
        return controller;
    },
};

export const axwWorkspaceService = {
    dependencies: ["axw_theme", "orm", "notification", "action"],
    start(env, services) {
        if (!services.axw_theme) {
            return null;
        }
        const workspace = new WorkspaceController(env, services, services.axw_theme);
        const mount = () => (document.body ? workspace.render() : setTimeout(mount, 50));
        mount();
        return workspace;
    },
};

registry.category("services").add("axw_theme", axwThemeService);
registry.category("services").add("axw_workspace", axwWorkspaceService);

// opened from the settings: the theme editor, for the company theme
registry.category("actions").add("axw_theme_customizer", (env, action) => {
    const theme = env.services.axw_theme;
    if (theme) {
        theme.openCustomizer((action.params && action.params.scope) || "user");
    }
});
