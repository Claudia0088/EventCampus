(() => {
    const ui = window.EventCampusEventUI;
    const content = document.getElementById('eventDetail');
    const status = document.getElementById('detailMessage');
    const booking = document.getElementById('detailBooking');
    const value = new URLSearchParams(location.search).get('id');
    const eventId = ui.id(value);
    let selected = null;
    const feedback = (text, state) => { status.textContent = text; status.dataset.state = state; };
    function renderBooking() {
        if (!selected) return;
        booking.replaceChildren(ui.node('span', 'ec-eyebrow', 'Ta prochaine expérience'), ui.node('h2', '', 'Une place pour toi.'), window.EventCampusRegistrations.controls(selected));
        const mine = ui.node('a', 'ec-button ec-button--quiet', 'Retrouver mes inscriptions'); mine.href = ui.mineUrl; booking.append(mine);
    }
    async function load() {
        if (!eventId) { feedback('Identifiant d’événement invalide. Reviens au catalogue pour choisir un événement.', 'error'); content.setAttribute('aria-busy', 'false'); return; }
        feedback('Chargement de l’événement…', 'info');
        try {
            const base = `${location.protocol === 'https:' ? location.origin : 'http://' + location.hostname + ':8080'}/api/events`;
            const response = await window.EventCampusApi.fetch(base, { credentials: 'include', headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error('Impossible de charger cet événement. Réessaie dans quelques instants.');
            const events = await response.json();
            if (!Array.isArray(events)) throw new Error('Réponse du catalogue invalide. Réessaie.');
            const event = events.find(item => ui.id(item.idEvent) === eventId && item.status === 'PUBLIE');
            if (!event) throw new Error('Cet événement est introuvable ou n’est pas publié.');
            selected = event;
            document.title = `${event.title} — EventCampus`;
            const title = ui.node('h1', '', event.title);
            const meta = ui.node('div', 'ed-meta');
            for (const [label, text] of [['Quand', ui.date(event)], ['Où', event.location || 'Lieu non renseigné'], ['Catégorie', event.categoryName || 'Non renseignée']]) {
                const block = ui.node('div', ''); block.append(ui.node('p', 'ec-eyebrow', label), ui.node('p', '', text)); meta.append(block);
            }
            const story = ui.node('div', 'ed-description', event.description || 'Aucune description renseignée.');
            content.replaceChildren(ui.cover(event, true), ui.node('span', 'ec-eyebrow', 'Beyond the Classroom'), title, meta, ui.node('h2', '', 'Au programme'), story);
            feedback('', 'info'); booking.hidden = false; renderBooking();
        } catch (error) { feedback(error instanceof TypeError ? 'Serveur inaccessible. Vérifie ta connexion et réessaie.' : error.message, 'error'); }
        finally { content.setAttribute('aria-busy', 'false'); }
    }
    document.addEventListener('eventcampus:registrations', renderBooking);
    document.getElementById('detailRetry').addEventListener('click', load);
    load();
})();
