/** @odoo-module **/
/*
 * AXSync Workspace Theme: app menu, sidebar, mega menu, panels and the theme editor.
 *
 * The overlays are built with plain DOM elements appended to <body>, outside the Odoo component tree, so that they
 * behave the same on every supported Odoo version. Every text coming from the database is set with textContent.
 */
import { session } from "@web/session";
import { _t } from "@web/core/l10n/translation";
import { FormViewDialog } from "@web/views/view_dialogs/form_view_dialog";

// ------------------------------------------------------------------ small DOM helpers

export function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
        if (value === undefined || value === null || value === false) {
            continue;
        }
        if (key.startsWith("on") && typeof value === "function") {
            el.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (key === "class") {
            el.className = value;
        } else if (key === "style" && typeof value === "object") {
            Object.assign(el.style, value);
        } else if (key === "text") {
            el.textContent = value;
        } else {
            el.setAttribute(key, value === true ? "" : value);
        }
    }
    for (const child of children.flat()) {
        if (child === null || child === undefined || child === false) {
            continue;
        }
        el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return el;
}

// Odoo 20 replaced Font Awesome with Material Symbols: the build fills this map for that version
const MATERIAL = {"fa-angle-double-left": ["keyboard_double_arrow_left", false], "fa-angle-double-right": ["keyboard_double_arrow_right", false], "fa-arrows-alt": ["open_with", false], "fa-bars": ["menu", false], "fa-bookmark": ["bookmark", true], "fa-bookmark-o": ["bookmark", false], "fa-briefcase": ["work", false], "fa-bug": ["bug_report", false], "fa-building": ["business", false], "fa-calendar": ["calendar_today", true], "fa-check": ["check", false], "fa-check-square": ["check_box", true], "fa-check-square-o": ["check_box", false], "fa-columns": ["view_column", false], "fa-compress": ["close_fullscreen", false], "fa-cube": ["deployed_code", false], "fa-download": ["download", false], "fa-envelope": ["mail", true], "fa-expand": ["expand_content", false], "fa-external-link": ["open_in_new", false], "fa-eyedropper": ["colorize", false], "fa-file-o": ["description", false], "fa-file-pdf-o": ["picture_as_pdf", false], "fa-file-text": ["article", true], "fa-history": ["history", false], "fa-money": ["payments", false], "fa-moon-o": ["dark_mode", false], "fa-paint-brush": ["brush", false], "fa-paperclip": ["attach_file", false], "fa-picture-o": ["image", false], "fa-plus": ["add", false], "fa-plus-circle": ["add_circle", true], "fa-refresh": ["refresh", false], "fa-search": ["search", false], "fa-search-minus": ["zoom_out", false], "fa-search-plus": ["zoom_in", false], "fa-shopping-cart": ["shopping_cart", false], "fa-star": ["star", true], "fa-star-o": ["star", false], "fa-sticky-note-o": ["sticky_note_2", false], "fa-sun-o": ["light_mode", false], "fa-th": ["grid_view", false], "fa-thumb-tack": ["push_pin", false], "fa-times": ["close", false], "fa-trash-o": ["delete", false], "fa-truck": ["local_shipping", false], "fa-undo": ["undo", false], "fa-user": ["person", true]};

export const icon = (name, extra = "") => {
    if (session.axw_theme && session.axw_theme.icon_mode === "oi") {
        const [base, ...rest] = name.split(" ");
        const [material, filled] = MATERIAL[base] || ["circle", false];
        return h("i", {
            class: `oi ${filled ? "oi-filled" : ""} ${rest.filter((c) => c !== "fa-2x").join(" ")} ${rest.includes("fa-2x") ? "oi-2x" : ""} ${extra}`,
            "data-icon": material, "aria-hidden": "true",
        });
    }
    return h("i", { class: `fa ${name} ${extra}`, "aria-hidden": "true" });
};

/**
 * Drag and drop sorting of the children of a container. onDrop receives the keys in their new order.
 */
export function makeSortable(container, selector, keyOf, onDrop) {
    let dragged = null;
    for (const item of container.querySelectorAll(selector)) {
        item.setAttribute("draggable", "true");
        item.addEventListener("dragstart", (ev) => {
            dragged = item;
            item.classList.add("o_axw_dragging");
            ev.dataTransfer.effectAllowed = "move";
            ev.dataTransfer.setData("text/plain", "axw");
        });
        item.addEventListener("dragend", () => {
            item.classList.remove("o_axw_dragging");
            dragged = null;
        });
        item.addEventListener("dragover", (ev) => {
            if (!dragged || dragged === item || dragged.parentNode !== item.parentNode) {
                return;
            }
            ev.preventDefault();
            const box = item.getBoundingClientRect();
            const horizontal = box.width > box.height * 1.5 ? false : true;
            const after = horizontal ? ev.clientX > box.left + box.width / 2 : ev.clientY > box.top + box.height / 2;
            const rtl = document.documentElement.dir === "rtl" || document.body.classList.contains("o_rtl");
            item.parentNode.insertBefore(dragged, (after !== (horizontal && rtl)) ? item.nextSibling : item);
        });
        item.addEventListener("drop", (ev) => {
            ev.preventDefault();
            onDrop([...container.querySelectorAll(selector)].map(keyOf));
        });
    }
}

// ------------------------------------------------------------------ theme values (mirrors theme_options.py)

function contrast(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? "#1f2328" : "#ffffff";
}

export function headValues(info, prefs) {
    const palette = info.palettes[prefs.palette];
    const primary = prefs.palette === "custom" ? prefs.primary_color : palette[1];
    const navbar = prefs.palette === "custom" ? prefs.navbar_color : palette[2];
    let drawer;
    if (prefs.drawer === "custom") {
        drawer = prefs.drawer_color;
    } else if (prefs.drawer === "image" && info.drawer_image_url) {
        drawer = `center / cover no-repeat url('${info.drawer_image_url}')`;
    } else {
        drawer = (info.drawers[prefs.drawer] || info.drawers.tide)[1];
    }
    let sidebarBg = prefs.sidebar_bg;
    if (sidebarBg === "image" && !info.sidebar_image_url) {
        sidebarBg = "default";
    }
    const sidebar = { default: "#111827", navbar, color: prefs.sidebar_color, image: "#111827" }[sidebarBg];
    const classes = [
        "o_axw_theme", `o_axw_layout_${prefs.layout}`, `o_axw_icons_${prefs.icon_style}`,
        `o_axw_btn_${prefs.button_style}`, `o_axw_font_${prefs.font}`, `o_axw_fs_${prefs.font_size}`,
        `o_axw_chatter_${prefs.chatter}`, `o_axw_sidebar_${sidebarBg}`,
    ];
    if (prefs.dark) {
        classes.push("o_axw_dark");
    }
    if (prefs.sidebar_pinned && prefs.layout === "sidebar") {
        classes.push("o_axw_pinned");
    }
    if (contrast(navbar) === "#ffffff") {
        classes.push("o_axw_navbar_dark");
    }
    if (contrast(sidebar) !== "#ffffff") {
        classes.push("o_axw_sidebar_light");
    }
    if (prefs.drawer === "cloud" || (prefs.drawer === "custom" && contrast(prefs.drawer_color) !== "#ffffff")) {
        classes.push("o_axw_drawer_light");
    }
    if (prefs.floating_bar) {
        classes.push("o_axw_has_bar");
    }
    if (document.documentElement.classList.contains("o_axw_embed")) {
        classes.push("o_axw_embed");
    }
    const vars = {
        "--axw-primary": primary,
        "--axw-on-primary": contrast(primary),
        "--axw-navbar": navbar,
        "--axw-on-navbar": contrast(navbar),
        "--axw-sidebar": sidebar,
        "--axw-on-sidebar": contrast(sidebar),
        "--axw-drawer-bg": drawer,
        "--axw-zoom": String(parseInt(prefs.zoom, 10) / 100),
        "--axw-split-width": `${prefs.split_width}px`,
    };
    const family = info.font_families[prefs.font];
    if (family) {
        vars["--axw-font"] = `'${family}'`;
    }
    if (sidebarBg === "image") {
        vars["--axw-sidebar-image"] = `url('${info.sidebar_image_url}')`;
    }
    return { classes, vars };
}

