/** @odoo-module **/
/*
 * The workspace bar and the tools that act on the current view: refresh, expand and collapse of groups, split
 * view, open in a new tab, bookmarks, attachments preview.
 */
import { session } from "@web/session";
import { _t } from "@web/core/l10n/translation";
import { h, icon } from "./theme_core";

const embedded = () => document.documentElement.classList.contains("o_axw_embed");

export class WorkspaceController {
    constructor(env, services, theme) {
        this.env = env;
        this.theme = theme;
        this.orm = services.orm;
        this.notification = services.notification;
        this.action = services.action;
        this.views = [];
        this.bar = null;
        this.bookmarks = null;
        this.split = null;
        this.collapsed = false;
        try {
            this.collapsed = window.localStorage.getItem("axw_bar_collapsed") === "1";
        } catch {
            this.collapsed = false;
        }
        window.addEventListener("message", (ev) => this._onMessage(ev));
        window.addEventListener("hashchange", () => this.renderSoon());
        window.addEventListener("popstate", () => this.renderSoon());
        theme.onChange(() => this.render());
    }

    get version() {
        return session.axw_theme.version;
    }

    get current() {
        return this.views[this.views.length - 1] || null;
    }

    register(type, controller) {
        this.views = this.views.filter((view) => view.controller !== controller);
        this.views.push({ type, controller });
        this.renderSoon();
    }

    unregister(controller) {
        this.views = this.views.filter((view) => view.controller !== controller);
        if (this.split === controller) {
            this.split = null;
        }
        this.renderSoon();
    }

    // ---------------------------------------------------------------- the bar

    renderSoon() {
        clearTimeout(this._renderTimer);
        this._renderTimer = setTimeout(() => this.render(), 150);
    }

    async render() {
        const enabled = this.theme.prefs.floating_bar && !embedded();
        if (!enabled) {
            this.bar?.remove();
            this.bar = null;
            return;
        }
        if (!this.bar) {
            this.bar = h("div", { class: "o_axw_bar", role: "toolbar", "aria-label": _t("Workspace") });
            document.body.append(this.bar);
        }
        if (this.bookmarks === null) {
            this.bookmarks = [];
            this.bookmarks = await this.orm.call("axw.theme.bookmark", "axw_list", []);
        }
        const view = this.current;
        const button = (cls, iconName, title, onClick, active = false) => h("button", {
            type: "button", class: `o_axw_bar_btn ${cls} ${active ? "active" : ""}`, title, "aria-label": title,
            onClick,
        }, icon(iconName));
        const bookmarked = this.bookmarks.some((b) => b.url === this.theme.currentUrl());
        const list = view && view.type === "list" ? view.controller : null;
        const grouped = Boolean(list && list.model.root && list.model.root.isGrouped);
        const children = [];
        if (!this.collapsed) {
            children.push(
                button("o_axw_bar_create", "fa-plus", _t("Quick create"), () => this.theme.openQuickCreate()),
                button("o_axw_bar_recent", "fa-history", _t("Recently viewed"), () => this.theme.openRecent()),
                button("o_axw_bar_bookmark", bookmarked ? "fa-star" : "fa-star-o",
                    bookmarked ? _t("Remove the bookmark of this page") : _t("Bookmark this page"),
                    () => this.toggleBookmark(), bookmarked),
                button("o_axw_bar_bookmarks", "fa-bookmark-o", _t("Bookmarks"), () => this.theme.openBookmarks()),
                button("o_axw_bar_notes", "fa-sticky-note-o", _t("Notes and to-do"), () => this.theme.openNotes()),
                h("span", { class: "o_axw_bar_sep" }));
            if (view && ["list", "kanban", "form"].includes(view.type)) {
                children.push(button("o_axw_bar_refresh", "fa-refresh", _t("Refresh view"), () => this.refresh()));
            }
            if (grouped) {
                children.push(
                    button("o_axw_bar_expand", "fa-expand", _t("Expand all groups"), () => this.toggleGroups(true)),
                    button("o_axw_bar_collapse", "fa-compress", _t("Collapse all groups"), () => this.toggleGroups(false)));
            }
            if (list) {
                children.push(button("o_axw_bar_split", "fa-columns", this.theme.prefs.split_view
                    ? _t("Split view is on: records open beside the list") : _t("Split view is off: records open in full page"),
                () => this.toggleSplitView(), this.theme.prefs.split_view));
            }
            if (view && view.type === "form" && view.controller.model.root.resId) {
                children.push(button("o_axw_bar_newtab", "fa-external-link", _t("Open in a new tab"), () => this.openFormInNewTab()));
            }
        }
        children.push(button("o_axw_bar_toggle", this.collapsed ? "fa-angle-double-left" : "fa-angle-double-right",
            this.collapsed ? _t("Show the workspace bar") : _t("Hide the workspace bar"), () => {
                this.collapsed = !this.collapsed;
                try {
                    window.localStorage.setItem("axw_bar_collapsed", this.collapsed ? "1" : "0");
                } catch {
                    // private browsing: the choice lasts until the page is reloaded
                }
                this.render();
            }));
        this.bar.classList.toggle("o_axw_bar_collapsed", this.collapsed);
        this.bar.replaceChildren(...children);
    }

