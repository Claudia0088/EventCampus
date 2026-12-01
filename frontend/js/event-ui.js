/* Shared event presentation. No authentication, demo data or API mutation. */
(() => {
    const root = new URL('../', document.currentScript.src);
    const node = (tag, className = '', text) => {
        const item = document.createElement(tag); item.className = className;
        if (text != null) item.textContent = text;
        return item;
    };
    const id = value => {
        const text = String(value ?? '').trim();
        const number = Number(text);
        return /^\d+$/.test(text) && Number.isSafeInteger(number) && number > 0 && number <= 2147483647 ? String(number) : null;
    };
    const icon = name => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'ec-icon'); svg.setAttribute('aria-hidden', 'true');
        const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        use.setAttribute('href', new URL(`images/eventcampus-symbols.svg#${name}`, root).href); svg.append(use); return svg;
    };
    const date = event => {
        const value = new Date(`${event.eventDate}T12:00:00`);
        const day = Number.isNaN(value.getTime()) ? String(event.eventDate || 'Date non renseignée') : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(value);
        return day + (event.eventTime ? ` · ${String(event.eventTime).slice(0, 5)}` : '');
    };
    function cover(event, large = false) {
        const value = String(event.categoryName || '').toLocaleLowerCase('fr');
        const theme = value.includes('sport') ? 'sport' : value.includes('culture') ? 'culture' : 'formation';
        const art = node('div', `ec-event-art ev-cover ev-cover--${theme}${large ? ' ev-cover--large' : ''}`);
        if (event.image) {
            try {
                const image = node('img'); image.src = window.EventCampusImages.resolve(event.image).href;
                image.alt = ''; image.loading = 'lazy'; image.addEventListener('error', () => image.remove(), { once: true }); art.append(image);
            } catch { /* Keep the category geometry. */ }
        }
        art.append(node('span', 'ec-badge', event.categoryName || 'Événement')); return art;
    }
    const detailsUrl = value => new URL(`pages/evenement-detail.html?id=${encodeURIComponent(id(value) || '')}`, root).href;
    const mineUrl = new URL('pages/espace-user.html#inscriptions', root).href;
    function card(event) {
        const article = node('article', 'ec-card ec-card--event event-card');
        article.id = `event-${id(event.idEvent)}`; article.dataset.eventId = id(event.idEvent);
        const content = node('div', 'ec-card-body event-card-content');
        const when = node('p', 'ec-meta'); when.append(icon('calendar'), document.createTextNode(date(event)));
        const place = node('p', 'ec-meta'); place.append(icon('pin'), document.createTextNode(event.location || 'Lieu non renseigné'));
        const description = String(event.description || '');
        content.append(when, node('h3', '', event.title), place, node('p', 'ev-summary', description.length > 180 ? description.slice(0, 177).replace(/\s+\S*$/, '') + '…' : description));
        const actions = node('div', 'event-card-footer ev-card-actions');
        const view = node('a', 'ec-button ec-button--secondary', 'Voir les détails');
        view.href = detailsUrl(event.idEvent); view.setAttribute('aria-label', `Voir les détails : ${event.title}`); actions.append(view);
        if (window.EventCampusRegistrations) actions.append(window.EventCampusRegistrations.controls(event));
        if (window.EventCampusReports) actions.append(window.EventCampusReports.control(event));
        content.append(actions); article.append(cover(event), content); return article;
    }
    window.EventCampusEventUI = { root, node, id, date, icon, cover, card, detailsUrl, mineUrl };
})();