export function applyPrefs(info, prefs) {
    const root = document.documentElement;
    for (const cls of [...root.classList]) {
        if (cls.startsWith("o_axw_")) {
            root.classList.remove(cls);
        }
    }
    const { classes, vars } = headValues(info, prefs);
    root.classList.add(...classes);
    for (const name of ["--axw-font", "--axw-sidebar-image"]) {
        root.style.removeProperty(name);
    }
    for (const [name, value] of Object.entries(vars)) {
        root.style.setProperty(name, value);
    }
}

function timeAgo(value) {
    const date = new Date(value.replace(" ", "T") + "Z");
    const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
    if (minutes < 1) {
        return _t("just now");
    }
    if (minutes < 60) {
        return _t("%s min ago").replace("%s", minutes);
    }
    if (minutes < 60 * 24) {
        return _t("%s h ago").replace("%s", Math.round(minutes / 60));
    }
    return date.toLocaleDateString();
}

// ------------------------------------------------------------------ the controller

export class ThemeController {
    constructor(env, services) {
        this.env = env;
        this.orm = services.orm;
        this.menu = services.menu;
        this.notification = services.notification;
        this.action = services.action;
        this.dialog = services.dialog;
        this.info = session.axw_theme;
        this.panel = null;
        this.drawer = null;
        this.mega = null;
        this.sidebar = null;
        this.categories = null;
        this.listeners = new Set();
        this._onKeydown = this._onKeydown.bind(this);
    }

    get prefs() {
        return this.info.prefs;
    }

    get version() {
        return this.info.version;
    }

    onChange(callback) {
        this.listeners.add(callback);
        return () => this.listeners.delete(callback);
    }

    async save(values, scope = "user") {
        const darkBefore = this.prefs.dark;
        this.info = Object.assign(this.info, await this.orm.call("res.users", "axw_theme_save", [values, scope]));
        session.axw_theme = this.info;
        applyPrefs(this.info, this.info.prefs);
        for (const callback of this.listeners) {
            callback(this.info.prefs);
        }
        if (darkBefore !== this.info.prefs.dark && this.info.reload_on_dark) {
            this._setDarkCookie(this.info.prefs.dark);
            window.location.reload();
        }
        return this.info;
    }

    _setDarkCookie(dark) {
        document.cookie = `color_scheme=${dark ? "dark" : "light"}; path=/; max-age=31536000; SameSite=Lax`;
    }

    toggleDark() {
        return this.save({ dark: !this.prefs.dark });
    }

    // ---------------------------------------------------------------- overlays

    closePanel() {
        if (this.panel) {
            this.panel.remove();
            this.panel = null;
            this._unlisten();
        }
    }

    _unlisten() {
        if (!this.panel && !this.drawer && !this.mega) {
            document.removeEventListener("keydown", this._onKeydown, true);
        }
    }

    _openPanel(title, body, { wide = false, footer = null, onClose = null, className = "" } = {}) {
        this.closeAll();
        const close = () => {
            if (onClose) {
                onClose();
            }
            this.closePanel();
        };
        const panel = h("div", { class: "o_axw_overlay", onClick: (ev) => ev.target === panel && close() },
            h("aside", { class: `o_axw_panel ${wide ? "o_axw_panel_wide" : ""} ${className}`, role: "dialog", "aria-label": title },
                h("header", { class: "o_axw_panel_header" },
                    h("h5", { class: "m-0", text: title }),
                    h("button", { class: "btn btn-link o_axw_close", title: _t("Close"), onClick: close },
                        icon("fa-times"))),
                h("div", { class: "o_axw_panel_body" }, body),
                footer ? h("footer", { class: "o_axw_panel_footer" }, footer) : null));
        panel._axwClose = close;
        document.body.append(panel);
        this.panel = panel;
        document.addEventListener("keydown", this._onKeydown, true);
        return panel;
    }

    closeAll() {
        this.closePanel();
        this.closeDrawer();
        this.closeMega();
    }

    _onKeydown(ev) {
        if (ev.key === "Escape") {
            if (this.drawer) {
                this.closeDrawer();
            } else if (this.mega) {
                this.closeMega();
            } else if (this.panel) {
                this.panel._axwClose();
            }
            ev.stopPropagation();
        }
    }

    // ---------------------------------------------------------------- apps

    appIcon(app, size = "") {
        const box = h("span", { class: `o_axw_app_icon ${size}` });
        const data = app.webIconData;
        if (data) {
            const src = data.startsWith("data:image") || data.startsWith("/") ? data
                : (data.startsWith("P") ? "data:image/svg+xml;base64," : "data:image/png;base64,") + data.replace(/\s/g, "");
            box.append(h("img", { src, alt: "" }));
        } else if (app.webIcon && typeof app.webIcon === "object" && app.webIcon.iconClass) {
            box.style.background = app.webIcon.backgroundColor || "";
            box.append(h("i", { class: `fa ${app.webIcon.iconClass}`, style: { color: app.webIcon.color || "" } }));
        } else {
            box.classList.add("o_axw_app_icon_letter");
            box.textContent = (app.name || "?").slice(0, 1).toUpperCase();
        }
        return box;
    }

    apps() {
        const apps = [...this.menu.getApps()];
        const order = this.prefs.app_order || [];
        const rank = (app) => {
            const index = order.indexOf(app.id);
            return index === -1 ? order.length + apps.indexOf(app) : index;
        };
        return apps.sort((a, b) => rank(a) - rank(b));
    }

    async saveAppOrder(ids) {
        const known = this.apps().map((app) => app.id).filter((id) => !ids.includes(id));
        await this.save({ app_order: [...ids, ...known] });
        if (this.sidebar) {
            this.renderSidebar();
        }
    }

    selectMenu(menu) {
        this.closeAll();
        return this.menu.selectMenu(menu);
    }

    // ---------------------------------------------------------------- app menu (drawer)