    async toggleBookmark() {
        await this.theme.toggleBookmark();
        this.bookmarks = await this.orm.call("axw.theme.bookmark", "axw_list", []);
        this.render();
    }

    // ---------------------------------------------------------------- view tools

    async refresh() {
        const view = this.current;
        if (!view) {
            window.location.reload();
            return;
        }
        const controller = view.controller;
        if (view.type === "form") {
            const root = controller.model.root;
            if (root.isDirty && (typeof root.isDirty === "function" ? await root.isDirty() : root.isDirty)) {
                this.notification.add(_t("Save or discard your changes first."), { type: "warning" });
                return;
            }
            await root.load();
        } else {
            await controller.model.load();
        }
        controller.model.notify?.();
        this.notification.add(_t("View refreshed"), { type: "info" });
    }

    async toggleGroups(open) {
        const view = this.current;
        const root = view && view.controller.model.root;
        if (!root || !root.isGrouped) {
            return;
        }
        for (const group of root.groups) {
            if (group.isFolded === open) {
                await group.toggle();
            }
        }
        view.controller.model.notify?.();
    }

    async toggleSplitView() {
        const on = !this.theme.prefs.split_view;
        await this.theme.save({ split_view: on });
        if (!on && this.split) {
            this.split.axwCloseSplit();
        }
        this.notification.add(on ? _t("Split view on: click a record to open it beside the list.")
            : _t("Split view off."), { type: "info" });
        this.render();
    }

    recordUrl(model, resId, actionId) {
        if (this.version >= 18) {
            return actionId ? `/odoo/action-${actionId}/${resId}` : `/odoo/${model}/${resId}`;
        }
        return `/web#${actionId ? `action=${actionId}&` : ""}model=${model}&id=${resId}&view_type=form`;
    }

    embedUrl(model, resId, actionId) {
        const url = this.recordUrl(model, resId, actionId);
        if (this.version >= 18) {
            return `${url}?axw_embed=1`;
        }
        return url.replace("/web#", "/web?axw_embed=1#");
    }

    openFormInNewTab() {
        const view = this.current;
        const root = view.controller.model.root;
        window.open(this.recordUrl(root.resModel, root.resId, view.controller.env.config.actionId), "_blank", "noopener");
    }

    // ---------------------------------------------------------------- split view messages

    postToSplit(message) {
        const frame = document.querySelector(".o_axw_split_frame");
        frame?.contentWindow?.postMessage(message, window.location.origin);
    }

    postToParent(message) {
        if (window.parent && window.parent !== window) {
            window.parent.postMessage(message, window.location.origin);
        }
    }

    _onMessage(ev) {
        if (ev.origin !== window.location.origin || !ev.data || typeof ev.data !== "object") {
            return;
        }
        const { type } = ev.data;
        if (type === "axw:open" && embedded()) {
            const { model, id } = ev.data;
            if (typeof model === "string" && Number.isInteger(id)) {
                this.action.doAction({
                    type: "ir.actions.act_window", res_model: model, res_id: id, views: [[false, "form"]],
                    target: "current",
                }, { clearBreadcrumbs: true });
            }
        } else if (type === "axw:saved" && this.split) {
            this.split.model.load().then(() => this.split?.model.notify?.());
        }
    }

    startSplitResize(ev) {
        ev.preventDefault();
        const root = document.documentElement;
        const rtl = root.dir === "rtl" || document.body.classList.contains("o_rtl");
        let width = this.theme.prefs.split_width;
        const frame = document.querySelector(".o_axw_split_frame");
        if (frame) {
            frame.style.pointerEvents = "none";
        }
        const move = (moveEv) => {
            width = Math.round(Math.min(1200, Math.max(320, rtl ? moveEv.clientX : window.innerWidth - moveEv.clientX)));
            root.style.setProperty("--axw-split-width", `${width}px`);
        };
        const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            if (frame) {
                frame.style.pointerEvents = "";
            }
            this.theme.save({ split_width: width });
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
    }

