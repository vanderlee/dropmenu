/*
 * Dropmenu
 *
 * Copyright (c) 2013-2026 Martijn W. van der Lee
 * Licensed under the MIT.
 *
 * Simple dropdown menu for buttons
 */

(function (root) {
    'use strict';

    var defaults = {
        closeOnSelect: true, duration: 0, items: null,
        render: undefined, showAnim: 'show', showOptions: {}, select: undefined
    };

    function dropmenu(trigger, options, adapter) {
        var document = trigger.ownerDocument;
        var view = document.defaultView;
        options = Object.assign({}, defaults, options);
        var menu;
        var exiting = new Set();

        function add(parent, className) {
            var node = document.createElement('div');
            node.className = className;
            parent.appendChild(node);
            return node;
        }

        function position(panel, anchor, nested) {
            if (adapter) {
                adapter.position(panel, anchor, nested);
                return;
            }
            var rect = anchor.getBoundingClientRect();
            var size = panel.getBoundingClientRect();
            var viewport = document.documentElement;
            var x = nested ? rect.right : rect.left;
            var y = nested ? rect.top : rect.bottom;
            if (nested && x + size.width > viewport.clientWidth) {
                x = rect.left - size.width;
            }
            if (!nested && y + size.height > viewport.clientHeight && rect.top >= size.height) {
                y = rect.top - size.height;
            }
            var parent = panel.offsetParent;
            var offset = parent && parent !== document.body ? parent.getBoundingClientRect() : null;
            panel.style.left = (Math.max(0, Math.min(x, viewport.clientWidth - size.width)) +
                (offset ? parent.scrollLeft - offset.left - parent.clientLeft : view.scrollX)) + 'px';
            panel.style.top = (Math.max(0, Math.min(y, viewport.clientHeight - size.height)) +
                (offset ? parent.scrollTop - offset.top - parent.clientTop : view.scrollY)) + 'px';
        }

        function animate(panel, show, done) {
            if (adapter) {
                adapter.animate(panel, show, done, options);
                return;
            }
            var duration = Number(options.duration);
            if (!(duration > 0) || !panel.animate) {
                if (done) done();
                return;
            }
            var frames = options.showAnim === 'slideDown' ?
                [{clipPath: 'inset(0 0 100% 0)'}, {clipPath: 'inset(0)'}] :
                [{opacity: 0}, {opacity: 1}];
            panel.getAnimations().forEach(function (animation) { animation.cancel(); });
            var animation = panel.animate(show ? frames : frames.reverse(), duration);
            animation.onfinish = done || null;
        }

        function remove(panel) {
            exiting.add(panel);
            animate(panel, false, function () {
                exiting.delete(panel);
                panel.remove();
            });
        }

        function populate(panel, anchor, parent, source, nested) {
            var content = add(panel, 'dropdown-content');
            var shown = false;
            function receive(items) {
                if (!panel.isConnected || exiting.has(panel)) return;
                Object.keys(items || {}).forEach(function (key) {
                    var item = items[key];
                    if (typeof item === 'function') {
                        var result = item.call(item, item, append);
                        if (result) append(result);
                    } else {
                        append(item);
                    }
                });
                layout();
            }
            function layout() {
                panel.style.visibility = 'hidden';
                panel.style.display = 'block';
                var scrollbar = content.offsetWidth - content.clientWidth;
                if (scrollbar > 0 && !content.style.width) {
                    content.style.width = (content.offsetWidth + scrollbar + 1) + 'px';
                }
                position(panel, anchor, nested);
                panel.style.visibility = '';
                if (!shown) {
                    shown = true;
                    animate(panel, true);
                }
            }
            function append(item) {
                if (!item || !panel.isConnected || exiting.has(panel)) return;
                var row = add(content, 'dropmenu-item');
                var render = typeof item.render === 'function' ? item.render : options.render;
                var label = render ? render(item) : item.label || item.value || item.name || '';
                if (label && label.jquery) Array.prototype.forEach.call(label, function (node) { row.appendChild(node); });
                else if (label && label.nodeType) row.appendChild(label);
                else row.innerHTML = label == null ? '' : label;
                if (!render) {
                    row.addEventListener('mouseenter', function () {
                        if (row.offsetWidth < row.scrollWidth && !row.title) row.title = row.textContent;
                    });
                }
                if (item.items) {
                    row.classList.add('dropmenu-parent');
                    var submenu;
                    row.addEventListener('mouseenter', function () {
                        submenu = add(row, 'dropmenu');
                        submenu.style.display = 'none';
                        row.classList.add('dropmenu-open');
                        populate(submenu, row, item, item.items, true);
                    });
                    row.addEventListener('mouseleave', function () {
                        if (submenu) remove(submenu);
                        submenu = null;
                        row.classList.remove('dropmenu-open');
                    });
                }
                if (item.selectable === undefined ? !item.items : item.selectable) {
                    row.classList.add('dropmenu-selectable');
                    row.addEventListener('click', function (event) {
                        event.stopPropagation();
                        if (typeof item.select === 'function') item.select(item);
                        if (typeof options.select === 'function') options.select(item);
                        if (options.closeOnSelect) api.close();
                    });
                }
                if (shown) layout();
            }
            if (typeof source === 'function') {
                var returned = source(parent, receive);
                if (returned) receive(returned);
            } else {
                receive(source);
            }
        }

        function outside(event) {
            if (menu && !trigger.contains(event.target) && !menu.contains(event.target)) api.close();
        }

        var api = {
            open: function () {
                if (!menu && !options.disabled) {
                    menu = add(document.body, 'dropmenu');
                    menu.style.display = 'none';
                    populate(menu, trigger, adapter ? adapter.owner : api, options.items, false);
                }
            },
            close: function () {
                if (menu) {
                    var previous = menu;
                    menu = null;
                    remove(previous);
                }
            },
            toggle: function () { if (menu) api.close(); else api.open(); },
            option: function (name, value) { options[name] = value; },
            destroy: function () {
                trigger.removeEventListener('click', api.toggle);
                document.removeEventListener('mousedown', outside);
                if (menu) menu.remove();
                exiting.forEach(function (node) { node.remove(); });
                exiting.clear();
                menu = null;
            }
        };
        trigger.addEventListener('click', api.toggle);
        document.addEventListener('mousedown', outside);
        return api;
    }

    dropmenu.install = function ($) {
        $.widget('vanderlee.dropmenu', {
            options: defaults,
            _create: function () {
                this.core = dropmenu(this.element[0], this.options, {
                    owner: this,
                    position: function (panel, anchor, nested) {
                        $(panel).position({of: anchor, my: 'left top',
                            at: nested ? 'right top' : 'left bottom', collision: 'flipfit'});
                    },
                    animate: function (panel, show, done, options) {
                        var node = $(panel).stop(true, false);
                        var effect = options.showAnim;
                        var effects = $.effects && ($.effects.effect || $.effects);
                        if (effects && effects[effect]) {
                            node.hide();
                            if (show) node.show(effect, options.showOptions, options.duration, done);
                            else node.show().hide(effect, options.showOptions, options.duration, done);
                        } else {
                            var method = show ? effect || 'show' :
                                {slideDown: 'slideUp', fadeIn: 'fadeOut'}[effect] || 'hide';
                            if (show && method !== 'show') node.hide();
                            node[method](options.duration, done);
                        }
                    }
                });
            },
            _setOption: function (key, value) {
                this._super(key, value);
                this.core.option(key, value);
            },
            open: function () { this.core.open(); },
            close: function () { this.core.close(); },
            toggle: function () { this.core.toggle(); },
            _destroy: function () { this.core.destroy(); }
        });
    };

    if (typeof module === 'object' && module.exports) module.exports = dropmenu;
    else root.dropmenu = dropmenu;
    if (root.jQuery && root.jQuery.widget) dropmenu.install(root.jQuery);
})(typeof window === 'undefined' ? globalThis : window);