    closeDrawer() {
        if (this.drawer) {
            this.drawer.remove();
            this.drawer = null;
            this._unlisten();
        }
    }

    async openDrawer() {
        if (this.drawer) {
            return this.closeDrawer();
        }
        this.closePanel();
        this.closeMega();
        if (this.prefs.drawer_group && !this.categories) {
            this.categories = await this.orm.call("ir.ui.menu", "axw_app_categories", []);
        }
        const search = h("input", {
            type: "search", class: "form-control o_axw_drawer_search", placeholder: _t("Search apps and menus..."),
            "aria-label": _t("Search apps and menus"),
        });
        const content = h("div", { class: "o_axw_drawer_content" });
        const drawer = h("div", { class: "o_axw_drawer", role: "dialog", "aria-label": _t("Apps") },
            h("div", { class: "o_axw_drawer_inner" },
                h("div", { class: "o_axw_drawer_top" },
                    h("div", { class: "o_axw_drawer_search_wrap" }, icon("fa-search"), search),
                    h("label", { class: "o_axw_drawer_group_toggle" },
                        h("input", {
                            type: "checkbox", checked: this.prefs.drawer_group,
                            onChange: async (ev) => {
                                await this.save({ drawer_group: ev.target.checked });
                                if (ev.target.checked && !this.categories) {
                                    this.categories = await this.orm.call("ir.ui.menu", "axw_app_categories", []);
                                }
                                render();
                            },
                        }),
                        h("span", { text: _t("By category") })),
                    h("button", { class: "btn o_axw_drawer_close", title: _t("Close"), onClick: () => this.closeDrawer() },
                        icon("fa-times"))),
                content));
        const render = () => {
            content.replaceChildren(...this._drawerContent(search.value.trim().toLowerCase()));
            const grid = content.querySelector(".o_axw_drawer_grid_all");
            if (grid) {
                makeSortable(grid, ".o_axw_drawer_tile", (el) => Number(el.dataset.menuId), (ids) => this.saveAppOrder(ids));
            }
        };
        this._renderDrawer = render;
        search.addEventListener("input", render);
        search.addEventListener("keydown", (ev) => {
            const items = [...content.querySelectorAll(".o_axw_drawer_item")];
            if (ev.key === "Enter" && items.length) {
                ev.preventDefault();
                items[0].click();
            } else if (ev.key === "ArrowDown" && items.length) {
                ev.preventDefault();
                items[0].focus();
            }
        });
        content.addEventListener("keydown", (ev) => {
            const items = [...content.querySelectorAll(".o_axw_drawer_item")];
            const index = items.indexOf(document.activeElement);
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
            if (step && index >= 0) {
                ev.preventDefault();
                const next = items[index + step];
                (next || (step < 0 ? search : items[index])).focus();
            }
        });
        render();
        document.body.append(drawer);
        this.drawer = drawer;
        document.addEventListener("keydown", this._onKeydown, true);
        search.focus();
    }

    _appTile(app) {
        const favorite = this.prefs.favorites.includes(app.id);
        const star = h("button", {
            class: `o_axw_star ${favorite ? "o_axw_starred" : ""}`,
            title: favorite ? _t("Remove from favourites") : _t("Add to favourites"),
            onClick: async (ev) => {
                ev.stopPropagation();
                const favorites = await this.orm.call("res.users", "axw_theme_toggle_favorite", [app.id]);
                this.info.prefs.favorites = favorites;
                this._renderDrawer?.();
                if (this.sidebar) {
                    this.renderSidebar();
                }
            },
        }, icon(favorite ? "fa-star" : "fa-star-o"));
        return h("div", { class: "o_axw_drawer_tile", "data-menu-id": app.id },
            h("a", {
                href: `#menu_id=${app.id}`, class: "o_axw_drawer_item o_axw_drawer_app", "data-menu-id": app.id,
                draggable: "false",
                onClick: (ev) => {
                    ev.preventDefault();
                    this.selectMenu(app);
                },
            }, this.appIcon(app, "o_axw_app_icon_lg"), h("span", { class: "o_axw_app_name", text: app.name })),
            star);
    }

    _drawerContent(query) {
        const apps = this.apps();
        const nodes = [];
        if (!query) {
            const favorites = this.prefs.favorites.map((id) => apps.find((a) => a.id === id)).filter(Boolean);
            if (favorites.length) {
                nodes.push(h("h6", { class: "o_axw_drawer_title", text: _t("Favourites") }),
                    h("div", { class: "o_axw_drawer_grid" }, favorites.map((app) => this._appTile(app))));
            }
            if (this.prefs.drawer_group && this.categories) {
                const groups = {};
                for (const app of apps) {
                    const name = this.categories[app.id] || _t("Other");
                    (groups[name] = groups[name] || []).push(app);
                }
                for (const name of Object.keys(groups).sort()) {
                    nodes.push(h("h6", { class: "o_axw_drawer_title", text: name }),
                        h("div", { class: "o_axw_drawer_grid" }, groups[name].map((app) => this._appTile(app))));
                }
            } else {
                nodes.push(h("h6", { class: "o_axw_drawer_title" }, _t("All apps"),
                    h("small", { class: "o_axw_hint", text: _t("Drag the icons to reorder them") })));
                nodes.push(h("div", { class: "o_axw_drawer_grid o_axw_drawer_grid_all" }, apps.map((app) => this._appTile(app))));
            }
            return nodes;
        }
        const matchingApps = apps.filter((app) => app.name.toLowerCase().includes(query));
        if (matchingApps.length) {
            nodes.push(h("h6", { class: "o_axw_drawer_title", text: _t("Apps") }),
                h("div", { class: "o_axw_drawer_grid" }, matchingApps.map((app) => this._appTile(app))));
        }
        const results = this.menuSearch(query);
        if (results.length) {
            nodes.push(h("h6", { class: "o_axw_drawer_title", text: _t("Menus") }),
                h("div", { class: "o_axw_drawer_menus" }, results.map(({ menu, path, app }) => h("a", {
                    href: `#menu_id=${menu.id}`, class: "o_axw_drawer_item o_axw_drawer_menu",
                    onClick: (ev) => {
                        ev.preventDefault();
                        this.selectMenu(menu);
                    },
                }, this.appIcon(app, "o_axw_app_icon_sm"), h("span", { class: "o_axw_menu_path", text: path })))));
        }
        if (!nodes.length) {
            nodes.push(h("div", { class: "o_axw_empty" }, icon("fa-search fa-2x"),
                h("p", { text: _t("No app or menu matches your search.") })));
        }
        return nodes;
    }

    menuSearch(query) {
        const results = [];
        const walk = (menu, names, app) => {
            for (const childId of menu.children || []) {
                const child = this.menu.getMenu(childId);
                if (!child) {
                    continue;
                }
                const path = [...names, child.name];
                if (child.actionID && path.join(" ").toLowerCase().includes(query)) {
                    results.push({ menu: child, path: path.join(" / "), app });
                }
                walk(child, path, app);
            }
        };
        for (const app of this.apps()) {
            walk(app, [app.name], app);
        }
        return results.slice(0, 40);
    }

