// =============================================================================
// VALEVISION DETAIL LIBRARY - CLIENT SHARE LINKS MODAL & MANIFEST
// =============================================================================
//
// FILE       : Na__DetailLibrary__ClientLinks__.js
// NAMESPACE  : Na__DlShares
// MODULE     : Feature - ClientLinks (Matches ValeVision 3D Share UI)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : ValeVision-styled Internal Staff Link & External Client Sharing
//              modal supporting both Approved SSOT Standards and project
//              specific Custom Configuration Demonstrations (?demo=DMO-...)
//              with token creation, expiry, open counter, copy link, and
//              instant one-click Revoke
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Detail Library v0.5.1 (the UI upgrade)
// - The share box's Close and each link's Copy Link and Revoke are icon
//   buttons with tips (their words are their aria-labels); the tabs, Copy
//   Staff Link, Create Client Link and Save & Share Custom keep their words
//   with their icons in front; the expiry field and the views line have
//   their icons. Adam, 02-Dec-2026: "this app is visually absoltely poor,
//   let create a bunch of good graphical icons and ui elements for this app
//   and upgrade it".
//
// =============================================================================

import { Na__DlApi__RequestJson, Na__DlApi__ShowToast } from '../03__AppUtils/Na__DetailLibrary__ApiClient__.js';
import { Na__DlIcon__Put, Na__DlIcon__Lead } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
import { Na__DlTip__Attach } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';


