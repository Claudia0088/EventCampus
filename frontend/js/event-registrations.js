(() => {
    const frontend = new URL('../', document.currentScript.src);
    const api = `${window.location.protocol === 'https:' ? window.location.origin : 'http://' + window.location.hostname + ':8081'}/api`;
    let role = null, mine = [], places = new Map(), ready = false, busy = false;
    let availabilityLoading = true, mineLoading = true, mineReady = false, mineLoaded = false, sessionReady = false;
    let refreshPromise = null, sessionError = false;
    const list = document.getElementById('registrationsContainer');
    const notice = document.getElementById('registrationsMessage');
    const catalogueNotice = document.getElementById('registrationActionMessage');
    const cancelDialog = document.getElementById('registrationCancelDialog');
    const cancelForm = document.getElementById('registrationCancelForm');
    const keepButton = document.getElementById('keepRegistration');
    const confirmCancelButton = document.getElementById('confirmRegistrationCancel');
    const cancelError = document.getElementById('registrationCancelError');
    const cancelProgress = document.getElementById('registrationCancelProgress');
    let cancellation = null, cancelPending = false;
    const id = value => {
        const text = String(value ?? '').trim(), number = Number(text);
        return /^\d+$/.test(text) && Number.isSafeInteger(number) && number > 0 && number <= 2147483647 ? String(number) : null;
    };
    function node(tag, text, className = '') {
        const element = document.createElement(tag); element.className = className;
        if (text != null) element.textContent = text; return element;
    }
    function say(text, state = 'info', target = 'both') {
        for (const element of [target !== 'catalogue' && notice, target !== 'mine' && catalogueNotice].filter(Boolean)) {
            element.textContent = text || ''; element.setAttribute('data-state', state);
            element.classList.remove('registration-success');
        }
    }
    async function request(path, options = {}) {
        const response = await fetch(api + path, { ...options, credentials: 'include', headers: { Accept: 'application/json' }, cache: 'no-store' });
        let data;
        try { data = await response.json(); }
        catch { const error = new Error('Réponse JSON invalide. Actualise pour vérifier les données.'); error.status = response.status; throw error; }
        if (!response.ok) {
            const error = new Error(data?.message || (response.status === 401 || response.status === 403
                ? 'Connectez-vous avec un compte étudiant actif.' : 'Opération indisponible. Réessayez.'));
            error.status = response.status; throw error;
        }
        if (options.method && typeof data?.message !== 'string') throw new Error('Résultat de l’opération invalide. Actualise pour vérifier son état avant de réessayer.');
        return data;
    }
    function notify() {
        renderMine(); document.dispatchEvent(new Event('eventcampus:registrations'));
    }
    async function loadAvailability() {
        availabilityLoading = true;
        try {
            const data = await request('/events/availability');
            if (!Array.isArray(data) || !data.every(item => id(item?.idEvent) && Number.isFinite(Number(item.remaining)) && Number(item.remaining) >= 0 && Number.isFinite(Number(item.capacity)) && typeof item.open === 'boolean')) throw new Error('Réponse des disponibilités invalide.');
            places = new Map(data.map(item => [id(item.idEvent), { ...item, remaining: Number(item.remaining), capacity: Number(item.capacity) }]));
            ready = true;
        } catch (error) { ready = false; say('Disponibilités indisponibles. ' + error.message, 'error', 'catalogue'); throw error; }
        finally { availabilityLoading = false; notify(); }
    }
    async function loadMine() {
        if (role !== 'USER') {
            mine = []; mineReady = false; mineLoading = false; mineLoaded = false;
            say('Connectez-vous avec un compte étudiant pour consulter vos inscriptions.', 'info', 'mine'); notify(); return;
        }
        mineLoading = true;
        notify();
        try {
            const data = await request('/user/registrations/mine');
            if (!Array.isArray(data) || !data.every(item => id(item?.idRegistration) && id(item?.event?.idEvent) && typeof item.status === 'string' && typeof item.event.title === 'string')) throw new Error('Réponse des inscriptions invalide.');
            mine = data; mineReady = true; mineLoaded = true;
            say(mine.length ? '' : 'Vous n’avez pas encore d’inscription.', 'info', 'mine');
        } catch (error) {
            mineReady = false;
            if (error.status === 401 || error.status === 403) {
                role = null;
                mine = [];
                mineLoaded = false;
            }
            say('Impossible de charger les billets. ' + error.message + (mine.length ? ' Les billets déjà affichés sont conservés ; actualise pour vérifier leur état.' : ''), 'error', 'mine');
            throw error;
        } finally { mineLoading = false; notify(); }
    }
    async function refresh(afterMutation = false) {
        if (refreshPromise) {
            if (!afterMutation) return refreshPromise;
            await refreshPromise;
            return refresh(true);
        }
        refreshPromise = Promise.allSettled([loadAvailability(), loadMine()]);
        try { return await refreshPromise; } finally { refreshPromise = null; }
    }
    function broadcast() {
        try { window.localStorage?.setItem('eventcampus:refresh', `${Date.now()}-${Math.random()}`); } catch { /* No private data is persisted. Focus refresh remains available. */ }
    }
    function login() {
        if (window.confirm('Connectez-vous avec un compte étudiant pour vous inscrire. Ouvrir la page de connexion ?'))
            window.location.assign(new URL('pages/connexion.html', frontend).href);
    }
    async function change(path, method, feedback = {}) {
        if (busy) return;
        busy = true; notify(); say('Enregistrement en cours...');
        try {
            await request(path, { method });
            broadcast();
            const successMessage = feedback.successMessage || 'Inscription réussie !';
            const results = await refresh(true);
            const partial = results.some(result => result.status === 'rejected');
            if (results[1].status === 'fulfilled' && feedback.confirm && !feedback.confirm(mine)) {
                mineReady = false;
                const text = 'Le serveur a accepté l’opération, mais la liste de vos billets ne confirme pas son résultat. Actualisez vos billets pour vérifier cette incohérence.';
                say(text, 'error');
                feedback.onError?.(text);
                return;
            }
            const availabilityFailed = results[0].status === 'rejected';
            say(successMessage + (availabilityFailed
                ? ' Le nombre de places est indisponible. Actualise la page pour le vérifier.'
                : ''), 'success', results[1].status === 'rejected' ? 'catalogue' : 'both');
            if (feedback.successMessage && notice && !partial) notice.classList.add('registration-success');
            feedback.onSuccess?.();
        } catch (error) {
            if (error.status === 401 || error.status === 403) await session(false, false);
            const results = await refresh(true);
            const text = error instanceof TypeError ? 'Connexion interrompue. Actualisez pour vérifier le résultat avant de réessayer.' : error.message;
            if (error.status === 409 && method === 'POST' && feedback.confirm && results[1].status === 'fulfilled' && !feedback.confirm(mine)) {
                mineReady = false;
                say(text + ' La liste renvoyée par le serveur ne contient pas d’inscription active correspondante. Actualisez mes billets pour vérifier cette incohérence.', 'error');
            } else {
                // Keep the independent ticket-loading error visible after a failed action.
                say(text, 'error', results[1].status === 'rejected' ? 'catalogue' : 'both');
            }
            feedback.onError?.(text);
        } finally { busy = false; notify(); }
    }
    function past(event) {
        if (!event.eventDate) return false;
        const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(part => [part.type, part.value]));
        const now = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
        return `${event.eventDate}T${event.eventTime || '23:59:59'}` <= now;
    }
    window.EventCampusRegistrations = {
        canViewQr(value) { return role === 'USER' && mineReady && mine.some(item => id(item.idRegistration) === id(value) && item.qrEligible === true); },
        snapshot() { return { role, items: mine.slice(), loaded: mineLoaded, fresh: mineReady, loading: mineLoading || availabilityLoading, busy }; },
        refresh,
        controls(event) {
            const group = node('div', null, 'registration-controls');
            const eventId = id(event.idEvent), availability = places.get(eventId);
            const registered = mine.some(item => id(item.event.idEvent) === eventId && ['REGISTERED', 'ATTENDED'].includes(item.status));
            const waiting = availabilityLoading || (!sessionReady && !sessionError) || (role === 'USER' && mineLoading);
            const unavailable = sessionError || !ready || !availability || (role === 'USER' && !mineReady);
            const closed = past(event), full = availability?.remaining === 0;
            const label = registered ? 'Déjà inscrit' : waiting ? 'Chargement…' : unavailable ? 'Erreur de disponibilité' : closed || !availability.open ? 'Fermé' : full ? 'Complet' : role && role !== 'USER' ? 'Réservé aux étudiants' : 'S’inscrire';
            const button = node('button', label, 'ec-button secondary-button'); button.type = 'button';
            button.disabled = busy || waiting || unavailable || registered || closed || full || !availability?.open || (role && role !== 'USER') || !eventId;
            button.setAttribute('data-register-event', eventId || '');
            if (ready && !availabilityLoading && availability) group.append(node('p', `${availability.remaining} place(s) restante(s) / ${availability.capacity}`, 'section-description ec-meta'));
            button.addEventListener('click', () => {
                if (busy || button.disabled) return;
                if (!role) { login(); return; }
                change(`/user/events/${eventId}/registrations`, 'POST', {
                    confirm: items => items.some(item => id(item.event.idEvent) === eventId && item.status === 'REGISTERED'),
                    onSuccess: () => {
                        const ticket = mine.find(item => id(item.event.idEvent) === eventId && item.status === 'REGISTERED');
                        if (ticket?.qrEligible && mineReady && window.EventCampusQr) {
                            window.EventCampusQr.open(ticket, button);
                        } else if (catalogueNotice) {
                            const link = node('a', ' Ouvrir mes billets');
                            link.href = new URL('pages/espace-user.html#inscriptions', frontend).href;
                            catalogueNotice.append(link);
                        }
                    }
                });
            });
            group.append(button); return group;
        }
    };
    function restoreFocus() {
        const button = list?.querySelector(`[data-cancel-registration="${id(cancellation?.idRegistration)}"]`);
        const target = button || notice;
        if (target) { if (!button) target.setAttribute('tabindex', '-1'); target.focus(); }
    }
    if (cancelDialog) {
        keepButton.addEventListener('click', () => { if (!cancelPending) cancelDialog.close(); });
        cancelDialog.addEventListener('cancel', event => { if (cancelPending) event.preventDefault(); });
        cancelDialog.addEventListener('close', () => { if (!cancelPending) restoreFocus(); });
        cancelForm.addEventListener('submit', async event => {
            event.preventDefault();
            if (!cancellation || cancelPending || busy || !mineReady) return;
            cancelPending = true; keepButton.disabled = true; confirmCancelButton.disabled = true;
            cancelForm.setAttribute('aria-busy', 'true'); cancelError.hidden = true; cancelProgress.hidden = false;
            confirmCancelButton.textContent = 'Annulation en cours…';
            let cancelled = false;
            try {
                await change(`/user/registrations/${id(cancellation.idRegistration)}/cancel`, 'PATCH', {
                    successMessage: 'Votre inscription a été annulée avec succès.',
                    confirm: items => items.some(item => id(item.idRegistration) === id(cancellation.idRegistration) && item.status === 'CANCELLED'),
                    onSuccess: () => { cancelled = true; cancelDialog.close(); },
                    onError: text => { cancelError.textContent = text; cancelError.hidden = false; }
                });
            } finally {
                cancelPending = false; keepButton.disabled = false; confirmCancelButton.disabled = false;
                confirmCancelButton.textContent = "Confirmer l'annulation"; cancelProgress.hidden = true; cancelForm.setAttribute('aria-busy', 'false');
                if (cancelled) {
                    window.location.hash = '#evenements';
                    const catalogue = document.getElementById('evenements');
                    catalogue?.setAttribute('tabindex', '-1');
                    catalogue?.focus();
                } else if (cancelDialog.open) keepButton.focus();
                else restoreFocus();
            }
        });
    }
    function renderMine() {
        if (!list) return;
        list.setAttribute('aria-busy', String(mineLoading));
        list.replaceChildren(...mine.map(item => {
            const event = item.event;
            const card = node('article', null, 'ec-ticket event-card');
            const visual = node('div', null, 'ec-ticket-stub ticket-stub');
            visual.append(node('span', 'EVENTCAMPUS', 'ec-eyebrow'), node('span', item.status === 'REGISTERED' ? 'Billet personnel' : 'Inscription archivée', 'ec-help'));
            const content = node('div', null, 'ec-ticket-main event-card-content');
            const labels = { REGISTERED: 'Inscrit', CANCELLED: 'Annulé', ATTENDED: 'Présence validée' };
            content.append(node('span', labels[item.status] || item.status, `ec-badge ${item.status === 'CANCELLED' ? 'ec-badge--neutral' : 'ec-badge--success'}`), node('h3', event.title),
                node('p', window.EventCampusEventUI?.date(event) || `${event.eventDate} · ${String(event.eventTime || '').slice(0, 5)}`, 'event-date ec-meta'),
                node('p', event.location, 'event-location ec-meta'), node('p', event.description || '', 'ticket-summary'));
            const actions = node('div', null, 'event-card-footer ev-card-actions');
            const view = node('a', 'Consulter l’événement', 'ec-button ec-button--secondary secondary-button');
            view.href = new URL(`pages/evenement-detail.html?id=${id(event.idEvent)}`, frontend).href; actions.append(view);
            if (item.qrEligible === true && window.EventCampusQr) {
                const qr = node('button', 'Voir mon QR code', 'ec-button secondary-button'); qr.type = 'button'; qr.disabled = busy || !mineReady;
                qr.setAttribute('data-qr-registration', id(item.idRegistration));
                qr.addEventListener('click', () => { if (!busy && mineReady) window.EventCampusQr.open(item, qr); }); actions.append(qr);
            }
            if (item.cancellable === true) {
                const cancel = node('button', 'Annuler mon inscription', 'ec-button ec-button--quiet secondary-button'); cancel.type = 'button'; cancel.disabled = busy || !mineReady;
                cancel.setAttribute('data-cancel-registration', id(item.idRegistration));
                cancel.addEventListener('click', () => {
                    if (busy || !mineReady || !cancelDialog || cancelDialog.open) return;
                    cancellation = item;
                    document.getElementById('registrationCancelDescription').textContent = `Vous êtes sur le point d'annuler votre inscription à l'événement “${event.title}”. Souhaitez-vous vraiment continuer ?`;
                    cancelError.hidden = true; cancelError.textContent = ''; cancelDialog.showModal(); keepButton.focus();
                }); actions.append(cancel);
            } else if (item.status === 'REGISTERED') {
                actions.append(node('p', 'Annulation indisponible après validation de la présence.', 'ec-help'));
            }
            content.append(actions); card.append(visual, content); return card;
        }));
    }
    async function session(initial = false, withMine = true) {
        try {
            const shared = window.EventCampusSession;
            const data = shared ? await (initial ? shared.ready : shared.refresh()) : { status: 200, user: await request('/auth/me') };
            if (![200, 401, 403].includes(data.status)) throw new Error('Vérification de session indisponible.');
            role = data.status === 200 ? data.user?.role : null;
            sessionError = false;
        } catch (error) {
            if (error.status === 401 || error.status === 403) role = null;
            else {
                sessionError = true; mineReady = false; mineLoading = false;
                say('Session non vérifiable. Les dernières données restent affichées ; reconnecte-toi ou actualise.', 'error'); notify(); return;
            }
        }
        sessionReady = true; if (withMine) await loadMine().catch(() => {});
    }
    let revalidationPromise = null;
    async function revalidate() {
        if (busy) return;
        if (revalidationPromise) return revalidationPromise;
        revalidationPromise = (async () => {
            await session(false, false);
            if (!sessionError) await refresh();
        })();
        try { return await revalidationPromise; }
        finally { revalidationPromise = null; }
    }
    window.addEventListener?.('storage', event => { if (event.key === 'eventcampus:refresh') revalidate(); });
    window.addEventListener?.('focus', revalidate);
    window.addEventListener?.('pageshow', event => { if (event.persisted) revalidate(); });
    document.addEventListener?.('visibilitychange', () => { if (!document.hidden) revalidate(); });
    document.getElementById('registrationsRefresh')?.addEventListener('click', revalidate);
    Promise.allSettled([loadAvailability(), session(true)]).then(notify);
})();