    // ---------------------------------------------------------------- centered mega menu

    closeMega() {
        if (this.mega) {
            this.mega.remove();
            this.mega = null;
            this._unlisten();
        }
    }

    openMega() {
        if (this.mega) {
            return this.closeMega();
        }
        this.closePanel();
        this.closeDrawer();
        const current = this.menu.getCurrentApp && this.menu.getCurrentApp();
        let selected = current || this.apps()[0];
        const columns = h("div", { class: "o_axw_mega_columns" });
        const strip = h("div", { class: "o_axw_mega_apps", role: "tablist" });
        const filter = h("input", {
            type: "search", class: "form-control form-control-sm o_axw_mega_filter",
            placeholder: _t("Filter menus..."), "aria-label": _t("Filter menus"),
        });
        const item = (menu, depth = 0) => h("a", {
            href: `#menu_id=${menu.id}`, class: `o_axw_mega_item ${depth ? "o_axw_mega_sub" : ""}`,
            onClick: (ev) => {
                ev.preventDefault();
                this.selectMenu(menu);
            },
        }, menu.name);
        const renderColumns = () => {
            const query = filter.value.trim().toLowerCase();
            const tree = this.menu.getMenuAsTree(selected.id);
            const blocks = [];
            const direct = [];
            for (const section of tree.childrenTree || []) {
                if (!(section.childrenTree || []).length) {
                    if (section.actionID && (!query || section.name.toLowerCase().includes(query))) {
                        direct.push(item(section));
                    }
                    continue;
                }
                const links = [];
                const walk = (node, depth) => {
                    for (const child of node.childrenTree || []) {
                        const path = `${section.name} ${child.name}`.toLowerCase();
                        if (child.actionID && (!query || path.includes(query))) {
                            links.push(item(child, depth));
                        }
                        walk(child, depth + 1);
                    }
                };
                walk(section, 0);
                if (links.length) {
                    blocks.push(h("div", { class: "o_axw_mega_column" },
                        h("h6", { class: "o_axw_mega_title", text: section.name }), links));
                }
            }
            if (direct.length) {
                blocks.unshift(h("div", { class: "o_axw_mega_column" },
                    h("h6", { class: "o_axw_mega_title", text: selected.name }), direct));
            }
            columns.replaceChildren(...(blocks.length ? blocks : [h("div", { class: "o_axw_empty" },
                h("p", { text: _t("No menu matches your filter.") }))]));
            for (const el of strip.children) {
                el.classList.toggle("active", Number(el.dataset.menuId) === selected.id);
            }
        };
        strip.append(...this.apps().map((app) => h("button", {
            class: "o_axw_mega_app", type: "button", "data-menu-id": app.id, title: app.name, role: "tab",
            onClick: () => {
                selected = app;
                renderColumns();
            },
            onDblclick: () => this.selectMenu(app),
        }, this.appIcon(app, "o_axw_app_icon_sm"), h("span", { text: app.name }))));
        filter.addEventListener("input", renderColumns);
        const mega = h("div", { class: "o_axw_mega_overlay", onClick: (ev) => ev.target === mega && this.closeMega() },
            h("div", { class: "o_axw_mega", role: "dialog", "aria-label": _t("Menu") },
                strip,
                h("div", { class: "o_axw_mega_head" },
                    h("button", {
                        class: "btn btn-primary btn-sm o_axw_mega_open", type: "button",
                        onClick: () => this.selectMenu(selected),
                    }, _t("Open app")),
                    filter),
                columns));
        this.mega = mega;
        renderColumns();
        document.body.append(mega);
        document.addEventListener("keydown", this._onKeydown, true);
        filter.focus();
    }

    // ---------------------------------------------------------------- sidebar

    mountSidebar() {
        if (this.prefs.layout !== "sidebar" || document.documentElement.classList.contains("o_axw_embed")) {
            this.sidebar?.remove();
            this.sidebar = null;
            return;
        }
        if (!this.sidebar) {
            this.sidebar = h("nav", { class: "o_axw_sidebar", "aria-label": _t("Apps") });
            document.body.prepend(this.sidebar);
            this._observeNavbar();
        }
        this.renderSidebar();
    }

    renderSidebar() {
        const apps = this.apps();
        const favorites = this.prefs.favorites.map((id) => apps.find((a) => a.id === id)).filter(Boolean);
        const others = apps.filter((app) => !favorites.includes(app));
        const item = (app) => h("a", {
            href: `#menu_id=${app.id}`, class: "o_axw_sidebar_app", "data-menu-id": app.id, title: app.name,
            onClick: (ev) => {
                ev.preventDefault();
                this.selectMenu(app);
            },
        }, this.appIcon(app), h("span", { class: "o_axw_sidebar_label", text: app.name }));
        const pinned = this.prefs.sidebar_pinned;
        const list = h("div", { class: "o_axw_sidebar_others" }, others.map(item));
        this.sidebar.replaceChildren(
            h("div", { class: "o_axw_sidebar_top" },
                h("button", { class: "o_axw_sidebar_btn", title: _t("All apps"), onClick: () => this.openDrawer() },
                    icon("fa-th"), h("span", { class: "o_axw_sidebar_label", text: _t("All apps") })),
                h("button", {
                    class: "o_axw_sidebar_btn o_axw_sidebar_pin",
                    title: pinned ? _t("Collapse the sidebar") : _t("Expand the sidebar"),
                    onClick: () => this.save({ sidebar_pinned: !pinned }).then(() => this.renderSidebar()),
                }, icon(pinned ? "fa-angle-double-left" : "fa-angle-double-right"))),
            h("div", { class: "o_axw_sidebar_apps" },
                favorites.length ? h("div", { class: "o_axw_sidebar_favorites" }, favorites.map(item)) : null,
                favorites.length ? h("hr", { class: "o_axw_sidebar_sep" }) : null,
                list));
        makeSortable(list, ".o_axw_sidebar_app", (el) => Number(el.dataset.menuId), (ids) => this.saveAppOrder(ids));
        this._markActive();
    }

    _markActive() {
        if (!this.sidebar) {
            return;
        }
        const current = this.menu.getCurrentApp && this.menu.getCurrentApp();
        for (const el of this.sidebar.querySelectorAll(".o_axw_sidebar_app")) {
            el.classList.toggle("active", Boolean(current) && Number(el.dataset.menuId) === current.id);
        }
    }

    _observeNavbar() {
        // the brand in the top bar changes with the current app: follow it to highlight the app in the sidebar
        const observer = new MutationObserver(() => this._markActive());
        const start = () => {
            const navbar = document.querySelector(".o_main_navbar");
            if (navbar) {
                observer.observe(navbar, { childList: true, subtree: true, characterData: true });
                this._markActive();
            } else {
                setTimeout(start, 300);
            }
        };
        start();
    }

    // ---------------------------------------------------------------- simple actions

    toggleFullscreen() {
        if (document.fullscreenElement) {
            document.exitFullscreen();
        } else {
            document.documentElement.requestFullscreen?.();
        }
    }

