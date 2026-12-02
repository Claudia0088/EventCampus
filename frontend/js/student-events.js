/* Public/student catalogue. Shared cards and real API data only. */
(() => {
    const container = document.querySelector('[data-live-events]');
    if (!container) return;
    const ui = window.EventCampusEventUI;
    const message = document.getElementById('eventsMessage');
    const search = document.getElementById('eventSearch');
    const category = document.getElementById('eventCategoryFilter');
    const loginPrompt = document.getElementById('eventsLoginPrompt');
    let events = [], loaded = false, pending = false;
    const query = new URLSearchParams(window.location.search);
    if (query.has('q')) search.value = query.get('q').slice(0, 200);
    function render() {
        if (!loaded) return;
        const term = search.value.trim().toLocaleLowerCase('fr');
        const visible = events.filter(event => (!category.value || String(event.idCategory) === category.value) &&
            `${event.title} ${event.description || ''} ${event.location || ''} ${event.categoryName || ''}`.toLocaleLowerCase('fr').includes(term));
        container.replaceChildren(...visible.map(ui.card));
        message.textContent = !events.length ? 'Aucun événement publié pour le moment.' : !visible.length ? 'Aucun événement ne correspond à ta recherche.' : '';
        message.hidden = visible.length > 0;
        const count = document.getElementById('eventResultCount');
        if (count) count.textContent = `${visible.length} événement${visible.length > 1 ? 's' : ''}`;
    }
    search.addEventListener('input', render); category.addEventListener('change', render);
    document.addEventListener('eventcampus:registrations', render);
    async function load() {
        if (pending) return;
        pending = true; container.setAttribute('aria-busy', 'true'); message.hidden = false; message.textContent = 'Chargement du catalogue…';
        try {
            const base = `${location.protocol === 'https:' ? location.origin : 'http://' + location.hostname + ':8080'}/api/events`;
            const response = await window.EventCampusApi.fetch(base, { credentials: 'include', headers: { Accept: 'application/json' } });
            if ([401,403].includes(response.status)) { if (loginPrompt) loginPrompt.hidden = false; throw new Error('Ta session ne permet pas cet accès. Reconnecte-toi.'); }
            if (!response.ok) throw new Error('Impossible de charger le catalogue. Réessaie dans quelques instants.');
            let data; try { data = await response.json(); } catch { throw new Error('Réponse JSON du catalogue invalide. Réessaie.'); }
            if (!Array.isArray(data) || !data.every(event => ui.id(event?.idEvent) && typeof event.title === 'string')) throw new Error('Réponse du catalogue invalide.');
            events = data.filter(event => event.status === 'PUBLIE');
            const categories = new Map(events.filter(event => event.idCategory != null).map(event => [String(event.idCategory), event.categoryName || 'Événement']));
            const selected = category.value || query.get('category');
            category.replaceChildren(new Option('Toutes les catégories', ''));
            for (const [id, name] of categories) category.add(new Option(name, id));
            if (categories.has(selected)) category.value = selected;
            loaded = true; render();
            document.dispatchEvent(new Event('eventcampus:catalogue'));
            if (/^#event-\d+$/.test(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView();
        } catch (error) {
            message.hidden = false; message.setAttribute('data-state','error');
            message.textContent = error instanceof TypeError ? 'Serveur inaccessible. Actualise le catalogue pour réessayer.' : error.message;
            if (loaded) message.textContent += ' Le dernier catalogue chargé reste affiché.';
        } finally { pending = false; container.setAttribute('aria-busy','false'); }
    }
    document.getElementById('eventsRefresh')?.addEventListener('click',load);
    load();
})();
