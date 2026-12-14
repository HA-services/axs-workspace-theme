/** @odoo-module **/
import * as owl from "@odoo/owl";
import { registry } from "@web/core/registry";

const reactive = (value) => (owl.useState ? owl.useState(value) : owl.proxy(value));

export class AxwThemeSystray extends owl.Component {
    static template = "axs_workspace_theme.Systray";

    setup() {
        this.theme = this.env.services.axw_theme;
        this.state = reactive({
            layout: this.theme ? this.theme.prefs.layout : "classic",
            dark: Boolean(this.theme && this.theme.prefs.dark),
        });
        if (this.theme) {
            const stop = this.theme.onChange((prefs) => {
                this.state.layout = prefs.layout;
                this.state.dark = prefs.dark;
            });
            owl.onWillUnmount(stop);
        }
    }

    openDrawer() {
        this.theme.openDrawer();
    }

    openMega() {
        this.theme.openMega();
    }

    toggleDark() {
        this.theme.toggleDark();
    }

    openQuick() {
        this.theme.openQuick();
    }

    openCustomizer() {
        this.theme.openCustomizer();
    }
}

registry.category("systray").add("axw_theme", { Component: AxwThemeSystray }, { sequence: 1 });