    zoom(step) {
        const levels = this.info.choices.zoom;
        const index = Math.min(levels.length - 1, Math.max(0, levels.indexOf(this.prefs.zoom) + step));
        return this.save({ zoom: levels[index] });
    }

    toggleDebug() {
        const url = new URL(window.location.href);
        if (url.searchParams.get("debug")) {
            url.searchParams.delete("debug");
        } else {
            url.searchParams.set("debug", "1");
        }
        window.location.href = url.toString();
    }

    openRecord(resModel, resId) {
        this.closeAll();
        return this.action.doAction({
            type: "ir.actions.act_window", res_model: resModel, res_id: resId, views: [[false, "form"]],
            target: "current",
        });
    }

    // ---------------------------------------------------------------- bookmarks

    currentUrl() {
        const url = new URL(window.location.href);
        url.searchParams.delete("debug");
        return url.pathname + url.search + url.hash;
    }

    async toggleBookmark() {
        const title = document.title.split(" - ")[0] || "";
        const id = await this.orm.call("axw.theme.bookmark", "axw_toggle", [title, this.currentUrl()]);
        this.notification.add(id ? _t("Page bookmarked") : _t("Bookmark removed"), { type: id ? "success" : "info" });
        return id;
    }

    async isBookmarked() {
        const bookmarks = await this.orm.call("axw.theme.bookmark", "axw_list", []);
        return bookmarks.some((b) => b.url === this.currentUrl());
    }

    async openBookmarks() {
        const list = h("div", { class: "o_axw_list" });
        const refresh = async () => {
            const bookmarks = await this.orm.call("axw.theme.bookmark", "axw_list", []);
            list.replaceChildren(...(bookmarks.length ? bookmarks.map((b) => h("div", { class: "o_axw_list_row", "data-id": b.id },
                h("span", { class: "o_axw_grip", title: _t("Drag to reorder") }, icon("fa-bars")),
                h("a", { href: b.url, class: "o_axw_list_main", text: b.name, draggable: "false", onClick: () => this.closePanel() }),
                h("button", {
                    class: "btn btn-link text-danger", title: _t("Delete"),
                    onClick: async () => {
                        await this.orm.unlink("axw.theme.bookmark", [b.id]);
                        refresh();
                    },
                }, icon("fa-trash-o")))) : [h("div", { class: "o_axw_empty" }, icon("fa-bookmark-o fa-2x"),
                h("p", { text: _t("No bookmark yet. Use the bookmark button of the workspace bar on any page.") }))]));
            makeSortable(list, ".o_axw_list_row", (el) => Number(el.dataset.id),
                (ids) => this.orm.call("axw.theme.bookmark", "axw_resequence", [ids]));
        };
        const add = h("button", {
            class: "btn btn-primary w-100 mb-3 o_axw_bookmark_page", type: "button",
            onClick: async () => {
                await this.toggleBookmark();
                refresh();
            },
        }, icon("fa-bookmark"), " ", _t("Bookmark or remove this page"));
        this._openPanel(_t("Bookmarks"), [add, list]);
        await refresh();
    }

    // ---------------------------------------------------------------- recently viewed

    async openRecent() {
        const list = h("div", { class: "o_axw_list" });
        const filter = h("input", { type: "search", class: "form-control mb-2", placeholder: _t("Filter...") });
        let rows = [];
        const render = () => {
            const query = filter.value.trim().toLowerCase();
            const shown = rows.filter((row) => !query || `${row.name} ${row.model_name}`.toLowerCase().includes(query));
            list.replaceChildren(...(shown.length ? shown.map((row) => h("button", {
                class: "o_axw_list_row o_axw_list_btn o_axw_recent_row", type: "button",
                onClick: () => this.openRecord(row.res_model, row.res_id),
            }, h("span", { class: "o_axw_list_main" }, h("strong", { text: row.name || `#${row.res_id}` }),
                h("small", { class: "d-block text-muted", text: row.model_name })),
            h("small", { class: "text-muted text-nowrap", text: timeAgo(row.visited) }))) : [h("div", { class: "o_axw_empty" },
                icon("fa-history fa-2x"), h("p", { text: rows.length ? _t("Nothing matches your filter.")
                    : _t("Records you open appear here.") }))]));
        };
        filter.addEventListener("input", render);
        const clear = h("button", {
            class: "btn btn-link", type: "button",
            onClick: async () => {
                await this.orm.call("axw.theme.recent", "axw_clear", []);
                rows = [];
                render();
            },
        }, _t("Clear the history"));
        this._openPanel(_t("Recently viewed"), [filter, list], { footer: [clear, h("span")] });
        rows = await this.orm.call("axw.theme.recent", "axw_list", []);
        render();
    }

    logRecent(resModel, resId) {
        if (!this.prefs.track_recent || !resModel || !resId) {
            return;
        }
        const key = `${resModel},${resId}`;
        if (this._lastRecent === key) {
            return;
        }
        this._lastRecent = key;
        clearTimeout(this._recentTimer);
        this._recentTimer = setTimeout(
            () => (this.orm.silent || this.orm).call("axw.theme.recent", "axw_log", [resModel, resId]), 600);
    }

    // ---------------------------------------------------------------- notes and to-do

    async openNotes(tab = "todo") {
        const body = h("div", { class: "o_axw_notes" });
        const tabs = h("div", { class: "o_axw_tabs btn-group w-100 mb-3", role: "tablist" },
            [["todo", _t("To-do")], ["notes", _t("Notes")]].map(([key, label]) => h("button", {
                class: `btn btn-sm ${tab === key ? "btn-primary" : "btn-outline-secondary"} o_axw_tab_${key}`,
                type: "button", role: "tab",
                onClick: () => this.openNotes(key),
            }, label)));
        this._openPanel(_t("Notes and to-do"), [tabs, body]);
        if (tab === "todo") {
            await this._renderTodo(body);
        } else {
            await this._renderNotes(body);
        }
    }