    // ---------------------------------------------------------------- attachments preview

    async openAttachments(resModel, resId, name) {
        const files = await this.orm.call("ir.attachment", "axw_files", [resModel, resId]);
        const kind = (file) => (file.mimetype || "").startsWith("image/") ? "image"
            : file.mimetype === "application/pdf" ? "pdf" : "file";
        const size = (bytes) => bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
        const grid = h("div", { class: "o_axw_att_grid" }, files.map((file) => h("div", { class: "o_axw_att_tile" },
            h("button", {
                type: "button", class: "o_axw_att_preview", title: file.name,
                onClick: () => this.viewAttachment(file, kind(file)),
            }, kind(file) === "image"
                ? h("img", { src: `/web/image/${file.id}?width=320&height=240`, loading: "lazy", alt: file.name })
                : icon(kind(file) === "pdf" ? "fa-file-pdf-o fa-2x" : "fa-file-o fa-2x")),
            h("div", { class: "o_axw_att_meta" },
                h("span", { class: "o_axw_att_name text-truncate", text: file.name, title: file.name }),
                h("small", { class: "text-muted", text: size(file.file_size || 0) }),
                h("a", {
                    class: "btn btn-link btn-sm p-0 ms-auto", href: `/web/content/${file.id}?download=true`,
                    title: _t("Download"), "aria-label": _t("Download"),
                }, icon("fa-download"))))));
        this.theme._openPanel(`${_t("Attachments")}: ${name || ""}`, files.length ? grid
            : h("div", { class: "o_axw_empty" }, icon("fa-paperclip fa-2x"), h("p", { text: _t("No attachment.") })),
        { wide: true });
    }

    viewAttachment(file, kind) {
        let scale = 1;
        const image = kind === "image" ? h("img", { src: `/web/image/${file.id}`, alt: file.name, class: "o_axw_viewer_img" }) : null;
        const zoom = (factor) => {
            scale = factor === 0 ? 1 : Math.min(5, Math.max(0.2, scale * factor));
            image.style.transform = `scale(${scale})`;
        };
        const content = kind === "image" ? image
            : kind === "pdf" ? h("iframe", { class: "o_axw_viewer_frame", src: `/web/content/${file.id}`, title: file.name })
                : h("div", { class: "o_axw_empty text-white" }, icon("fa-file-o fa-2x"),
                    h("p", { text: _t("No preview for this type of file.") }));
        const close = () => {
            viewer.remove();
            document.removeEventListener("keydown", onKey, true);
        };
        const onKey = (ev) => {
            if (ev.key === "Escape") {
                ev.stopPropagation();
                close();
            }
        };
        const viewer = h("div", { class: "o_axw_viewer", role: "dialog", "aria-label": file.name },
            h("div", { class: "o_axw_viewer_bar" },
                h("span", { class: "text-truncate", text: file.name }),
                image ? h("button", { type: "button", class: "btn btn-link o_axw_zoom_in", title: _t("Zoom in"), onClick: () => zoom(1.25) }, icon("fa-search-plus")) : null,
                image ? h("button", { type: "button", class: "btn btn-link o_axw_zoom_out", title: _t("Zoom out"), onClick: () => zoom(0.8) }, icon("fa-search-minus")) : null,
                image ? h("button", { type: "button", class: "btn btn-link", title: _t("Actual size"), onClick: () => zoom(0) }, icon("fa-undo")) : null,
                h("a", { class: "btn btn-link", href: `/web/content/${file.id}?download=true`, title: _t("Download") }, icon("fa-download")),
                h("button", { type: "button", class: "btn btn-link o_axw_viewer_close", title: _t("Close"), onClick: close }, icon("fa-times"))),
            h("div", {
                class: "o_axw_viewer_body",
                onClick: (ev) => ev.target === ev.currentTarget && close(),
                onWheel: (ev) => {
                    if (image) {
                        ev.preventDefault();
                        zoom(ev.deltaY < 0 ? 1.1 : 0.9);
                    }
                },
            }, content));
        document.body.append(viewer);
        document.addEventListener("keydown", onKey, true);
    }
}