// -----------------------------------------------------------------------------
// REGION | Share Modal UI
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Production or Current Base Address for Copying
    // ------------------------------------------------------------
    function Na__DlShares__BuildUrl(valeId, shareToken, demoId) {
        const host = window.location.hostname;
        const base = (host === '127.0.0.1' || host === 'localhost')
            ? (window.location.origin + '/detail-library/')
            : 'https://app.valegardenhouses.com/detail-library/';
        const demoPart = demoId ? ('&demo=' + encodeURIComponent(demoId)) : '';
        return shareToken
            ? (base + '?detail=' + encodeURIComponent(valeId) + demoPart + '&share=' + encodeURIComponent(shareToken))
            : (base + '?detail=' + encodeURIComponent(valeId) + demoPart);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open ValeVision-Styled Share Link Modal
    // ------------------------------------------------------------
    // demoContext (optional): { demoId, title, clientName, projectCode, parameterSummary, unsavedCustom, onSaveFirst }
    // ------------------------------------------------------------
    async function Na__DlShares__OpenModal(valeId, detailName, demoContext, onClose) {
        const dCtx   = demoContext || null;
        const demoId = (dCtx && dCtx.demoId) ? String(dCtx.demoId).trim() : '';

        const backdrop = document.createElement('div');
        backdrop.className = 'na-dl-modal-backdrop';

        const closeModal = () => {
            backdrop.remove();
            if (typeof onClose === 'function') onClose();
        };

        const modal = document.createElement('div');
        modal.className = 'na-dl-modal';

        const hdr = document.createElement('div');
        hdr.className = 'na-dl-modal__hdr';

        const title = document.createElement('h3');
        title.className   = 'na-dl-modal__title';
        title.textContent = demoId
            ? ('Share Client Demo: ' + demoId + (dCtx.title ? (' - ' + dCtx.title) : ''))
            : ('Share Detail: ' + valeId + (detailName ? (' - ' + detailName) : ''));

        const closeBtn = document.createElement('button');
        closeBtn.type        = 'button';
        closeBtn.className   = 'na-dl-btn';
        Na__DlIcon__Put(closeBtn, 'Close', 'Close');
        closeBtn.setAttribute('aria-label', 'Close');
        Na__DlTip__Attach(closeBtn, { Title : 'Close', Help : 'Close the share box. Links already made keep working.' });
        closeBtn.addEventListener('click', closeModal);
        hdr.append(title, closeBtn);

        const body = document.createElement('div');
        body.className = 'na-dl-modal__body';

        // Context Banner for Saved Custom Arrangement vs Unsaved Edits
        if (demoId) {
            const ctxBanner = document.createElement('div');
            ctxBanner.style.padding      = '10px 12px';
            ctxBanner.style.borderRadius = '8px';
            ctxBanner.style.background   = '#e8f1fd';
            ctxBanner.style.border       = '1px solid #bfdbfe';
            ctxBanner.style.fontSize     = '12.5px';
            ctxBanner.style.color        = '#0f3e8a';
            ctxBanner.innerHTML = '<strong>Custom Arrangement Bound to Link:</strong> '
                + demoId
                + (dCtx.clientName ? (' · ' + dCtx.clientName) : '')
                + (dCtx.parameterSummary ? ('<div style="margin-top:3px;font-weight:600;">' + dCtx.parameterSummary + '</div>') : '');
            body.appendChild(ctxBanner);
        } else if (dCtx && dCtx.unsavedCustom) {
            const warnBanner = document.createElement('div');
            warnBanner.style.padding       = '12px 14px';
            warnBanner.style.borderRadius  = '8px';
            warnBanner.style.background    = '#fef8eb';
            warnBanner.style.border        = '1px solid #f3d28c';
            warnBanner.style.fontSize      = '12.5px';
            warnBanner.style.lineHeight    = '1.45';
            warnBanner.style.color         = '#92400e';
            warnBanner.style.display       = 'flex';
            warnBanner.style.flexDirection = 'column';
            warnBanner.style.gap           = '10px';

            const msg = document.createElement('span');
            msg.textContent = 'Catalogue Standard Protected: your Custom Configurator preview changes are temporary and are NOT saved on standard ' + valeId + '. Commit as a Client Demo to share your custom arrangement, or reset to share the unmodified standard.';
            warnBanner.appendChild(msg);

            const actRow = document.createElement('div');
            actRow.style.display  = 'flex';
            actRow.style.gap      = '8px';
            actRow.style.flexWrap = 'wrap';

            if (typeof dCtx.onSaveFirst === 'function') {
                const svBtn = document.createElement('button');
                svBtn.type        = 'button';
                svBtn.id          = 'naDlShareCommitCustomBtn';
                svBtn.className   = 'na-dl-btn na-dl-btn--primary';
                svBtn.textContent = 'Commit & Share Custom Demo';
                Na__DlIcon__Lead(svBtn, 'CreateLink');
                svBtn.addEventListener('click', () => {
                    backdrop.remove();
                    dCtx.onSaveFirst();
                });
                actRow.appendChild(svBtn);
            }
            if (typeof dCtx.onResetStandard === 'function') {
                const rstBtn = document.createElement('button');
                rstBtn.type        = 'button';
                rstBtn.id          = 'naDlShareResetStdBtn';
                rstBtn.className   = 'na-dl-btn';
                rstBtn.textContent = 'Reset & Share Unmodified Standard';
                Na__DlIcon__Lead(rstBtn, 'Reset');
                rstBtn.addEventListener('click', async () => {
                    backdrop.remove();
                    await dCtx.onResetStandard();
                });
                actRow.appendChild(rstBtn);
            }
            warnBanner.appendChild(actRow);
            body.appendChild(warnBanner);
        }

        // Tab Switcher: External Client Sharing vs Internal Staff Link
        let activeTab = 'client';
        const tabsBar = document.createElement('div');
        tabsBar.className = 'na-dl-tabs';

        const clientTabBtn = document.createElement('button');
        clientTabBtn.type        = 'button';
        clientTabBtn.className   = 'na-dl-tab is-active';
        clientTabBtn.textContent = 'External Client Sharing (Revocable)';
        Na__DlIcon__Lead(clientTabBtn, 'ClientLink');

        const staffTabBtn = document.createElement('button');
        staffTabBtn.type        = 'button';
        staffTabBtn.className   = 'na-dl-tab';
        staffTabBtn.textContent = 'Internal Vale Staff Link';
        Na__DlIcon__Lead(staffTabBtn, 'StaffLink');

        tabsBar.append(clientTabBtn, staffTabBtn);

        const contentArea = document.createElement('div');
        contentArea.style.display       = 'flex';
        contentArea.style.flexDirection = 'column';
        contentArea.style.gap           = '14px';

        const renderStaffTab = () => {
            contentArea.innerHTML = '';
            const info = document.createElement('p');
            info.style.margin   = '0';
            info.style.fontSize = '13px';
            info.style.color    = '#475569';
            info.textContent    = 'Opens the full Employee 3D Detail Viewer'
                + (demoId ? ' loaded with this saved Custom Demonstration' : '')
                + ' (requires a signed-in Vale Garden Houses account). Never send a staff link to an external client.';

            const row = document.createElement('div');
            row.className = 'na-dl-form-row';

            const inp = document.createElement('input');
            inp.type       = 'text';
            inp.readOnly   = true;
            inp.className  = 'na-dl-input';
            inp.style.flex = '1';
            inp.value      = Na__DlShares__BuildUrl(valeId, '', demoId);

            const copyBtn = document.createElement('button');
            copyBtn.type        = 'button';
            copyBtn.className   = 'na-dl-btn na-dl-btn--primary';
            copyBtn.textContent = 'Copy Staff Link';
            Na__DlIcon__Lead(copyBtn, 'CopyLink');
            copyBtn.addEventListener('click', () => {
                navigator.clipboard.writeText(inp.value);
                Na__DlApi__ShowToast('Copied internal staff link to clipboard.');
            });

            row.append(inp, copyBtn);
            contentArea.append(info, row);
        };

        const renderClientTab = async () => {
            contentArea.innerHTML = '';

            const desc = document.createElement('p');
            desc.style.margin   = '0';
            desc.style.fontSize = '13px';
            desc.style.color    = '#475569';
            desc.textContent    = demoId
                ? 'Generates a streamlined, token-protected 3D Viewer link locked strictly to this custom client arrangement (interactive casement opening, camera views, and client callouts only; internal codes and CAD downloads stay hidden). Switch any link off instantly with Revoke.'
                : 'Generates a streamlined, token-protected 3D Viewer link for clients or consultants (interactive casement opening, camera views, and client callouts only; internal codes and CAD downloads stay hidden). Switch any link off instantly with Revoke.';

            const formRow = document.createElement('div');
            formRow.className = 'na-dl-form-row';

            const lblField = document.createElement('label');
            lblField.className = 'na-dl-field';
            lblField.innerHTML = '<span>Recipient / Reference Label</span>';
            const lblInp = document.createElement('input');
            lblInp.type        = 'text';
            lblInp.className   = 'na-dl-input';
            lblInp.placeholder = 'e.g. Mr & Mrs Garnett - 6-Pane Casement Review';
            if (demoId && dCtx) {
                const defaultLbl = [dCtx.projectCode, dCtx.clientName, dCtx.title].filter(Boolean).join(' - ');
                if (defaultLbl) lblInp.value = defaultLbl.slice(0, 110);
            }
            lblField.appendChild(lblInp);

            const expField = document.createElement('label');
            expField.className      = 'na-dl-field';
            expField.style.maxWidth = '165px';
            expField.innerHTML      = '<span>Link Expiry</span>';
            Na__DlIcon__Lead(expField.querySelector('span'), 'Expiry');
            const expSel = document.createElement('select');
            expSel.className = 'na-dl-select';
            [
                ['30', '30 Days'],
                ['90', '90 Days'],
                ['14', '14 Days'],
                ['0',  'No Expiry']
            ].forEach(([val, text]) => {
                const o = document.createElement('option');
                o.value       = val;
                o.textContent = text;
                expSel.appendChild(o);
            });
            expField.appendChild(expSel);

            const genBtn = document.createElement('button');
            genBtn.type         = 'button';
            genBtn.id           = 'naDlCreateShareLinkBtn';
            genBtn.className    = 'na-dl-btn na-dl-btn--primary';
            genBtn.style.height = '36px';
            genBtn.disabled     = Boolean(!demoId && dCtx && dCtx.unsavedCustom);
            genBtn.textContent  = 'Create Client Link';
            Na__DlIcon__Lead(genBtn, 'CreateLink');

            formRow.append(lblField, expField, genBtn);

            const listHost = document.createElement('div');
            listHost.style.display       = 'flex';
            listHost.style.flexDirection = 'column';
            listHost.style.gap           = '8px';

            contentArea.append(desc, formRow, listHost);

            const refreshLinks = async () => {
                listHost.innerHTML = '<div style="font-size:12.5px;color:#64748b;">Loading client links...</div>';
                try {
                    const res = await Na__DlApi__RequestJson(
                        'shares/' + encodeURIComponent(valeId) + '?demo=' + encodeURIComponent(demoId)
                    );
                    const shares = res.shares || [];
                    listHost.innerHTML = '';

                    if (!shares.length) {
                        const none = document.createElement('div');
                        none.style.fontSize = '12.5px';
                        none.style.color    = '#64748b';
                        none.textContent    = demoId
                            ? 'No client share links generated for this custom demonstration yet.'
                            : 'No client share links generated for this standard detail yet.';
                        listHost.appendChild(none);
                        return;
                    }

                    shares.forEach((s) => {
                        const row = document.createElement('div');
                        row.className = 'na-dl-share-row';

                        const left = document.createElement('div');
                        left.style.display       = 'flex';
                        left.style.flexDirection = 'column';
                        left.style.gap           = '2px';

                        const headLine = document.createElement('div');
                        headLine.style.display    = 'flex';
                        headLine.style.alignItems = 'center';
                        headLine.style.gap        = '8px';

                        const nameStrong = document.createElement('strong');
                        nameStrong.textContent = s.label || 'Client Link';

                        const badge = document.createElement('span');
                        badge.className   = 'na-dl-status-chip ' + (s.isLive ? 'na-dl-status-chip--live' : 'na-dl-status-chip--draft');
                        badge.textContent = s.isLive ? 'Live' : (s.revokedIso ? 'Revoked' : 'Expired');

                        headLine.append(nameStrong, badge);

                        const subLine = document.createElement('span');
                        subLine.style.fontSize = '11.5px';
                        subLine.style.color    = '#64748b';
                        subLine.textContent    = 'Views: ' + (s.openCount || 0)
                            + (s.demoId ? (' · Demo ' + s.demoId) : '')
                            + (s.createdBy ? (' · Created by ' + s.createdBy) : '');

                        left.append(headLine, subLine);

                        const right = document.createElement('div');
                        right.style.display = 'flex';
                        right.style.gap     = '6px';

                        if (s.isLive) {
                            const fullUrl = Na__DlShares__BuildUrl(valeId, s.token, s.demoId || demoId);
                            const copyB = document.createElement('button');
                            copyB.type         = 'button';
                            copyB.className    = 'na-dl-btn';
                            Na__DlIcon__Put(copyB, 'CopyLink', 'Copy Link');
                            copyB.setAttribute('aria-label', 'Copy Link');
                            Na__DlTip__Attach(copyB, { Title : 'Copy Link', Help : 'Copy this client link to the clipboard.' });
                            copyB.dataset.shareUrl = fullUrl;
                            copyB.addEventListener('click', () => {
                                navigator.clipboard.writeText(fullUrl);
                                Na__DlApi__ShowToast('Client share link copied to clipboard.');
                            });

                            const revB = document.createElement('button');
                            revB.type         = 'button';
                            revB.className    = 'na-dl-btn na-dl-btn--danger';
                            Na__DlIcon__Put(revB, 'Revoke', 'Revoke');
                            revB.setAttribute('aria-label', 'Revoke');
                            Na__DlTip__Attach(revB, { Title : 'Revoke', Help : 'Stop this link working, at once.' });
                            revB.addEventListener('click', async () => {
                                try {
                                    await Na__DlApi__RequestJson(
                                        'shares/' + encodeURIComponent(valeId) + '/' + encodeURIComponent(s.token) + '/revoke',
                                        { method : 'POST' }
                                    );
                                    Na__DlApi__ShowToast('Client share link revoked immediately.');
                                    refreshLinks();
                                } catch (err) {
                                    Na__DlApi__ShowToast(err.message, true);
                                }
                            });
                            right.append(copyB, revB);
                        }

                        row.append(left, right);
                        listHost.appendChild(row);
                    });
                } catch (err) {
                    listHost.innerHTML = '';
                    const errEl = document.createElement('div');
                    errEl.style.color = '#b91c1c';
                    errEl.textContent = err.message;
                    listHost.appendChild(errEl);
                }
            };

            genBtn.addEventListener('click', async () => {
                try {
                    const created = await Na__DlApi__RequestJson('shares/' + encodeURIComponent(valeId), {
                        method : 'POST',
                        body   : {
                            demoId      : demoId || '',
                            label       : lblInp.value.trim() || (demoId ? ('Custom Demo ' + demoId) : 'Client Share Link'),
                            expiresDays : Number(expSel.value) || 0
                        }
                    });
                    const shareUrl = Na__DlShares__BuildUrl(valeId, created.share.token, created.share.demoId || demoId);
                    try { await navigator.clipboard.writeText(shareUrl); } catch (e) { /* headless */ }
                    Na__DlApi__ShowToast('Created & copied new client share link.');
                    refreshLinks();
                } catch (err) {
                    Na__DlApi__ShowToast(err.message, true);
                }
            });

            refreshLinks();
        };

        clientTabBtn.addEventListener('click', () => {
            if (activeTab === 'client') return;
            activeTab = 'client';
            clientTabBtn.classList.add('is-active');
            staffTabBtn.classList.remove('is-active');
            renderClientTab();
        });

        staffTabBtn.addEventListener('click', () => {
            if (activeTab === 'staff') return;
            activeTab = 'staff';
            staffTabBtn.classList.add('is-active');
            clientTabBtn.classList.remove('is-active');
            renderStaffTab();
        });

        body.append(tabsBar, contentArea);
        modal.append(hdr, body);
        backdrop.appendChild(modal);
        backdrop.addEventListener('click', (ev) => {
            if (ev.target === backdrop) closeModal();
        });
        document.body.appendChild(backdrop);

        renderClientTab();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlShares__BuildUrl,
        Na__DlShares__OpenModal
    };

// endregion -------------------------------------------------------------------