    async _renderTodo(body) {
        const list = h("div", { class: "o_axw_list" });
        const text = h("input", { class: "form-control", placeholder: _t("Something to do"), maxlength: "200" });
        const due = h("input", { class: "form-control o_axw_date", type: "date", title: _t("Due date") });
        const counter = h("strong", { class: "o_axw_todo_count", text: "0" });
        const refresh = async () => {
            const todos = await this.orm.call("axw.theme.todo", "axw_list", []);
            counter.textContent = String(todos.filter((t) => !t.done).length);
            const now = new Date();
            const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
            list.replaceChildren(...(todos.length ? todos.map((todo) => h("div", {
                class: `o_axw_list_row ${todo.done ? "o_axw_done" : ""}`,
            },
            h("input", {
                type: "checkbox", class: "form-check-input", checked: todo.done, title: _t("Done"),
                onChange: async (ev) => {
                    await this.orm.write("axw.theme.todo", [todo.id], { done: ev.target.checked });
                    refresh();
                },
            }),
            h("span", { class: "o_axw_list_main", text: todo.name }),
            todo.date_deadline ? h("span", {
                class: `badge ${!todo.done && todo.date_deadline < today ? "text-bg-danger o_axw_overdue" : "text-bg-light"}`,
                text: todo.date_deadline,
            }) : null,
            h("button", {
                class: "btn btn-link text-danger", title: _t("Delete"),
                onClick: async () => {
                    await this.orm.unlink("axw.theme.todo", [todo.id]);
                    refresh();
                },
            }, icon("fa-trash-o")))) : [h("div", { class: "o_axw_empty" }, icon("fa-check-square-o fa-2x"),
                h("p", { text: _t("Nothing to do. Add your first task above.") }))]));
        };
        const add = h("form", {
            class: "o_axw_inline_form",
            onSubmit: async (ev) => {
                ev.preventDefault();
                if (!text.value.trim()) {
                    return;
                }
                await this.orm.create("axw.theme.todo", [{ name: text.value.trim(), date_deadline: due.value || false }]);
                text.value = "";
                due.value = "";
                refresh();
            },
        }, text, due, h("button", { class: "btn btn-primary", type: "submit", title: _t("Add") }, icon("fa-plus")));
        body.replaceChildren(h("p", { class: "text-muted small" }, _t("Open tasks: "), counter), add, list);
        await refresh();
        text.focus();
    }

    async _renderNotes(body) {
        const colors = { yellow: _t("Yellow"), blue: _t("Blue"), green: _t("Green"), pink: _t("Pink"), grey: _t("Grey") };
        const grid = h("div", { class: "o_axw_note_grid" });
        const text = h("textarea", { class: "form-control", rows: "3", placeholder: _t("Write a note..."), maxlength: "4000" });
        let color = "yellow";
        const picker = h("div", { class: "o_axw_note_colors" }, Object.entries(colors).map(([key, label]) => h("button", {
            type: "button", class: `o_axw_note_dot o_axw_note_${key} ${key === color ? "active" : ""}`, title: label,
            onClick: (ev) => {
                color = key;
                for (const dot of picker.children) {
                    dot.classList.toggle("active", dot === ev.currentTarget);
                }
            },
        })));
        const refresh = async () => {
            const notes = await this.orm.call("axw.theme.note", "axw_list", []);
            grid.replaceChildren(...(notes.length ? notes.map((note) => {
                const area = h("textarea", { class: "o_axw_note_text", rows: "4", maxlength: "4000" });
                area.value = note.content;
                area.addEventListener("change", () => area.value.trim()
                    && this.orm.write("axw.theme.note", [note.id], { content: area.value }));
                return h("div", { class: `o_axw_note o_axw_note_${note.color} ${note.pinned ? "o_axw_pinned_note" : ""}`, "data-id": note.id },
                    area,
                    h("div", { class: "o_axw_note_actions" },
                        h("small", { class: "text-muted me-auto", text: timeAgo(note.write_date) }),
                        h("button", {
                            class: `btn btn-link btn-sm ${note.pinned ? "text-primary" : ""}`, type: "button",
                            title: note.pinned ? _t("Unpin") : _t("Pin to the top"),
                            onClick: async () => {
                                await this.orm.write("axw.theme.note", [note.id], { pinned: !note.pinned });
                                refresh();
                            },
                        }, icon("fa-thumb-tack")),
                        h("button", {
                            class: "btn btn-link btn-sm text-danger", type: "button", title: _t("Delete"),
                            onClick: async () => {
                                await this.orm.unlink("axw.theme.note", [note.id]);
                                refresh();
                            },
                        }, icon("fa-trash-o"))));
            }) : [h("div", { class: "o_axw_empty" }, icon("fa-sticky-note-o fa-2x"),
                h("p", { text: _t("No note yet. Notes are private to you.") }))]));
        };
        const add = h("form", {
            class: "o_axw_note_form",
            onSubmit: async (ev) => {
                ev.preventDefault();
                if (!text.value.trim()) {
                    return;
                }
                await this.orm.create("axw.theme.note", [{ content: text.value.trim(), color }]);
                text.value = "";
                refresh();
            },
        }, text, h("div", { class: "d-flex align-items-center gap-2 mt-2" }, picker,
            h("button", { class: "btn btn-primary btn-sm ms-auto", type: "submit" }, icon("fa-plus"), " ", _t("Add note"))));
        body.replaceChildren(add, grid);
        await refresh();
        text.focus();
    }

    // ---------------------------------------------------------------- quick create

    quickCreate(resModel, label) {
        this.closeAll();
        this.dialog.add(FormViewDialog, {
            resModel,
            title: label,
            context: {},
            onRecordSaved: (record) => {
                const resId = record.resId;
                this.notification.add(_t("%s created.").replace("%s", record.data.display_name || label), {
                    type: "success",
                    buttons: resId ? [{
                        name: _t("Open"), primary: true,
                        onClick: () => this.openRecord(resModel, resId),
                    }] : [],
                });
            },
        });
    }

    async openQuickCreate(manage = false) {
        const body = h("div", { class: "o_axw_quick_create" });
        this._openPanel(_t("Quick create"), body, { className: "o_axw_panel_quick" });
        const iconNames = ["plus", "user", "building", "shopping-cart", "file-text", "calendar", "check-square",
            "truck", "money", "cube", "briefcase", "envelope"];
        const render = async () => {
            const actions = await this.orm.call("axw.theme.quick.create", "axw_list", []);
            const own = actions.filter((a) => !a.shared);
            const grid = h("div", { class: "o_axw_quick_grid" }, actions.map((action) => h("button", {
                class: "o_axw_quick_btn o_axw_qc_action", type: "button", "data-id": action.id,
                "data-model": action.res_model,
                onClick: () => !manage && this.quickCreate(action.res_model, action.name),
            }, icon(`fa-${action.icon}`), h("span", { text: action.name }),
            manage && !action.shared ? h("span", {
                class: "o_axw_qc_remove", role: "button", title: _t("Remove"),
                onClick: async (ev) => {
                    ev.stopPropagation();
                    await this.orm.unlink("axw.theme.quick.create", [action.id]);
                    render();
                },
            }, icon("fa-times")) : null)));
            const children = [actions.length ? grid : h("div", { class: "o_axw_empty" }, icon("fa-plus-circle fa-2x"),
                h("p", { text: _t("Add the documents you create most often.") }))];
            if (manage) {
                const query = h("input", {
                    type: "search", class: "form-control", placeholder: _t("Find a document type, e.g. Contact"),
                    "aria-label": _t("Document type"),
                });
                const results = h("div", { class: "o_axw_list o_axw_qc_models" });
                let picked = null;
                const name = h("input", { class: "form-control", placeholder: _t("Label"), maxlength: "60" });
                const iconSelect = h("select", { class: "form-select" }, iconNames.map((value) => h("option", { value, text: value })));
                const search = async () => {
                    const models = await this.orm.call("axw.theme.quick.create", "axw_models", [query.value.trim()]);
                    results.replaceChildren(...models.map((model) => h("button", {
                        type: "button", class: `o_axw_list_row o_axw_list_btn ${picked && picked.id === model.id ? "active" : ""}`,
                        onClick: () => {
                            picked = model;
                            name.value = name.value || model.name;
                            search();
                        },
                    }, h("span", { class: "o_axw_list_main" }, model.name, h("small", { class: "text-muted ms-2", text: model.model })))));
                };
                let timer;
                query.addEventListener("input", () => {
                    clearTimeout(timer);
                    timer = setTimeout(search, 250);
                });
                search();
                children.push(h("h6", { class: "o_axw_section_title mt-3", text: _t("Add an action") }), query, results,
                    h("div", { class: "o_axw_inline_form mt-2" }, name, iconSelect, h("button", {
                        class: "btn btn-primary o_axw_qc_add", type: "button",
                        onClick: async () => {
                            if (!picked) {
                                this.notification.add(_t("Choose a document type first."), { type: "warning" });
                                return;
                            }
                            await this.orm.call("axw.theme.quick.create", "axw_add", [picked.id, name.value, iconSelect.value]);
                            this.notification.add(_t("Quick create action added."), { type: "success" });
                            render();
                        },
                    }, icon("fa-plus"))));
            }
            for (const el of grid.children) {
                const action = actions.find((a) => a.id === Number(el.dataset.id));
                if (action && action.shared) {
                    el.classList.add("o_axw_shared");
                }
            }
            if (manage && own.length > 1) {
                makeSortable(grid, ".o_axw_qc_action:not(.o_axw_shared)", (el) => Number(el.dataset.id),
                    (ids) => this.orm.call("axw.theme.quick.create", "axw_resequence", [ids]));
            }
            children.push(h("div", { class: "text-end mt-3" }, h("button", {
                class: "btn btn-link o_axw_qc_manage", type: "button",
                onClick: () => {
                    manage = !manage;
                    render();
                },
            }, manage ? _t("Done") : _t("Manage my actions"))));
            body.replaceChildren(...children);
        };
        await render();
    }

