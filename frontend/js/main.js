/* Public homepage: one real catalogue request; no demo records or mutation. */
(() => {
    'use strict';
    const grid = document.getElementById('homeEvents');
    const board = document.getElementById('heroEvents');
    const message = document.getElementById('homeEventsMessage');
    if (!grid || !board || !message) return;
    const categories = document.getElementById('homeCategories');
    const categoriesMessage = document.getElementById('homeCategoriesMessage');
    const retry = document.getElementById('homeEventsRetry');
    const root = new URL('../', document.currentScript.src);
    // Correct HTTP-only legacy URL locally. HTTPS requires the same API proxy as header.js.
    const api = `${location.protocol === 'https:' ? location.origin : 'http://' + location.hostname + ':8080'}/api/events`;
    let pending = false;
    document.getElementById('homeYear').textContent = String(new Date().getFullYear());
    function node(tag, className, text) {
        const element = document.createElement(tag); element.className = className;
        if (text != null) element.textContent = text;
        return element;
    }
    function icon(name) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'ec-icon'); svg.setAttribute('aria-hidden', 'true');
        const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        use.setAttribute('href', new URL(`images/eventcampus-symbols.svg#${name}`, root).href);
        svg.append(use); return svg;
    }
    function categoryStyle(name) {
        const text = String(name || '').toLocaleLowerCase('fr');
        if (text.includes('sport')) return { theme: 'sport', icon: 'people' };
        if (text.includes('formation') || text.includes('atelier')) return { theme: 'formation', icon: 'layers' };
        if (text.includes('culture')) return { theme: 'culture', icon: 'spark' };
        return { theme: 'campus', icon: 'ticket' };
    }
    function dateParts(event) {
        const date = new Date(`${event.eventDate}T12:00:00`);
        if (Number.isNaN(date.getTime())) return { day: '—', month: '', full: String(event.eventDate || 'Date non renseignée') };
        return {
            day: new Intl.DateTimeFormat('fr-FR', { day: '2-digit' }).format(date),
            month: new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(date),
            full: new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(date)
        };
    }
    function mini(event) {
        const date = dateParts(event), article = node('article', 'eh-mini');
        const calendar = node('div', 'eh-mini-date');
        calendar.setAttribute('aria-hidden', 'true');
        calendar.append(node('strong', '', date.day), node('span', '', date.month));
        const content = node('div', '');
        content.append(node('span', 'ec-eyebrow', 'Prochain rendez-vous'), node('h3', '', event.title),
            node('p', '', `${date.full} · ${String(event.eventTime || '').slice(0, 5)}`));
        article.append(calendar, content); return article;
    }
    function card(event) {
        const article = node('article', 'ec-card ec-card--event');
        const theme = categoryStyle(event.categoryName);
        const visual = node('div', `ec-event-art eh-event-cover eh-event-cover--${theme.theme}`);
        if (event.image) {
            try {
                const image = node('img', ''); image.src = window.EventCampusImages.resolve(event.image).href;
                image.alt = ''; image.loading = 'lazy';
                image.addEventListener('error', () => image.remove(), { once: true }); visual.append(image);
            } catch { /* Original category geometry remains available. */ }
        }
        visual.append(node('span', 'ec-badge', event.categoryName || 'Événement'));
        const content = node('div', 'ec-card-body');
        const date = node('p', 'ec-meta'); date.append(icon('calendar'), document.createTextNode(`${dateParts(event).full} · ${String(event.eventTime || '').slice(0, 5)}`));
        const place = node('p', 'ec-meta'); place.append(icon('pin'), document.createTextNode(event.location || 'Lieu non renseigné'));
        const description = String(event.description || '');
        const summary = description.length > 160 ? description.slice(0, 157).replace(/\s+\S*$/, '') + '…' : description;
        const view = node('a', 'ep-text-link', 'Consulter l’événement');
        view.href = new URL(`pages/evenement-detail.html?id=${encodeURIComponent(event.idEvent)}`, root).href;
        view.setAttribute('aria-label', `Consulter l’événement : ${event.title}`); view.append(icon('arrow'));
        content.append(date, node('h3', '', event.title), place, node('p', 'eh-event-description', summary), view);
        article.append(visual, content); return article;
    }
    function renderCategories(events) {
        const names = new Map();
        for (const event of events) {
            if (event.idCategory != null && event.categoryName) names.set(String(event.idCategory), event.categoryName);
        }
        categories.replaceChildren(...[...names].sort((a, b) => a[1].localeCompare(b[1], 'fr')).map(([id, name]) => {
            const link = node('a', 'eh-category');
            const url = new URL('pages/evenements.html', root); url.searchParams.set('category', id); link.href = url.href;
            link.append(icon(categoryStyle(name).icon), node('span', '', name), icon('arrow')); return link;
        }));
        categoriesMessage.textContent = names.size ? '' : 'Les catégories apparaîtront ici lorsque des événements seront publiés.';
        categoriesMessage.hidden = names.size > 0;
    }
    async function load() {
        if (pending) return;
        pending = true; retry.disabled = true; retry.hidden = true;
        grid.setAttribute('aria-busy', 'true'); board.setAttribute('aria-busy', 'true');
        message.classList.remove('eh-state--error'); message.hidden = false;
        message.textContent = 'Chargement des événements…';
        try {
            const response = await window.EventCampusApi.fetch(api, { credentials: 'include', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
            if (!response.ok) throw new Error('Le programme est momentanément indisponible. Réessaie dans quelques instants.');
            const data = await response.json();
            if (!Array.isArray(data)) throw new Error('Le programme reçu est invalide. Réessaie dans quelques instants.');
            const published = data.filter(event => event && event.status === 'PUBLIE' && /^\d+$/.test(String(event.idEvent)) && Number.isSafeInteger(Number(event.idEvent)) && Number(event.idEvent) > 0);
            const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
            const events = published.filter(event => event.eventDate >= today)
                .sort((a, b) => `${a.eventDate}T${a.eventTime}`.localeCompare(`${b.eventDate}T${b.eventTime}`)).slice(0, 3);
            grid.replaceChildren(...events.map(card));
            board.replaceChildren(events.length ? mini(events[0]) : node('p', '', 'Le prochain rendez-vous se prépare. En attendant, explore le catalogue.'));
            renderCategories(published);
            message.textContent = events.length ? '' : 'Pas encore de rendez-vous à venir. Le campus prépare la suite : reviens découvrir le programme.';
            message.hidden = events.length > 0;
        } catch (error) {
            grid.replaceChildren(); categories.replaceChildren();
            message.classList.add('eh-state--error'); message.hidden = false;
            message.textContent = error instanceof TypeError || error.name === 'TimeoutError'
                ? 'Impossible de joindre le serveur. Vérifie ta connexion puis réessaie.' : error.message;
            board.replaceChildren(node('p', '', 'Le programme est indisponible pour le moment.'));
            categoriesMessage.hidden = false;
            categoriesMessage.textContent = 'Les catégories ne peuvent pas être chargées pour le moment.';
            retry.hidden = false;
        } finally {
            pending = false; retry.disabled = false;
            grid.setAttribute('aria-busy', 'false'); board.setAttribute('aria-busy', 'false');
        }
    }
    retry.addEventListener('click', load);
    load();
})();
