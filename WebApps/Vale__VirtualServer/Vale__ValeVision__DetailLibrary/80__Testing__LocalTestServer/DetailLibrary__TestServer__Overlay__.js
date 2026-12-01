/* =============================================================================
   VALEVISION DETAIL LIBRARY - TESTING SERVER OVERLAY
   =============================================================================
   FILE       : DetailLibrary__TestServer__Overlay__.js
   NAMESPACE  : DetailLibrary__TestServer
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Amber/red testing server frame, one-click fake user sign-in,
                client share link launcher, and deploy/runtime error monitor
   CREATED    : 01-Dec-2026
   ============================================================================= */

var DetailLibrary__TestServer__Overlay = (function () {

    var SCRIPT_TAG = document.currentScript;
    var MODE       = attr('data-mode') === 'real' ? 'real' : 'sandbox';
    var STATUS_URL = attr('data-status-url');
    var CLEAR_URL  = attr('data-clear-url');
    var POLL_MS    = parseInt(attr('data-poll-ms'), 10) || 4000;
    var KEEP       = parseInt(attr('data-keep'), 10) || 200;
    var API_BASE   = attr('data-api-base');
    var CLS        = 'DetailLibrary__TestServer__';
    var SIDE_KEY   = 'DetailLibrary__TestServer__Side';

    var State = {
        Browser        : [],
        Server         : null,
        ServerDown     : false,
        Open           : false,
        Side           : loadSide(),
        Dom            : null,
        Drawing        : false,
        RenderQueued   : false,
        PanelSignature : '',
        SignInVisible  : false,
        Me             : undefined,
        ActionNote     : '',
        Busy           : false
    };
    var OriginalConsoleError = console.error;

    function attr(name) {
        return SCRIPT_TAG ? (SCRIPT_TAG.getAttribute(name) || '') : '';
    }

    function loadSide() {
        try { return window.localStorage.getItem(SIDE_KEY) === 'right' ? 'right' : 'left'; }
        catch (e) { return 'left'; }
    }

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function describe(val) {
        if (val === undefined) return 'undefined';
        if (val === null) return 'null';
        if (val instanceof Error) return (val.name || 'Error') + ': ' + val.message;
        if (typeof val === 'string') return val;
        try { return JSON.stringify(val); } catch (e) { return String(val); }
    }

    function shortUrl(url) {
        var t = String(url || '');
        return t.indexOf(location.origin) === 0 ? t.slice(location.origin.length) : t;
    }

    function addBrowser(kind, text) {
        if (State.Drawing) return;
        text = String(text).slice(0, 600);
        var now = new Date().toTimeString().slice(0, 8);
        for (var i = 0; i < State.Browser.length; i++) {
            if (State.Browser[i].Kind === kind && State.Browser[i].Text === text) {
                var hit = State.Browser.splice(i, 1)[0];
                hit.Count += 1;
                hit.Last = now;
                State.Browser.unshift(hit);
                queueRender();
                return;
            }
        }
        State.Browser.unshift({ Kind: kind, Text: text, Count: 1, Last: now });
        if (State.Browser.length > KEEP) State.Browser.length = KEEP;
        queueRender();
    }

    window.addEventListener('error', function (ev) {
        try {
            var target = ev.target;
            if (target && target !== window && target.tagName) {
                var u = target.src || target.href || '';
                addBrowser('Failed to load', target.tagName.toLowerCase() + ' ' + shortUrl(u));
                return;
            }
            addBrowser('Script error', ev.error ? describe(ev.error) : (ev.message || 'Error'));
        } catch (e) { }
    }, true);

    window.addEventListener('unhandledrejection', function (ev) {
        try { addBrowser('Unhandled rejection', describe(ev.reason)); } catch (e) { }
    });

    console.error = function () {
        try {
            var parts = [];
            for (var i = 0; i < arguments.length; i++) parts.push(describe(arguments[i]));
            addBrowser('console.error', parts.join(' '));
        } catch (e) { }
        return OriginalConsoleError.apply(console, arguments);
    };

    function poll() {
        if (!STATUS_URL || document.hidden) return;
        fetch(STATUS_URL, { cache: 'no-store' }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).then(function (data) {
            State.Server = data;
            State.ServerDown = false;
            queueRender();
        }, function () {
            State.ServerDown = true;
            queueRender();
        });
    }

    function clearLists() {
        State.Browser = [];
        queueRender();
        if (CLEAR_URL) fetch(CLEAR_URL, { method: 'POST', cache: 'no-store' }).then(poll, function () { });
    }

    function signInCardShown() {
        var email = document.getElementById('ValeUserLogin__Email');
        return !!(email && email.getClientRects().length);
    }

    function signInAs(email, password) {
        var emailInput = document.getElementById('ValeUserLogin__Email');
        var pwInput    = document.getElementById('ValeUserLogin__Password');
        if (!emailInput || !pwInput) return;
        emailInput.value = email;
        pwInput.value    = password;
        emailInput.dispatchEvent(new Event('input', { bubbles: true }));
        pwInput.dispatchEvent(new Event('input', { bubbles: true }));
        var dialog = emailInput.closest('.ValeUserLogin__Dialog') || document;
        var submit = dialog.querySelector('[data-vul="submit"]');
        if (submit) submit.click();
    }

    function askWho() {
        if (!API_BASE) return;
        fetch(API_BASE + 'accounts/me', { cache: 'no-store' }).then(function (r) {
            return r.ok ? r.json() : null;
        }).then(function (d) {
            State.Me = (d && d.user) ? d.user : null;
            queueRender();
        }, function () { });
    }

    function isClientLink() {
        try { return !!new URLSearchParams(location.search).get('share'); } catch (e) { return false; }
    }

    function reloadPlain() {
        var p = new URLSearchParams(location.search);
        if (p.get('share')) {
            p.delete('share');
            location.search = p.toString();
            return;
        }
        location.reload();
    }

    function switchUser(email, password) {
        State.Busy = true;
        State.ActionNote = 'Signing in...';
        queueRender();
        fetch(API_BASE + 'accounts/login', {
            method  : 'POST',
            headers : { 'Content-Type': 'application/json' },
            body    : JSON.stringify({ email: email, password: password })
        }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            reloadPlain();
        }).catch(function (err) {
            State.Busy = false;
            State.ActionNote = 'Could not sign in: ' + err.message;
            queueRender();
        });
    }

    function signOut() {
        State.Busy = true;
        queueRender();
        fetch(API_BASE + 'accounts/logout', { method: 'POST' }).then(reloadPlain);
    }

    function openAsClient() {
        var detail = new URLSearchParams(location.search).get('detail') || '21_1001';
        var tab = window.open('about:blank', '_blank');
        State.Busy = true;
        State.ActionNote = 'Making a client link for ' + detail + '...';
        queueRender();
        fetch(API_BASE + 'shares/' + encodeURIComponent(detail), {
            method  : 'POST',
            headers : { 'Content-Type': 'application/json' },
            body    : JSON.stringify({ label: 'Testing server preview', expiresDays: 7 })
        }).then(function (r) {
            if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'sign in as Employee or higher first' : 'HTTP ' + r.status);
            return r.json();
        }).then(function (body) {
            var tok = body.share && body.share.token;
            if (!tok) throw new Error('no token returned');
            var url = location.pathname + '?detail=' + encodeURIComponent(detail) + '&share=' + encodeURIComponent(tok);
            if (tab) tab.location.href = url; else window.open(url, '_blank');
            State.Busy = false;
            State.ActionNote = 'Opened client share link in a new tab.';
            queueRender();
        }).catch(function (err) {
            if (tab) tab.close();
            State.Busy = false;
            State.ActionNote = 'No client link: ' + err.message;
            queueRender();
        });
    }

    setInterval(function () {
        var shown = signInCardShown();
        if (shown !== State.SignInVisible) {
            State.SignInVisible = shown;
            askWho();
            queueRender();
        }
    }, 500);

    function groups() {
        var S = State.Server || {};
        var browser = State.Browser.map(function (b) {
            return { Path: b.Kind, Detail: b.Text, Count: b.Count, Last: b.Last };
        });
        return [
            { Title: 'Would not deploy', Items: S.NotDeployed || [] },
            { Title: 'Missing files',    Items: S.Missing || [] },
            { Title: 'API errors',       Items: S.ServerErrors || [] },
            { Title: 'In the browser',   Items: browser }
        ];
    }

    function whoText() {
        if (isClientLink()) return 'Client link';
        if (State.Me === undefined) return '';
        return State.Me ? (State.Me.level || State.Me.name || 'Signed in') : 'Signed out';
    }

    function renderSignInHelp(box, S, mode) {
        var show = mode === 'sandbox' && State.SignInVisible && !!(S && S.Sandbox);
        box.hidden = !show;
        if (!show) { box.textContent = ''; box.removeAttribute('data-drawn'); return; }
        if (box.getAttribute('data-drawn') === S.Sandbox.Password) return;
        box.textContent = '';
        box.setAttribute('data-drawn', S.Sandbox.Password);
        box.appendChild(el('h2', CLS + 'SignInTitle', 'Sandbox: fake users only'));
        box.appendChild(el('p', CLS + 'SignInText', 'Click any permission level to sign in immediately:'));
        var row = el('div', CLS + 'SignInButtons');
        S.Sandbox.Accounts.forEach(function (acc) {
            var b = el('button', CLS + 'SignInButton', acc.Level);
            b.type = 'button';
            b.addEventListener('click', function () { signInAs(acc.Email, S.Sandbox.Password); });
            row.appendChild(b);
        });
        box.appendChild(row);
        box.appendChild(el('p', CLS + 'SignInFoot', 'Password ' + S.Sandbox.Password + ' (--real uses your real Vale account).'));
    }

    function renderPanel(panel, S, mode, grps) {
        panel.textContent = '';
        var head = el('div', CLS + 'PanelHead');
        head.appendChild(el('h2', CLS + 'PanelTitle', 'Detail Library testing server'));
        var close = el('button', CLS + 'PanelClose', 'Close');
        close.type = 'button';
        close.addEventListener('click', function () { State.Open = false; queueRender(); });
        head.appendChild(close);
        panel.appendChild(head);

        if (S && S.Sandbox) {
            var users = el('div', CLS + 'Group');
            users.appendChild(el('h3', CLS + 'GroupTitle', 'Fake users'));
            var row = el('div', CLS + 'SignInButtons');
            var who = State.Me ? State.Me.email : '';
            S.Sandbox.Accounts.forEach(function (acc) {
                var cur = !isClientLink() && acc.Email === who;
                var b = el('button', CLS + 'SignInButton' + (cur ? ' ' + CLS + 'SignInButton--current' : ''), acc.Level);
                b.type = 'button';
                b.disabled = cur || State.Busy;
                b.addEventListener('click', function () { switchUser(acc.Email, S.Sandbox.Password); });
                row.appendChild(b);
            });
            var clientB = el('button', CLS + 'SignInButton', 'Open as a client');
            clientB.type = 'button';
            clientB.disabled = State.Busy || isClientLink();
            clientB.addEventListener('click', openAsClient);
            row.appendChild(clientB);

            var outB = el('button', CLS + 'Small', 'Sign out');
            outB.type = 'button';
            outB.disabled = State.Busy || !State.Me;
            outB.addEventListener('click', signOut);
            row.appendChild(outB);
            users.appendChild(row);
            if (State.ActionNote) users.appendChild(el('p', CLS + 'GroupNote', State.ActionNote));
            panel.appendChild(users);

            var details = el('div', CLS + 'Group');
            details.appendChild(el('h3', CLS + 'GroupTitle', 'Seeded detail assemblies'));
            var dRow = el('div', CLS + 'ProjectLinks');
            var curD = new URLSearchParams(location.search).get('detail');
            (S.Sandbox.Details || []).forEach(function (id) {
                var a = el('a', CLS + 'ProjectLink' + (id === curD ? ' ' + CLS + 'ProjectLink--current' : ''), id);
                a.href = location.pathname + '?detail=' + encodeURIComponent(id);
                dRow.appendChild(a);
            });
            details.appendChild(dRow);
            panel.appendChild(details);
        }

        if (S && S.Server) {
            var facts = el('dl', CLS + 'Facts');
            facts.append(el('dt', '', 'Data'), el('dd', '', S.Server.DataRoot));
            facts.append(el('dt', '', 'App'), el('dd', '', 'v' + S.App.Version + ' (SW ' + S.App.ServiceWorker + ')'));
            facts.append(el('dt', '', 'Deploy check'), el('dd', '', S.Server.DeployCheck));
            panel.appendChild(facts);
        }

        grps.forEach(function (g) {
            var grp = el('div', CLS + 'Group');
            grp.appendChild(el('h3', CLS + 'GroupTitle', g.Title + ' (' + g.Items.length + ')'));
            if (!g.Items.length) {
                grp.appendChild(el('p', CLS + 'Empty', 'None'));
            } else {
                var ul = el('ul', CLS + 'List');
                g.Items.forEach(function (item) {
                    var li = el('li', CLS + 'Item');
                    li.appendChild(el('div', CLS + 'Mono', item.Path));
                    li.appendChild(el('div', '', item.Detail));
                    ul.appendChild(li);
                });
                grp.appendChild(ul);
            }
            panel.appendChild(grp);
        });

        var actions = el('div', CLS + 'Actions');
        var clr = el('button', CLS + 'Small', 'Clear lists');
        clr.type = 'button';
        clr.addEventListener('click', clearLists);
        var mv = el('button', CLS + 'Small', State.Side === 'left' ? 'Move right' : 'Move left');
        mv.type = 'button';
        mv.addEventListener('click', function () {
            State.Side = State.Side === 'left' ? 'right' : 'left';
            try { window.localStorage.setItem(SIDE_KEY, State.Side); } catch (e) { }
            queueRender();
        });
        actions.append(clr, mv);
        panel.appendChild(actions);
    }

    function queueRender() {
        if (State.RenderQueued || !State.Dom) return;
        State.RenderQueued = true;
        setTimeout(function () {
            State.RenderQueued = false;
            render();
        }, 50);
    }

    function render() {
        if (!State.Dom) return;
        State.Drawing = true;
        try {
            var S    = State.Server;
            var mode = S && S.Server ? S.Server.Mode : MODE;
            var grps = groups();
            var tot  = grps.reduce(function (n, g) { return n + g.Items.length; }, 0);

            State.Dom.Root.className = CLS + 'Root ' + CLS + 'Root--' + mode + ' ' + CLS + 'Root--' + State.Side
                + (State.ServerDown ? ' ' + CLS + 'Root--down' : '');
            State.Dom.Label.textContent = 'Testing Server  |  ' + (mode === 'real' ? 'Real data' : 'Sandbox data');
            State.Dom.Mode.textContent  = State.ServerDown ? 'Server down' : (mode === 'real' ? 'Real data' : 'Sandbox data');
            State.Dom.User.textContent  = whoText();
            State.Dom.Count.textContent = String(tot);
            State.Dom.Count.className   = CLS + 'BadgeCount ' + CLS + 'BadgeCount--' + (tot ? 'issues' : 'clear');
            State.Dom.Panel.hidden      = !State.Open;
            renderSignInHelp(State.Dom.Help, S, mode);

            var sig = State.Open ? JSON.stringify([S, State.Browser, State.ServerDown, State.Side, State.Me, State.ActionNote, State.Busy]) : '';
            if (State.Open && sig !== State.PanelSignature) {
                renderPanel(State.Dom.Panel, S, mode, grps);
            }
            State.PanelSignature = sig;
        } finally {
            State.Drawing = false;
        }
    }

    function build() {
        var root  = el('div', CLS + 'Root');
        var frame = el('div', CLS + 'Frame');
        var label = el('div', CLS + 'HeaderLabel');
        var dock  = el('div', CLS + 'Dock');
        var panel = el('section', CLS + 'Panel');
        panel.hidden = true;

        var badge = el('button', CLS + 'Badge');
        badge.type = 'button';
        badge.appendChild(el('span', CLS + 'BadgeTitle', 'Testing Server'));
        var mode  = el('span', CLS + 'BadgeMode');
        var user  = el('span', CLS + 'BadgeUser');
        var count = el('span', CLS + 'BadgeCount');
        badge.append(mode, user, count);
        badge.addEventListener('click', function () {
            State.Open = !State.Open;
            queueRender();
        });

        var help = el('section', CLS + 'SignInHelp');
        help.hidden = true;

        dock.append(panel, help, badge);
        root.append(frame, label, dock);
        document.body.appendChild(root);

        State.Dom = { Root: root, Label: label, Panel: panel, Help: help, Badge: badge, Mode: mode, User: user, Count: count };
        render();
    }

    function boot() {
        try { build(); } catch (e) { OriginalConsoleError.call(console, '[DetailLibrary__TestServer] Overlay build failed:', e); }
        poll();
        askWho();
        setInterval(poll, POLL_MS);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();

    return { State: State, Poll: poll, ClearLists: clearLists };

})();

window.DetailLibrary__TestServer__Overlay = DetailLibrary__TestServer__Overlay;