    // ---------------------------------------------------------------- quick settings

    async openQuick() {
        const languages = await this.orm.call("res.users", "axw_theme_languages", []);
        const current = session.user_context?.lang;
        const button = (label, iconName, onClick, cls = "") => h("button", { class: `o_axw_quick_btn ${cls}`, onClick },
            icon(iconName), h("span", { text: label }));
        const body = [
            h("div", { class: "o_axw_quick_grid" },
                button(this.prefs.dark ? _t("Day mode") : _t("Night mode"),
                    this.prefs.dark ? "fa-sun-o" : "fa-moon-o", () => this.toggleDark()),
                button(_t("Full screen"), "fa-arrows-alt", () => this.toggleFullscreen()),
                button(_t("Zoom in"), "fa-search-plus", () => this.zoom(1)),
                button(_t("Zoom out"), "fa-search-minus", () => this.zoom(-1)),
                button(_t("Refresh view"), "fa-refresh", () => {
                    this.closePanel();
                    this.env.services.axw_workspace?.refresh();
                }),
                button(new URL(window.location.href).searchParams.get("debug") ? _t("Leave debug mode")
                    : _t("Debug mode"), "fa-bug", () => this.toggleDebug()),
                button(_t("Theme"), "fa-paint-brush", () => this.openCustomizer())),
            h("h6", { class: "o_axw_section_title", text: _t("Language") }),
            h("div", { class: "o_axw_list o_axw_languages" }, languages.map((lang) => h("button", {
                class: `o_axw_list_row o_axw_list_btn ${lang.code === current ? "active" : ""}`, "data-lang": lang.code,
                onClick: async () => {
                    await this.orm.call("res.users", "axw_theme_set_language", [lang.code]);
                    window.location.reload();
                },
            }, h("span", { class: "o_axw_list_main", text: lang.name }),
            lang.code === current ? icon("fa-check text-success") : null))),
        ];
        this._openPanel(_t("Quick settings"), body);
    }

    // ---------------------------------------------------------------- theme editor

    openCustomizer(scope = "user") {
        const info = this.info;
        const canCompany = info.is_admin;
        if (scope === "company" && !canCompany) {
            scope = "user";
        }
        const original = { ...info.prefs };
        let draft = scope === "company" ? { ...info.company_prefs, favorites: info.prefs.favorites } : { ...info.prefs };
        const personalOnly = scope === "user" && !info.can_customise;
        const preview = () => applyPrefs(info, scope === "company" ? { ...draft, dark: original.dark } : draft);
        const set = (key, value) => {
            draft[key] = value;
            preview();
            render();
        };
        const body = h("div", { class: "o_axw_customizer" });
        const option = (key, value, label, extra = null) => h("button", {
            class: `o_axw_choice ${draft[key] === value ? "active" : ""}`, type: "button", "data-key": key,
            "data-value": value, onClick: () => set(key, value),
        }, extra, h("span", { text: label }));
        const select = (key, labels) => h("select", {
            class: "form-select form-select-sm", "data-key": key, onChange: (ev) => set(key, ev.target.value),
        }, info.choices[key].map((value) => h("option", { value, selected: draft[key] === value, text: labels[value] || value })));
        const toggle = (key, label, help = "") => h("label", { class: "o_axw_toggle", title: help },
            h("input", { type: "checkbox", class: "form-check-input", checked: draft[key], "data-key": key,
                onChange: (ev) => set(key, ev.target.checked) }),
            h("span", { text: label }));
        const section = (title, ...children) => h("section", { class: "o_axw_section" },
            h("h6", { class: "o_axw_section_title", text: title }), ...children);
        const colorInput = (key) => h("input", {
            type: "color", class: "form-control form-control-color", value: draft[key], "data-key": key,
            onChange: (ev) => set(key, ev.target.value),
        });
        const L = (labels) => Object.fromEntries(Object.entries(labels).map(([k, v]) => [k, _t(v)]));
        const sampleApp = this.apps()[0];

        const render = () => {
            const children = [];
            if (canCompany) {
                children.push(h("div", { class: "o_axw_scope btn-group w-100", role: "group" },
                    ["user", "company"].map((value) => h("button", {
                        class: `btn btn-sm ${scope === value ? "btn-primary" : "btn-outline-secondary"}`,
                        type: "button",
                        onClick: () => {
                            this.closePanel();
                            applyPrefs(info, original);
                            this.openCustomizer(value);
                        },
                    }, value === "user" ? _t("My theme") : _t("Company theme")))));
            }
            if (personalOnly) {
                children.push(h("div", { class: "alert alert-info small", text: _t(
                    "Your company sets the theme. You can still choose night mode, zoom, the app order and the workspace options below.") }));
            } else {
                children.push(
                    section(_t("Menu layout"), h("div", { class: "o_axw_choices o_axw_choices_3" },
                        option("layout", "classic", _t("Horizontal"), h("span", { class: "o_axw_layout_thumb o_axw_thumb_classic" })),
                        option("layout", "sidebar", _t("Sidebar"), h("span", { class: "o_axw_layout_thumb o_axw_thumb_sidebar" })),
                        option("layout", "mega", _t("Mega menu"), h("span", { class: "o_axw_layout_thumb o_axw_thumb_mega" })))),
                    section(_t("Colours"), h("div", { class: "o_axw_swatches" },
                        Object.entries(info.palettes).map(([name, [label, primary, navbar]]) => h("button", {
                            class: `o_axw_swatch ${draft.palette === name ? "active" : ""}`, type: "button", title: _t(label),
                            "data-key": "palette", "data-value": name, onClick: () => set("palette", name),
                            style: { background: `linear-gradient(135deg, ${navbar} 0 50%, ${primary} 50% 100%)` },
                        })),
                        h("button", {
                            class: `o_axw_swatch o_axw_swatch_custom ${draft.palette === "custom" ? "active" : ""}`,
                            type: "button", title: _t("Custom"), "data-key": "palette", "data-value": "custom",
                            onClick: () => set("palette", "custom"),
                        }, icon("fa-eyedropper"))),
                    draft.palette === "custom" ? h("div", { class: "o_axw_color_row" },
                        h("label", {}, h("span", { text: _t("Main colour") }), colorInput("primary_color")),
                        h("label", {}, h("span", { text: _t("Top bar") }), colorInput("navbar_color"))) : null),
                    section(_t("App icons"), h("div", { class: "o_axw_choices o_axw_choices_4" },
                        ["standard", "thin", "3d", "duotone"].map((value) => option("icon_style", value,
                            L({ standard: "Standard", thin: "Thin", "3d": "3D", duotone: "Duotone" })[value],
                            h("span", { class: `o_axw_icon_sample o_axw_icon_sample_${value}` },
                                sampleApp ? this.appIcon(sampleApp) : null))))),
                    section(_t("App menu background"), h("div", { class: "o_axw_swatches" },
                        Object.entries(info.drawers).map(([name, [label, css]]) => h("button", {
                            class: `o_axw_swatch ${draft.drawer === name ? "active" : ""}`, type: "button", title: _t(label),
                            "data-key": "drawer", "data-value": name, onClick: () => set("drawer", name), style: { background: css },
                        })),
                        h("button", {
                            class: `o_axw_swatch o_axw_swatch_custom ${draft.drawer === "custom" ? "active" : ""}`,
                            type: "button", title: _t("Custom"), "data-key": "drawer", "data-value": "custom", onClick: () => set("drawer", "custom"),
                        }, icon("fa-eyedropper")),
                        info.has_drawer_image ? h("button", {
                            class: `o_axw_swatch o_axw_swatch_custom ${draft.drawer === "image" ? "active" : ""}`,
                            type: "button", title: _t("Company image"), "data-key": "drawer", "data-value": "image", onClick: () => set("drawer", "image"),
                        }, icon("fa-picture-o")) : null),
                    draft.drawer === "custom" ? h("div", { class: "o_axw_color_row" },
                        h("label", {}, h("span", { text: _t("Colour") }), colorInput("drawer_color"))) : null),
                    section(_t("Sidebar"),
                        h("label", { class: "o_axw_field" }, h("span", { text: _t("Background") }),
                            select("sidebar_bg", L({ default: "Dark", navbar: "Same as the top bar", color: "Custom colour",
                                image: info.has_sidebar_image ? "Company image" : "Company image (none uploaded)" }))),
                        draft.sidebar_bg === "color" ? h("div", { class: "o_axw_color_row" },
                            h("label", {}, h("span", { text: _t("Sidebar colour") }), colorInput("sidebar_color"))) : null),
                    section(_t("Buttons"), h("div", { class: "o_axw_choices o_axw_choices_5" },
                        ["default", "rounded", "pill", "square", "outline"].map((value) => option("button_style", value,
                            L({ default: "Odoo", rounded: "Rounded", pill: "Pill", square: "Square", outline: "Outline" })[value],
                            h("span", { class: `o_axw_btn_sample o_axw_btn_sample_${value}` }))))),
                    section(_t("Text"),
                        h("label", { class: "o_axw_field" }, h("span", { text: _t("Font") }),
                            select("font", Object.fromEntries(Object.entries(info.fonts).map(([k, v]) => [k,
                                k === "custom" ? (info.font_families.custom ? `${_t(v)}: ${info.font_families.custom}`
                                    : _t("Custom font (set it in the settings)")) : _t(v)])))),
                        h("label", { class: "o_axw_field" }, h("span", { text: _t("Size") }),
                            select("font_size", L({ small: "Small", normal: "Normal", large: "Large" })))),
                    section(_t("Forms"),
                        h("label", { class: "o_axw_field" }, h("span", { text: _t("Chatter") }),
                            select("chatter", L({ right: "Right side (wide screens)", bottom: "Below the form" })))),
                    section(_t("Workspace tools"),
                        toggle("floating_bar", _t("Workspace bar"), _t("Quick create, recent records, bookmarks, notes and view tools")),
                        toggle("column_reorder", _t("Drag and drop list columns")),
                        toggle("list_attachments", _t("Attachments in lists")),
                        toggle("kanban_quick_view", _t("Kanban quick view"))));
            }
            if (scope === "user") {
                children.push(section(_t("Personal"),
                    toggle("dark", _t("Night mode")),
                    h("label", { class: "o_axw_field" }, h("span", { text: _t("Zoom") }),
                        select("zoom", { 90: "90%", 100: "100%", 110: "110%", 120: "120%" })),
                    toggle("column_search", _t("Search boxes above list columns")),
                    toggle("split_view", _t("Open list records in a split view")),
                    toggle("track_recent", _t("Remember recently viewed records")),
                    toggle("drawer_group", _t("Group apps by category"))));
            } else {
                children.push(section(_t("Defaults for new users"),
                    toggle("column_search", _t("Search boxes above list columns")),
                    toggle("split_view", _t("Open list records in a split view"))));
            }
            body.replaceChildren(...children);
        };
        render();
        preview();
        const footer = [
            scope === "user" && info.own_keys.length ? h("button", {
                class: "btn btn-link", type: "button",
                onClick: async () => {
                    this.info = Object.assign(this.info, await this.orm.call("res.users", "axw_theme_reset", []));
                    applyPrefs(this.info, this.info.prefs);
                    this.closePanel();
                    this.notification.add(_t("Back to the company theme."), { type: "info" });
                    this.mountSidebar();
                    for (const callback of this.listeners) {
                        callback(this.info.prefs);
                    }
                },
            }, _t("Use the company theme")) : h("span"),
            h("button", {
                class: "btn btn-primary o_axw_save", type: "button",
                onClick: async () => {
                    const values = { ...draft };
                    delete values.favorites;
                    delete values.app_order;
                    await this.save(values, scope);
                    this.panel = null;
                    document.querySelector(".o_axw_overlay")?.remove();
                    this.notification.add(scope === "company" ? _t("Company theme saved.") : _t("Theme saved."),
                        { type: "success" });
                    this.mountSidebar();
                },
            }, _t("Save")),
        ];
        this._openPanel(scope === "company" ? _t("Company theme") : _t("Theme"), body, {
            wide: true, footer, onClose: () => applyPrefs(info, original),
        });
    }
}
